import { useEffect, useMemo, useState } from 'react';
import type { JournalStats, PredictionRow, Sport } from '../types';
import { api } from '../api';
import {
  Chip, Empty, FormStrip, Loading, ProbBar, SectionTitle, Stat,
  confidenceTone, fmtKickoff, money, pct, relativeKickoff,
} from '../ui';
import Detail from './Detail';

const SPORT_GLYPH: Record<Sport, string> = { soccer: '⚽', basketball: '◉', hockey: '⛸', tennis: '◎' };
const SPORT_NAME: Record<Sport, string> = { soccer: 'Football', basketball: 'Basketball', hockey: 'Ice hockey', tennis: 'Tennis' };

export default function Slate({
  rows, loading, journal, onChanged,
}: {
  rows: PredictionRow[];
  loading: boolean;
  journal: JournalStats | null;
  onChanged: () => void;
}) {
  const [sport, setSport] = useState<Sport | 'all'>('all');
  const [league, setLeague] = useState<string>('all');
  const [selected, setSelected] = useState<number | null>(null);
  const [placed, setPlaced] = useState<string | null>(null);

  const leagues = useMemo(
    () => Array.from(new Set(rows.map((r) => r.league))).sort((a, b) => a.localeCompare(b)),
    [rows],
  );

  // A league belongs to one sport, so switching sport must drop a stale league filter.
  useEffect(() => {
    if (league !== 'all' && !leagues.includes(league)) setLeague('all');
  }, [league, leagues]);

  const visible = useMemo(() => {
    const filtered = rows.filter(
      (r) => (sport === 'all' || r.sport === sport) && (league === 'all' || r.league === league),
    );
    return [...filtered].sort((a, b) => +new Date(a.kickoffDate) - +new Date(b.kickoffDate));
  }, [rows, sport, league]);

  useEffect(() => {
    if (visible.length === 0) {
      setSelected(null);
      return;
    }
    if (selected === null || !visible.some((r) => r.fixtureId === selected)) {
      setSelected(visible[0].fixtureId);
    }
  }, [visible, selected]);

  const current = visible.find((r) => r.fixtureId === selected) ?? null;

  const sportCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.sport] = (counts[r.sport] ?? 0) + 1;
    return counts;
  }, [rows]);

  if (loading && rows.length === 0) return <Loading label="Loading fixture slate" />;
  if (rows.length === 0) {
    return <Empty>No fixtures loaded yet. Sync a feed from the Feeds tab to populate the slate.</Empty>;
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Match slate</div>
          <h1 className="page-title">
            {visible.length} {league === 'all' ? 'fixtures' : league}
          </h1>
        </div>
        <div className="legend">
          <span><i className="swatch" style={{ background: 'var(--model)' }} /> model</span>
          <span><i className="swatch" style={{ background: 'var(--market)' }} /> market</span>
        </div>
      </div>

      <div className="inline-form" style={{ marginBottom: 14 }}>
        <button className="btn btn-sm" aria-pressed={sport === 'all'} onClick={() => setSport('all')}
          style={sport === 'all' ? { background: 'var(--model)', color: '#0b0d0c', borderColor: 'var(--model)' } : undefined}>
          All sports ({rows.length})
        </button>
        {(Object.keys(SPORT_GLYPH) as Sport[]).map((s) =>
          sportCounts[s] ? (
            <button key={s} className="btn btn-sm" aria-pressed={sport === s} onClick={() => setSport(s)}
              style={sport === s ? { background: 'var(--model)', color: '#0b0d0c', borderColor: 'var(--model)' } : undefined}>
              {SPORT_GLYPH[s]} {SPORT_NAME[s]} ({sportCounts[s]})
            </button>
          ) : null,
        )}
        <select
          className="field small"
          aria-label="League"
          value={league}
          onChange={(e) => setLeague(e.target.value)}
          style={{ marginLeft: 'auto' }}
        >
          <option value="all">All leagues ({rows.length})</option>
          {leagues.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
      </div>

      {placed && (
        <div className="notice" style={{ marginBottom: 12 }}>
          {placed}
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: 8 }} onClick={() => setPlaced(null)}>dismiss</button>
        </div>
      )}

      <div className="split">
        <div>
          <div className="slate">
            {visible.map((r) => {
              const o = r.prediction.outcomeProbabilities;
              const homeProb = o?.homeWin;
              const odds = r.odds?.home;
              const marketProb = odds && odds > 1 ? (100 / odds) : undefined;
              return (
                <button
                  key={r.fixtureId}
                  className="row-btn"
                  aria-current={r.fixtureId === selected}
                  onClick={() => setSelected(r.fixtureId)}
                >
                  <span className="sport-glyph" aria-hidden="true">{SPORT_GLYPH[r.sport]}</span>
                  <span>
                    <span className="teamline">
                      {r.homeTeam} <span className="vs">v</span> {r.awayTeam}
                    </span>
                    <span className="fixture-meta">
                      {r.league} · {fmtKickoff(r.kickoffDate)}
                      {r.status === 'live' && <> · <Chip tone="live">LIVE</Chip></>}
                    </span>
                  </span>
                  <span className="bar-col" style={{ display: 'block' }}>
                    {homeProb !== undefined ? (
                      <ProbBar model={homeProb} market={marketProb} label={`${r.homeTeam} win`} />
                    ) : (
                      <span className="small muted">Model: {r.prediction.predictedWinner}</span>
                    )}
                  </span>
                  <span className="price-cell">
                    <span className="big num">{odds ? odds.toFixed(2) : '—'}</span>
                    <span className="fixture-meta" style={{ display: 'block' }}>
                      {r.prediction.confidenceRating}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {current && (
          <Detail
            key={current.fixtureId}
            row={current}
            journal={journal}
            onPlaced={(msg) => { setPlaced(msg); onChanged(); }}
          />
        )}
      </div>
    </div>
  );
}
