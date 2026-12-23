// Live fixtures and market prices from ESPN's public scoreboard API.
//
// The shelf in fixtures.ts is simulated sample data: its matches are not the
// games anyone can bet on, so prices and fixtures drift away from every
// bookmaker. When the server can reach the network it replaces the shelf with
// real upcoming events, including the moneyline and 2.5-goal totals published
// by ESPN's odds provider (DraftKings). The shelf stays as an offline fallback
// and for the deterministic test suite.

import axios from 'axios';
import { SportType } from './model';
import { MatchData } from './fixtures';
import { MarketOdds } from './valueBetting';
import { validateThreeWayOdds } from './market';

export interface LeagueSource {
  /** ESPN path segment, e.g. soccer/eng.1 */
  espnPath: string;
  sport: SportType;
  country: string;
  league: string;
}

// Leagues the app shows. Each one is two small requests at most (this month,
// plus next month when the horizon crosses the boundary).
export const LIVE_LEAGUES: LeagueSource[] = [
  { espnPath: 'soccer/eng.1', sport: 'soccer', country: 'England', league: 'Premier League' },
  { espnPath: 'soccer/esp.1', sport: 'soccer', country: 'Spain', league: 'La Liga' },
  { espnPath: 'soccer/ita.1', sport: 'soccer', country: 'Italy', league: 'Serie A' },
  { espnPath: 'soccer/ger.1', sport: 'soccer', country: 'Germany', league: 'Bundesliga' },
  { espnPath: 'soccer/fra.1', sport: 'soccer', country: 'France', league: 'Ligue 1' },
  { espnPath: 'soccer/uefa.champions', sport: 'soccer', country: 'Europe', league: 'UEFA Champions League' },
  { espnPath: 'soccer/eng.2', sport: 'soccer', country: 'England', league: 'Championship' },
  { espnPath: 'soccer/ita.2', sport: 'soccer', country: 'Italy', league: 'Serie B' },
  { espnPath: 'soccer/ger.2', sport: 'soccer', country: 'Germany', league: '2. Bundesliga' },
  { espnPath: 'basketball/nba', sport: 'basketball', country: 'USA', league: 'NBA' },
  { espnPath: 'hockey/nhl', sport: 'hockey', country: 'USA', league: 'NHL' },
];

export const ESPN_SCOREBOARD = 'https://site.api.espn.com/apis/site/v2/sports';

/** How far ahead fixtures are listed. */
export function horizonDays(): number {
  const n = Number(process.env.ARBITER_HORIZON_DAYS);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 30) : 8;
}

/** Convert American odds ("+115", "-120", "EVEN") to decimal odds. */
export function americanToDecimal(value: unknown): number | null {
  if (value === 'EVEN' || value === 'even') return 2;
  const raw = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(/[^0-9.+-]/g, ''));
  if (!Number.isFinite(raw) || raw === 0) return null;
  const decimal = raw > 0 ? 1 + raw / 100 : 1 + 100 / Math.abs(raw);
  return Math.round(decimal * 100) / 100;
}

function legOdds(leg: any): unknown {
  return leg?.close?.odds ?? leg?.open?.odds;
}

/** Read 1X2 + 2.5 totals from an ESPN odds block, or undefined if unusable. */
export function parseEspnOdds(event: any): MarketOdds | undefined {
  const comp = event?.competitions?.[0];
  const o = comp?.odds?.[0];
  if (!o) return undefined;

  const ml = o.moneyline || {};
  const home = americanToDecimal(legOdds(ml.home));
  const draw = americanToDecimal(legOdds(ml.draw));
  const away = americanToDecimal(legOdds(ml.away));
  if (!home || !draw || !away) return undefined;
  // Same sanity gates as submitted odds: reject a malformed or impossible book.
  if (validateThreeWayOdds({ home, draw, away }).length > 0) return undefined;

  const odds: MarketOdds = {
    home,
    draw,
    away,
    bookmaker: o.provider?.name || 'ESPN',
    lastUpdated: new Date().toISOString(),
  };

  if (Number(o.overUnder) === 2.5) {
    const over = americanToDecimal(legOdds(o.total?.over));
    const under = americanToDecimal(legOdds(o.total?.under));
    if (over && under && over > 1 && under > 1) {
      odds.over25 = over;
      odds.under25 = under;
    }
  }
  return odds;
}

function teamName(competitor: any): string {
  return competitor?.team?.displayName || competitor?.team?.name || competitor?.team?.shortDisplayName || '';
}

/** Map one ESPN event to the app's fixture shape. */
export function parseEspnEvent(event: any, source: LeagueSource): MatchData | null {
  const id = Number(event?.id);
  if (!Number.isFinite(id) || !event?.date) return null;

  const state = event?.status?.type?.state;
  const status: MatchData['status'] =
    state === 'in' ? 'live' : state === 'post' ? 'finished' : state === 'pre' ? 'scheduled' : 'scheduled';
  if (state !== 'pre' && state !== 'in') return null;

  const comp = event?.competitions?.[0];
  const competitors: any[] = comp?.competitors || [];
  const homeComp = competitors.find((c) => c?.homeAway === 'home');
  const awayComp = competitors.find((c) => c?.homeAway === 'away');
  const homeTeam = teamName(homeComp);
  const awayTeam = teamName(awayComp);
  if (!homeTeam || !awayTeam) return null;

  const match: MatchData = {
    fixtureId: id,
    sport: source.sport,
    country: source.country,
    homeTeam,
    awayTeam,
    kickoffDate: new Date(event.date).toISOString(),
    league: source.league,
    venue: comp?.venue?.fullName || event?.venue?.fullName || 'Venue TBC',
    round: comp?.notes?.[0]?.headline || undefined,
    status,
  };

  if (status === 'live') {
    const hg = parseInt(homeComp?.score, 10);
    const ag = parseInt(awayComp?.score, 10);
    if (Number.isFinite(hg)) match.homeGoals = hg;
    if (Number.isFinite(ag)) match.awayGoals = ag;
  }

  const odds = parseEspnOdds(event);
  if (odds) match.odds = odds;
  return match;
}

export interface LiveBatch {
  source: LeagueSource;
  payload: any;
}

/**
 * Turn raw scoreboard payloads into a de-duplicated, upcoming fixture list.
 * Events outside [now - 3h, now + horizon] are dropped; live games stay.
 */
export function extractFixtures(batches: LiveBatch[], now: Date = new Date(), days: number = horizonDays()): MatchData[] {
  const from = now.getTime() - 3 * 3600_000;
  const to = now.getTime() + days * 24 * 3600_000;
  const byId = new Map<number, MatchData>();

  for (const { source, payload } of batches) {
    for (const event of payload?.events || []) {
      const match = parseEspnEvent(event, source);
      if (!match) continue;
      const t = Date.parse(match.kickoffDate);
      if (!Number.isFinite(t) || t < from || t > to) continue;
      // Later payloads may carry fresher odds; keep the newest copy.
      byId.set(match.fixtureId, match);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(a.kickoffDate) - Date.parse(b.kickoffDate) || a.fixtureId - b.fixtureId,
  );
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Months a horizon touches; usually just the current one. */
export function monthsInHorizon(now: Date, days: number): string[] {
  const keys = new Set<string>([monthKey(now)]);
  keys.add(monthKey(new Date(now.getTime() + days * 24 * 3600_000)));
  return Array.from(keys);
}

export interface LiveFetchResult {
  fixtures: MatchData[];
  fetchedAt: string;
  requestsOk: number;
  requestsFailed: number;
  errors: string[];
}

/** Fetch real fixtures for every configured league and month. */
export async function fetchLiveFixtures(now: Date = new Date()): Promise<LiveFetchResult> {
  const days = horizonDays();
  const months = monthsInHorizon(now, days);
  const jobs: Array<{ source: LeagueSource; url: string }> = [];
  for (const source of LIVE_LEAGUES) {
    for (const month of months) {
      jobs.push({
        source,
        url: `${ESPN_SCOREBOARD}/${source.espnPath}/scoreboard?dates=${month}&limit=400`,
      });
    }
  }

  const settled = await Promise.allSettled(
    jobs.map((j) =>
      axios.get(j.url, {
        timeout: 7000,
        headers: { accept: 'application/json' },
        // Keep response size sane; the payloads are large but bounded.
        maxContentLength: 8 * 1024 * 1024,
      }),
    ),
  );

  const batches: LiveBatch[] = [];
  const errors: string[] = [];
  let ok = 0;
  let failed = 0;
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      batches.push({ source: jobs[i].source, payload: result.value.data });
      ok++;
    } else {
      failed++;
      const msg = result.reason?.message || String(result.reason);
      if (errors.length < 5) errors.push(`${jobs[i].source.league}: ${msg}`);
    }
  });

  return {
    fixtures: extractFixtures(batches, now, days),
    fetchedAt: now.toISOString(),
    requestsOk: ok,
    requestsFailed: failed,
    errors,
  };
}
