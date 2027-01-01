import express, { Request, Response } from 'express';
import axios from 'axios';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import {
  SportType,
  predictPoissonDC,
  predictBasketballNBA,
  predictHockeyNHL,
  predictTennis,
  TeamRatings,
  LiveStats,
  LineupModifier,
  normalizeTeamName,
  getTeamRatings,
} from './model';
import {
  identifyValueBets,
  MarketOdds,
  ValueBetAnalysis,
  oddsToImpliedProb,
  calculateEV,
  calculateKellyFraction,
} from './valueBetting';
import { BankrollJournal, BetRecord } from './journal';
import { runBacktest, BacktestOptions } from './backtest';
import { dynamicRatingEngine, DynamicTeamRating } from './dynamicRatings';
import { calibrationTracker, CalibrationMetrics } from './calibration';
import {
  generateDailyDigest,
  exportMatchesToCSV,
  exportMatchesToJSON,
  dispatchWebhook,
  DailyDigestReport,
} from './exportAndDigest';
import { LiveFeedManager, FeedStatus } from './liveIngestion';
import { resolveBet } from './settlement';
import { devigThreeWay, validateThreeWayOdds } from './market';
import { createPersistence, StateFile, isPersistenceDisabled } from './persistence';
import { adaptiveLearningEngine } from './adaptiveLearning';

const app = express();
const PORT = parseInt(process.env.PORT ?? '5000', 10);
const API_FOOTBALL_KEY = process.env.API_FOOTBALL_KEY || 'demo';

// Middleware
app.use(cors());
app.use(express.json());

// In-memory bankroll journal instance
const journal = new BankrollJournal(1000);

// Durable shared state. Enabled for the long-running server and on Vercel.
// Tests import the app, so persistence stays off unless they opt in.
const persistence = createPersistence(
  (require.main === module || process.env.VERCEL === '1') && !isPersistenceDisabled(),
);

function restoreState(state: StateFile): void {
  if (state.journal) journal.restore(state.journal);
  if (state.ratings) dynamicRatingEngine.restore(state.ratings);
  if (state.calibration) calibrationTracker.restore(state.calibration);
  if (state.learning) adaptiveLearningEngine.restore(state.learning);
}

/** Persist the mutable stores and wait for the shared store to accept them. */
async function persistState(): Promise<void> {
  await persistence.save({
    journal: journal.snapshot(),
    ratings: dynamicRatingEngine.snapshot(),
    calibration: calibrationTracker.snapshot(),
    learning: adaptiveLearningEngine.snapshot(),
  });
}

// Each stateful request reloads the latest document before it runs. A serverless
// instance may handle a request long after another instance changed the journal,
// ratings or calibration, so in-memory copies alone are not trusted.
const STATE_PREFIXES = ['/health', '/matches', '/bets', '/journal', '/backtest', '/api', '/ratings', '/calibration', '/learning', '/digest', '/export'];
function requestUsesState(reqPath: string): boolean {
  return STATE_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`));
}
app.use((req, res, next) => {
  if (!persistence.enabled || !requestUsesState(req.path)) return next();
  persistence
    .load()
    .then((state) => {
      if (state) restoreState(state);
      next();
    })
    .catch((err) => {
      console.error('[persist] shared state store unavailable:', err instanceof Error ? err.message : err);
      res.status(503).json({ error: 'Saved state is unavailable. Try again shortly.' });
    });
});

export type { TeamLineupInfo, MatchStatsInfo, MatchData } from './fixtures';
export { DEFAULT_SHELF_FIXTURES } from './fixtures';
import { MatchData, DEFAULT_SHELF_FIXTURES, reanchorShelfFixtures } from './fixtures';
import { fetchLiveFixtures, LIVE_LEAGUES } from './realFixtures';

// Local-first shelf repository initialized from default benchmark fixtures
const matches: Map<string, MatchData> = new Map(
  DEFAULT_SHELF_FIXTURES.map((m) => [String(m.fixtureId), m])
);
const feedManager = new LiveFeedManager(matches);

// The shelf schedule rolls with the clock: any scheduled fixture whose kickoff
// has passed moves to its next weekly slot. Calling this before every read
// means predictions are fresh even on a stateless host with no timers, and the
// background loop below keeps the long-running server current with no visitors.
function refreshShelf(now: Date = new Date()): { moved: number; at: string } {
  const moved = reanchorShelfFixtures(matches, now);
  return { moved, at: now.toISOString() };
}

// Live fixtures. When the network is reachable, real upcoming games and
// bookmaker prices replace the simulated shelf. The shelf remains the offline
// fallback and the deterministic dataset used by the test suite.
//   - on by default for the long-running server and on Vercel
//   - ARBITER_LIVE_FIXTURES=off forces shelf-only, =on forces it for any entry
const LIVE_ENABLED =
  process.env.ARBITER_LIVE_FIXTURES === 'on' ||
  (process.env.ARBITER_LIVE_FIXTURES !== 'off' && (require.main === module || process.env.VERCEL === '1'));
const LIVE_TTL_MS = Math.max(30_000, Number(process.env.ARBITER_LIVE_TTL_SEC || 300) * 1000);

interface LiveState {
  source: 'espn' | 'shelf';
  fetchedAt: string | null;
  lastAttemptAt: string | null;
  error: string | null;
}
const liveState: LiveState = { source: 'shelf', fetchedAt: null, lastAttemptAt: null, error: null };
let liveLastFetchMs = 0;
let liveInflight: Promise<void> | null = null;

function sortedMatches(): MatchData[] {
  if (liveState.source === 'espn') {
    // Drop games that kicked off long ago; only live in-play games outstay their
    // slot. The next fetch fills the list back up with upcoming fixtures.
    const now = Date.now();
    for (const [id, m] of Array.from(matches.entries())) {
      const t = Date.parse(m.kickoffDate);
      if (m.status === 'live' ? t < now - 4 * 3600_000 : t < now - 10 * 60_000) matches.delete(id);
    }
  } else {
    refreshShelf();
  }
  return Array.from(matches.values()).sort(
    (a, b) => Date.parse(a.kickoffDate) - Date.parse(b.kickoffDate) || a.fixtureId - b.fixtureId,
  );
}

function applyLiveFixtures(fixtures: MatchData[]): void {
  matches.clear();
  for (const f of fixtures) matches.set(String(f.fixtureId), f);
  liveState.source = 'espn';
  liveState.fetchedAt = new Date().toISOString();
  liveState.error = null;
}

/**
 * Make sure `matches` holds current real fixtures. Cached for LIVE_TTL_MS;
 * concurrent callers share one in-flight fetch. If the source fails and there
 * is no previous live data, the rolling shelf is served instead.
 */
async function ensureLiveFixtures(force = false): Promise<void> {
  if (!LIVE_ENABLED) {
    refreshShelf();
    return;
  }
  const fresh = liveLastFetchMs > 0 && Date.now() - liveLastFetchMs < LIVE_TTL_MS;
  const hasFixtures = liveState.source === 'espn' && matches.size > 0;
  if (!force && fresh && hasFixtures) {
    sortedMatches(); // prune expired games
    if (matches.size > 0) return;
  }
  if (liveInflight) return liveInflight;
  liveInflight = (async () => {
    try {
      const result = await fetchLiveFixtures();
      liveState.lastAttemptAt = new Date().toISOString();
      if (result.fixtures.length > 0) {
        applyLiveFixtures(result.fixtures);
      } else {
        liveState.error = 'Live source returned no upcoming fixtures';
        console.warn('[live] ' + liveState.error + (result.errors.length ? ': ' + result.errors.join('; ') : ''));
      }
    } catch (err) {
      liveState.lastAttemptAt = new Date().toISOString();
      liveState.error = err instanceof Error ? err.message : String(err);
      console.error('[live] fixture refresh failed, falling back:', liveState.error);
    } finally {
      liveLastFetchMs = Date.now();
      liveInflight = null;
    }
  })();
  return liveInflight;
}

// Compute prediction based on sport and country context.
// `applyLearning: false` returns the raw model view (used when recording results
// so the adaptive learner always compares raw probabilities to outcomes).
export function computeMatchPrediction(match: MatchData, options: { applyLearning?: boolean } = {}): any {
  const s = match.sportSpecificStats || {};
  switch (match.sport) {
    case 'basketball':
      return predictBasketballNBA(
        match.homeTeam,
        match.awayTeam,
        s.homePace ?? 101.4,
        s.awayPace ?? 100.8,
        s.homeORtg ?? 122.5,
        s.homeDRtg ?? 109.8,
        s.awayORtg ?? 115.2,
        s.awayDRtg ?? 114.1,
        match.lineupInfo ? [`${match.homeTeam}: ${match.lineupInfo.home.keyPlayers.join(', ')}`, `${match.awayTeam}: ${match.lineupInfo.away.keyPlayers.join(', ')}`] : []
      );
    case 'hockey':
      return predictHockeyNHL(
        match.homeTeam,
        match.awayTeam,
        s.homeAttack ?? 3.5,
        s.homeGAA ?? 2.7,
        s.awayAttack ?? 3.2,
        s.awayGAA ?? 2.5,
        match.lineupInfo ? [`Goalies: ${match.lineupInfo.home.keyPlayers[2]} vs ${match.lineupInfo.away.keyPlayers[2]}`] : []
      );
    case 'tennis':
      return predictTennis(
        match.homeTeam,
        match.awayTeam,
        s.player1Hold ?? 0.87,
        s.player2Hold ?? 0.89,
        s.surface ?? 'Hard',
        [`Surface: ${s.surface || 'Hard'} Court`]
      );
    default:
      const lineupMod = deriveLineupModifier(match);
      const adjustments = options.applyLearning === false ? undefined : adaptiveLearningEngine.getAdjustments();
      return predictPoissonDC(
        match.homeTeam,
        match.awayTeam,
        dynamicRatingEngine.getAsMap(),
        match.liveStats,
        lineupMod,
        -0.13,
        adjustments
      );
  }
}

// Compute lineup modifier from team absentees and formation
function deriveLineupModifier(match: MatchData): LineupModifier {
  let homeAttackMod = 1.0, homeDefMod = 1.0, awayAttackMod = 1.0, awayDefMod = 1.0;
  const notes: string[] = [];

  const checkTeam = (team: string, abs: string[], isHome: boolean) => {
    if (abs.some((a) => /Saliba|Alisson|Martínez|van Dijk|Courtois|Rodri/i.test(a))) {
      if (isHome) homeDefMod *= 1.08;
      else awayDefMod *= 1.08;
      notes.push(`Lineup Alert: ${team} missing key defensive personnel.`);
    }
    if (abs.some((a) => /Haaland|Saka|Kane|Mbappé|Vinicius|Salah/i.test(a))) {
      if (isHome) homeAttackMod *= 0.88;
      else awayAttackMod *= 0.88;
      notes.push(`Lineup Alert: ${team} missing primary goalscorer.`);
    }
  };

  if (match.lineupInfo) {
    checkTeam(match.homeTeam, match.lineupInfo.home.absentees, true);
    checkTeam(match.awayTeam, match.lineupInfo.away.absentees, false);
  }

  return {
    homeAttackMultiplier: homeAttackMod,
    homeDefenceMultiplier: homeDefMod,
    awayAttackMultiplier: awayAttackMod,
    awayDefenceMultiplier: awayDefMod,
    lineupNotes: notes,
  };
}

export { oddsToImpliedProb, calculateEV, calculateKellyFraction, identifyValueBets };

// ==================== REST API ENDPOINTS ====================

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    message: 'Sports Prediction & Analytics Intelligence API is active (Multi-Sport & Global Modeling)',
    version: '1.3.0',
    currentBankroll: journal.getBankroll(),
    dataSource: liveState.source,
    liveEnabled: LIVE_ENABLED,
    fixtures: matches.size,
    fixturesFetchedAt: liveState.fetchedAt,
    liveError: liveState.error,
    storage: persistence.describe(),
  });
});

// Get upcoming matches with optional sport and country filters
app.get('/matches/upcoming', async (req: Request, res: Response) => {
  try {
    await ensureLiveFixtures();
    const sportFilter = req.query.sport as string | undefined;
    const countryFilter = req.query.country as string | undefined;

    let list = sortedMatches();
    if (sportFilter && sportFilter !== 'all') {
      list = list.filter((m) => m.sport.toLowerCase() === sportFilter.toLowerCase());
    }
    if (countryFilter && countryFilter !== 'all') {
      list = list.filter((m) => m.country.toLowerCase() === countryFilter.toLowerCase());
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({ generatedAt: new Date().toISOString(), source: liveState.source, matches: list });
  } catch (error) {
    const errMessage = error instanceof Error ? error.message : String(error);
    console.error('Error fetching matches:', errMessage);
    res.status(500).json({ error: 'Failed to fetch matches' });
  }
});

// Refresh the shelf now: roll past kickoffs forward and run a feed sync.
// Vercel's cron calls this GET without a visitor; the local server also calls
// the same logic on a timer.
app.get('/matches/refresh', async (_req: Request, res: Response) => {
  try {
    const live = LIVE_ENABLED;
    let sync: { source: string; fixturesAdded: number; fixturesUpdated: number; message: string } | null = null;
    let moved = 0;
    if (live) {
      await ensureLiveFixtures(true);
    } else {
      moved = refreshShelf().moved;
      sync = await feedManager.sync();
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      refreshed: true,
      at: new Date().toISOString(),
      source: liveState.source,
      fixturesMoved: moved,
      fixturesFetchedAt: liveState.fetchedAt,
      lastAttemptAt: liveState.lastAttemptAt,
      liveError: liveState.error,
      sync,
      total: matches.size,
    });
  } catch (error) {
    const errMessage = error instanceof Error ? error.message : String(error);
    res.status(500).json({ refreshed: false, error: errMessage });
  }
});

// Get match prediction endpoint
app.get('/matches/:fixtureId/prediction', async (req: Request, res: Response) => {
  await ensureLiveFixtures();
  const fixtureId = req.params.fixtureId as string;
  const match = matches.get(fixtureId);

  if (!match) {
    return res.status(404).json({ error: 'Match not found' });
  }

  const prediction = computeMatchPrediction(match);

  let effectiveOdds: MarketOdds | undefined = match.odds;
  const qHome = req.query.homeOdds ? parseFloat(req.query.homeOdds as string) : undefined;
  const qDraw = req.query.drawOdds ? parseFloat(req.query.drawOdds as string) : undefined;
  const qAway = req.query.awayOdds ? parseFloat(req.query.awayOdds as string) : undefined;

  if (qHome && qDraw && qAway && qHome > 1 && qDraw > 1 && qAway > 1) {
    effectiveOdds = {
      home: qHome,
      draw: qDraw,
      away: qAway,
      bookmaker: 'Query Parameter',
      lastUpdated: new Date().toISOString(),
    };
  }

  const bankroll = req.query.bankroll ? parseFloat(req.query.bankroll as string) : journal.getBankroll();
  const valueBetting = effectiveOdds && prediction.outcomeProbabilities
    ? identifyValueBets(prediction.outcomeProbabilities, effectiveOdds, bankroll)
    : null;

  res.json({
    fixtureId: match.fixtureId,
    sport: match.sport,
    country: match.country,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    kickoffDate: match.kickoffDate,
    league: match.league,
    venue: match.venue,
    round: match.round,
    status: match.status,
    lineupInfo: match.lineupInfo,
    stats: match.stats,
    odds: effectiveOdds,
    prediction,
    valueBetting,
  });
});

// Get comprehensive predictions for all upcoming matches
app.get('/matches/predictions', async (req: Request, res: Response) => {
  await ensureLiveFixtures();
  const sportFilter = req.query.sport as string | undefined;
  const countryFilter = req.query.country as string | undefined;

  let list = sortedMatches();
  if (sportFilter && sportFilter !== 'all') {
    list = list.filter((m) => m.sport.toLowerCase() === sportFilter.toLowerCase());
  }
  if (countryFilter && countryFilter !== 'all') {
    list = list.filter((m) => m.country.toLowerCase() === countryFilter.toLowerCase());
  }

  const allPredictions = list.map((m) => ({
    fixtureId: m.fixtureId,
    sport: m.sport,
    country: m.country,
    homeTeam: m.homeTeam,
    awayTeam: m.awayTeam,
    kickoffDate: m.kickoffDate,
    league: m.league,
    venue: m.venue,
    round: m.round,
    status: m.status,
    lineupInfo: m.lineupInfo,
    stats: m.stats,
    odds: m.odds,
    prediction: computeMatchPrediction(m),
  }));

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    total: allPredictions.length,
    generatedAt: new Date().toISOString(),
    source: liveState.source,
    fixturesFetchedAt: liveState.fetchedAt,
    predictions: allPredictions,
  });
});

// Scan upcoming matches with odds for value opportunities
app.get('/matches/value-bets', async (req: Request, res: Response) => {
  await ensureLiveFixtures();
  res.setHeader('Cache-Control', 'no-store');
  const bankroll = req.query.bankroll ? parseFloat(req.query.bankroll as string) : journal.getBankroll();
  const minEdge = req.query.minEdge ? parseFloat(req.query.minEdge as string) : 1.0;

  const results: Array<{
    fixtureId: number;
    match: string;
    kickoffDate: string;
    league: string;
    status: string;
    prediction: any;
    valueAnalysis: ValueBetAnalysis;
  }> = [];

  const trainedMap = dynamicRatingEngine.getAsMap();
  const isRated = (team: string) => getTeamRatings(team, trainedMap).matchesAnalyzed > 0;

  for (const match of matches.values()) {
    if (match.status === 'finished' || !match.odds) continue;
    // A league the ratings table has never seen falls back to the shared
    // baseline, which would flag every price as value. Skip those instead.
    if (match.sport === 'soccer' && !(isRated(match.homeTeam) && isRated(match.awayTeam))) continue;
    const pred = computeMatchPrediction(match);
    if (!pred.outcomeProbabilities) continue;
    const valueAnalysis = identifyValueBets(pred.outcomeProbabilities, match.odds, bankroll);
    if (valueAnalysis && valueAnalysis.hasValue) {
      const qualifying = valueAnalysis.valueBets.filter((v) => v.isValueBet && v.edgePercent >= minEdge);
      if (qualifying.length > 0) {
        results.push({
          fixtureId: match.fixtureId,
          match: `${match.homeTeam} vs ${match.awayTeam}`,
          kickoffDate: match.kickoffDate,
          league: match.league,
          status: match.status,
          prediction: pred,
          valueAnalysis,
        });
      }
    }
  }

  res.json({
    totalFound: results.length,
    bankroll,
    opportunities: results,
  });
});

// Update or set odds for a fixture
app.post('/matches/:fixtureId/odds', async (req: Request, res: Response) => {
  await ensureLiveFixtures();
  const fixtureId = req.params.fixtureId as string;
  const match = matches.get(fixtureId);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const { home, draw, away, over25, under25, bttsYes, bttsNo, bookmaker } = req.body;
  if (!home || !draw || !away || home <= 1 || draw <= 1 || away <= 1) {
    return res.status(400).json({ error: 'Invalid odds. home, draw, away greater than 1.0 required.' });
  }

  const parsed = {
    home: parseFloat(home),
    draw: parseFloat(draw),
    away: parseFloat(away),
  };

  // Data-quality gate. A price with a missing decimal point (15.0 for 1.50) or a
  // transposed pair produces impossible books; letting them in fabricates "value"
  // everywhere downstream, so reject at the door with a reason.
  const issues = validateThreeWayOdds(parsed);
  if (issues.length > 0) {
    return res.status(422).json({
      error: 'Rejected odds: failed sanity checks',
      issues,
      received: parsed,
    });
  }

  match.odds = {
    ...parsed,
    over25: over25 ? parseFloat(over25) : undefined,
    under25: under25 ? parseFloat(under25) : undefined,
    bttsYes: bttsYes ? parseFloat(bttsYes) : undefined,
    bttsNo: bttsNo ? parseFloat(bttsNo) : undefined,
    bookmaker: bookmaker || 'Manual Ingestion',
    lastUpdated: new Date().toISOString(),
  };

  const fair = devigThreeWay(parsed);
  res.json({
    success: true,
    fixtureId: match.fixtureId,
    odds: match.odds,
    // Surface the margin-free line so callers can see the true market view.
    fair,
    overroundPercent: fair ? parseFloat(((fair.overround - 1) * 100).toFixed(2)) : null,
  });
});

// Live stats update endpoint
app.post('/matches/:fixtureId/live-stats', async (req: Request, res: Response) => {
  await ensureLiveFixtures();
  const fixtureId = req.params.fixtureId as string;
  const match = matches.get(fixtureId);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const { possession, shots, shotsOnTarget, corners, fouls, homeGoals, awayGoals, elapsedMinutes } = req.body;
  match.liveStats = {
    possession: possession !== undefined ? Number(possession) : match.liveStats?.possession ?? 50,
    shots: shots !== undefined ? Number(shots) : match.liveStats?.shots ?? 0,
    shotsOnTarget: shotsOnTarget !== undefined ? Number(shotsOnTarget) : match.liveStats?.shotsOnTarget ?? 0,
    corners: corners !== undefined ? Number(corners) : match.liveStats?.corners ?? 0,
    fouls: fouls !== undefined ? Number(fouls) : match.liveStats?.fouls ?? 0,
    homeGoals: homeGoals !== undefined ? Number(homeGoals) : match.homeGoals ?? 0,
    awayGoals: awayGoals !== undefined ? Number(awayGoals) : match.awayGoals ?? 0,
    elapsedMinutes: elapsedMinutes !== undefined ? Number(elapsedMinutes) : match.liveStats?.elapsedMinutes ?? 45,
  };

  if (homeGoals !== undefined) match.homeGoals = Number(homeGoals);
  if (awayGoals !== undefined) match.awayGoals = Number(awayGoals);
  match.status = 'live';

  const livePrediction = computeMatchPrediction(match);
  res.json({ success: true, match, livePrediction });
});

// Result reporting endpoint
app.post('/matches/:fixtureId/result', async (req: Request, res: Response) => {
  await ensureLiveFixtures();
  const fixtureId = req.params.fixtureId as string;
  const { homeGoals, awayGoals } = req.body;

  const match = matches.get(fixtureId);
  if (!match) return res.status(404).json({ error: 'Match not found' });
  if (homeGoals === undefined || awayGoals === undefined) {
    return res.status(400).json({ error: 'homeGoals and awayGoals are required' });
  }

  const alreadyFinished = match.status === 'finished';

  match.homeGoals = Number(homeGoals);
  match.awayGoals = Number(awayGoals);
  match.status = 'finished';
  // A settled match is scored against its pre-match prediction, not against an
  // in-play state left over from a live-stats update.
  match.liveStats = undefined;

  let actualOutcome: 'Home Win' | 'Draw' | 'Away Win';
  if (match.homeGoals > match.awayGoals) actualOutcome = 'Home Win';
  else if (match.homeGoals < match.awayGoals) actualOutcome = 'Away Win';
  else actualOutcome = 'Draw';

  const pendingBets = journal.getBets({ fixtureId: match.fixtureId, status: 'pending' });
  const settledBets: BetRecord[] = [];
  const settlementNotes: Array<{ id: string; outcome: string; market: string; status: string }> = [];
  for (const b of pendingBets) {
    // Settlement depends on the market: a totals or BTTS bet is not won or lost
    // by 1X2 comparison. Unrecognised markets are voided, not silently lost.
    const status = resolveBet({
      market: b.market,
      outcome: b.outcome,
      homeGoals: match.homeGoals,
      awayGoals: match.awayGoals,
    });
    const settled = journal.settleBet(b.id, status, `${match.homeGoals}-${match.awayGoals}`);
    settledBets.push(settled);
    settlementNotes.push({ id: b.id, outcome: b.outcome, market: b.market, status });
  }
  const prediction = computeMatchPrediction(match);
  const rawPrediction = computeMatchPrediction(match, { applyLearning: false });

  // Update Dynamic Bayesian Ratings
  const ratingUpdates = dynamicRatingEngine.updateFromMatch(
    match.homeTeam,
    match.awayTeam,
    Number(homeGoals),
    Number(awayGoals),
    new Date().toISOString(),
    match.sport
  );

  // Learn from the result: record calibration and per-market adaptive samples.
  // Skipped when a result is re-posted for an already finished match.
  let learningRecorded = 0;
  if (!alreadyFinished && prediction.outcomeProbabilities) {
    calibrationTracker.recordPrediction({
      sport: match.sport,
      match: `${match.homeTeam} vs ${match.awayTeam}`,
      market: '1X2 Match Winner',
      predictedProb: prediction.outcomeProbabilities.homeWin,
      actualOutcome: actualOutcome === 'Home Win',
    });
    learningRecorded = adaptiveLearningEngine.recordResult({
      sport: match.sport,
      prediction: rawPrediction,
      homeGoals: match.homeGoals,
      awayGoals: match.awayGoals,
    }).length;
  }

  // Always persist: ratings, calibration and learned corrections changed.
  await persistState();

  res.json({
    fixtureId: match.fixtureId,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    actualResult: `${homeGoals}-${awayGoals}`,
    actualOutcome,
    prediction,
    ratingUpdates,
    learningRecorded,
    learningAdjustments: adaptiveLearningEngine.getAdjustments(),
    settledBetsCount: settledBets.length,
    settlementNotes,
    bankrollAfter: journal.getBankroll(),
  });
});

// Prediction records & stats
app.get('/bets', (req: Request, res: Response) => {
  const status = req.query.status as string | undefined;
  const fixtureId = req.query.fixtureId ? parseInt(req.query.fixtureId as string, 10) : undefined;
  const bets = journal.getBets({ status, fixtureId });
  res.json({ count: bets.length, bets });
});

app.post('/bets', async (req: Request, res: Response) => {
  try {
    const { fixtureId, match, market, outcome, modelProb, odds, stake } = req.body;
    const bet = journal.placeBet({ fixtureId, match, market, outcome, modelProb, odds, stake });
    await persistState();
    res.json({ success: true, bet, currentBankroll: journal.getBankroll() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/bets/:id/settle', async (req: Request, res: Response) => {
  try {
    const bet = journal.settleBet(req.params.id as string, req.body.status, req.body.actualScore);
    await persistState();
    res.json({ success: true, bet, currentBankroll: journal.getBankroll() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/journal/stats', (_req: Request, res: Response) => {
  res.json(journal.getStats());
});

app.post('/backtest', (req: Request, res: Response) => {
  try {
    const result = runBacktest(req.body || {});
    res.json({ success: true, result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== OPTION 1: LIVE FEEDS & INGESTION PIPELINE ====================
app.get('/api/feed/status', (_req: Request, res: Response) => {
  res.json(feedManager.getStatus());
});

app.post('/api/feed/sync', async (req: Request, res: Response) => {
  try {
    const result = await feedManager.sync(req.body?.provider);
    res.json({ success: true, result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/feed/config', (req: Request, res: Response) => {
  try {
    const updated = feedManager.updateConfig(req.body || {});
    res.json({ success: true, config: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ==================== OPTION 3: DYNAMIC BAYESIAN RATINGS ====================
app.get('/ratings/teams', (req: Request, res: Response) => {
  const sport = req.query.sport as SportType | undefined;
  const ratings = dynamicRatingEngine.getAllTeams(sport);
  res.json({ total: ratings.length, ratings });
});

app.get('/ratings/teams/:teamName/history', (req: Request, res: Response) => {
  const team = dynamicRatingEngine.getTeam(req.params.teamName as string);
  res.json({ team: team.team, sport: team.sport, history: team.history, currentRating: team });
});

// ==================== ADAPTIVE LEARNING ====================
// Per-market hit rates from settled results and the correction applied next.
app.get('/learning/status', (_req: Request, res: Response) => {
  res.json(adaptiveLearningEngine.getStatus());
});

// Walk-forward replay: raw vs corrected hit rates and Brier on settled results.
app.get('/learning/backtest', (_req: Request, res: Response) => {
  res.json(adaptiveLearningEngine.evaluateBacktest());
});

// ==================== OPTION 4: MODEL CALIBRATION & RELIABILITY ====================
app.get('/calibration/metrics', (req: Request, res: Response) => {
  const sport = req.query.sport as SportType | undefined;
  const metrics = calibrationTracker.computeMetrics(sport);
  res.json(metrics);
});

app.get('/calibration/records', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 30;
  res.json({ records: calibrationTracker.getRecentRecords(limit) });
});

app.post('/calibration/record', async (req: Request, res: Response) => {
  try {
    const rec = calibrationTracker.recordPrediction(req.body);
    await persistState();
    res.json({ success: true, record: rec });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== OPTION 5: DAILY DIGEST & EXPORT SYSTEM ====================
app.get('/digest/daily', async (req: Request, res: Response) => {
  await ensureLiveFixtures();
  const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];
  const digest = generateDailyDigest(Array.from(matches.values()), dateStr);
  res.json(digest);
});

app.get('/export/csv', async (_req: Request, res: Response) => {
  await ensureLiveFixtures();
  const csv = exportMatchesToCSV(sortedMatches());
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="arbiter-sports-predictions.csv"');
  res.send(csv);
});

app.get('/export/json', async (_req: Request, res: Response) => {
  await ensureLiveFixtures();
  const jsonStr = exportMatchesToJSON(sortedMatches());
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="arbiter-sports-predictions.json"');
  res.send(jsonStr);
});

app.post('/export/webhook', async (req: Request, res: Response) => {
  const { webhookUrl, date } = req.body;
  if (!webhookUrl) return res.status(400).json({ error: 'webhookUrl is required' });
  await ensureLiveFixtures();
  const digest = generateDailyDigest(sortedMatches(), date || new Date().toISOString().split('T')[0]);
  const result = await dispatchWebhook(webhookUrl, digest);
  res.json(result);
});

// Serve static client production build if available
const clientBuildPath = path.resolve(__dirname, '../client/build');
if (fs.existsSync(clientBuildPath)) {
  app.use(
    express.static(clientBuildPath, {
      setHeaders: (res, filePath) => {
        // The browser must revalidate the manifest and service worker so new
        // deploys install promptly instead of running on a stale cache.
        if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.json')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );
  app.use((req: Request, res: Response, next) => {
    if (
      req.path.startsWith('/matches') ||
      req.path.startsWith('/health') ||
      req.path.startsWith('/bets') ||
      req.path.startsWith('/journal') ||
      req.path.startsWith('/backtest') ||
      req.path.startsWith('/api/feed') ||
      req.path.startsWith('/ratings') ||
      req.path.startsWith('/calibration') ||
      req.path.startsWith('/learning') ||
      req.path.startsWith('/digest') ||
      req.path.startsWith('/export')
    ) {
      return next();
    }

    // A missing file must not fall through to the SPA shell. Without this,
    // /logo.png or /manifest.json returned index.html with HTTP 200, so browsers
    // and crawlers silently received HTML where they expected an image or JSON.
    if (path.extname(req.path) !== '') {
      return res.status(404).type('text/plain').send(`Not found: ${req.path}`);
    }

    const indexPath = path.join(clientBuildPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      // Read and send rather than res.sendFile: sendFile resolves realpath and
      // rejects paths outside its root, which 404s every deep link when the app
      // runs from a bind-mounted or symlinked directory.
      return res.type('html').send(fs.readFileSync(indexPath, 'utf8'));
    }
    next();
  });
}

// Only start listening if this file is executed directly
let server: import('http').Server | null = null;
let shelfTimer: NodeJS.Timeout | null = null;
if (require.main === module) {
  void (async () => {
    try {
      const restored = await persistence.load();
      if (restored) restoreState(restored);
    } catch (err) {
      console.error('[persist] initial state load failed:', err instanceof Error ? err.message : err);
    }

    server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`Sports Prediction & Analytics API running on port ${PORT}`);
    });

    // Refresh predictions in the background even when nobody has the app open:
    // roll the schedule forward and advance the feed. unref() keeps the timer
    // from holding a short-lived process (tests) alive.
    shelfTimer = setInterval(() => {
      if (LIVE_ENABLED) {
        // Real fixtures: refetch on schedule so the slate and prices move even
        // when nobody has the page open.
        ensureLiveFixtures(true).catch((err) =>
          console.error('[live] background refresh failed:', err instanceof Error ? err.message : err),
        );
        return;
      }
      const { moved } = refreshShelf();
      feedManager.sync()
        .then(() => (moved > 0 ? persistState() : undefined))
        .catch((err) => console.error('[shelf] background refresh failed:', err instanceof Error ? err.message : err));
    }, 60_000);
    shelfTimer.unref();
  })();
}

export { app, server, shelfTimer, matches, journal, feedManager, dynamicRatingEngine, calibrationTracker, ensureLiveFixtures, liveState, adaptiveLearningEngine };
