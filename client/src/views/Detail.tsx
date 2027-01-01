import { useMemo, useState } from 'react';
import type { JournalStats, Match, PredictionRow, Sport } from '../types';
import { placeBet as saveBet } from '../pendingBets';
import {
  Chip, FormStrip, ProbBar, SectionTitle, Stat, confidenceTone, money, pct,
} from '../ui';

const SPORT_NAME: Record<Sport, string> = { soccer: 'Football', basketball: 'Basketball', hockey: 'Ice hockey', tennis: 'Tennis' };

export default function Detail({
  row, journal, onPlaced,
}: {
  row: PredictionRow;
  journal: JournalStats | null;
  onPlaced: (msg: string) => void;
}) {
  const p = row.prediction;
  const [stake, setStake] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const outcomes = useMemo(() => {
    if (p.outcomeProbabilities) {
      return [
        { key: 'Home Win', label: row.homeTeam, prob: p.outcomeProbabilities.homeWin, odds: row.odds?.home },
        { key: 'Draw', label: 'Draw', prob: p.outcomeProbabilities.draw, odds: row.odds?.draw },
        { key: 'Away Win', label: row.awayTeam, prob: p.outcomeProbabilities.awayWin, odds: row.odds?.away },
      ];
    }
    if (p.moneylineProbabilities) {
      return [
        { key: 'Home Win', label: row.homeTeam, prob: p.moneylineProbabilities.homeWin, odds: row.odds?.home },
        { key: 'Away Win', label: row.awayTeam, prob: p.moneylineProbabilities.awayWin, odds: row.odds?.away },
      ];
    }
    if (p.matchWinner) {
      return [
        { key: 'Home Win', label: row.homeTeam, prob: p.matchWinner.player1Prob, odds: row.odds?.home },
        { key: 'Away Win', label: row.awayTeam, prob: p.matchWinner.player2Prob, odds: row.odds?.away },
      ];
    }
    return [];
  }, [p, row]);

  const bestEdge = useMemo(() => {
    let best: { outcome: string; prob: number; odds: number; edge: number } | null = null;
    for (const o of outcomes) {
      if (!o.odds || o.odds <= 1) continue;
      const implied = 100 / o.odds;
      const edge = o.prob - implied;
      if (!best || edge > best.edge) best = { outcome: o.key, prob: o.prob, odds: o.odds, edge };
    }
    return best;
  }, [outcomes]);

  const suggestedStake = useMemo(() => {
    if (!bestEdge || bestEdge.edge <= 0) return null;
    const b = bestEdge.odds - 1;
    const q = 1 - bestEdge.prob / 100;
    const kelly = Math.max(0, ((b * (bestEdge.prob / 100)) - q) / b);
    const bankroll = journal?.currentBankroll ?? 1000;
    return Math.max(1, Math.min(bankroll * Math.min(kelly * 0.5, 0.05), bankroll * 0.05));
  }, [bestEdge, journal]);

  const placeBet = async (outcome: string, prob: number, odds: number, market: string) => {
    setErr(null);
    const numStake = parseFloat(stake) || suggestedStake || 0;
    if (!numStake || numStake <= 0) {
      setErr('Enter a stake to record this bet.');
      return;
    }
    if (!odds || odds <= 1) {
      setErr('This fixture has no price for that outcome yet.');
      return;
    }
    setBusy(true);
    try {
      const { queued } = await saveBet({
        fixtureId: row.fixtureId,
        match: `${row.homeTeam} vs ${row.awayTeam}`,
        market,
        outcome,
        modelProb: prob,
        odds,
        stake: numStake,
      });
      onPlaced(
        queued
          ? `Saved ${money(numStake)} on ${outcome} at ${odds.toFixed(2)} on this device. It will sync when the connection returns.`
          : `Recorded ${money(numStake)} on ${outcome} at ${odds.toFixed(2)}.`,
      );
      setStake('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not record the bet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="card">
        <div className="card-head">
          <span className="card-title">{SPORT_NAME[row.sport]} · {row.league}</span>
          <Chip tone={confidenceTone(p.confidenceRating)}>{p.confidenceRating}</Chip>
        </div>
        <h3 style={{ fontSize: 17, lineHeight: 1.3 }}>
          {row.homeTeam} <span className="faint" style={{ fontWeight: 400 }}>v</span> {row.awayTeam}
        </h3>
        <p className="small muted" style={{ marginTop: 3 }}>
          {row.venue}{row.round ? ` · ${row.round}` : ''}
        </p>

        <div className="stack" style={{ marginTop: 14 }}>
          {outcomes.map((o) => (
            <ProbBar
              key={o.key}
              model={o.prob}
              market={o.odds && o.odds > 1 ? 100 / o.odds : undefined}
              label={o.label}
            />
          ))}
        </div>

        {bestEdge && (
          <p className="small" style={{ marginTop: 12 }}>
            {bestEdge.edge > 0 ? (
              <>
                <span style={{ color: 'var(--model)', fontWeight: 600 }}>+{bestEdge.edge.toFixed(1)}% edge</span>
                {' '}on {bestEdge.outcome} at {bestEdge.odds.toFixed(2)}.
              </>
            ) : (
              <span className="muted">No side is priced above the model. Best available: {bestEdge.outcome} at {bestEdge.odds.toFixed(2)}.</span>
            )}
          </p>
        )}

        {row.odds && (
          <div className="stat-grid" style={{ marginTop: 14 }}>
            {p.expectedGoals && <Stat label="xG home" value={p.expectedGoals.home.toFixed(2)} />}
            {p.expectedGoals && <Stat label="xG away" value={p.expectedGoals.away.toFixed(2)} />}
            {p.expectedPoints && <Stat label="Proj. spread" value={`${p.spreadPrediction?.projectedSpread?.toFixed(1) ?? '—'}`} />}
            {p.moneylineProbabilities && <Stat label="ML home" value={pct(p.moneylineProbabilities.homeWin)} />}
            {p.totalGames && <Stat label="Games line" value={`${p.totalGames.line}`} />}
            {p.regulation60m && <Stat label="Reg. draw" value={pct(p.regulation60m.draw)} />}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <span className="card-title">Recommended markets</span>
        </div>
        {p.recommendedMarkets?.length ? (
          <div className="stack">
            {p.recommendedMarkets.slice(0, 4).map((m, i) => (
              <div key={i}>
                <div className="edge-top">
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{m.prediction}</span>
                  <span className="num" style={{ fontWeight: 600 }}>{pct(m.probability)}</span>
                </div>
                <p className="tiny faint" style={{ marginTop: 1 }}>{m.market} — {m.reasoning}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="small faint">No market recommendations for this fixture.</p>
        )}
      </div>

      {p.topScorelines && p.topScorelines.length > 0 && (
        <div className="card">
          <div className="card-head"><span className="card-title">Scoreline grid</span></div>
          <div className="score-grid">
            {p.topScorelines.slice(0, 8).map((s) => (
              <div className="score-cell" key={s.score}>
                <div className="s">{s.score}</div>
                <div className="p">{s.probability.toFixed(1)}%</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {row.stats && (
        <div className="card">
          <div className="card-head"><span className="card-title">Form</span></div>
          <div className="kv"><span>{row.homeTeam}</span><FormStrip form={row.stats.homeForm} /></div>
          <div className="kv"><span>{row.awayTeam}</span><FormStrip form={row.stats.awayForm} /></div>
          <p className="tiny faint" style={{ marginTop: 6 }}>{row.stats.h2hSummary}</p>
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <span className="card-title">Record a bet</span>
          <span className="tiny faint">half-Kelly cap 5%</span>
        </div>
        <div className="inline-form">
          <input
            className="field mono"
            inputMode="decimal"
            placeholder={suggestedStake ? suggestedStake.toFixed(0) : 'Stake'}
            value={stake}
            onChange={(e) => setStake(e.target.value.replace(/[^0-9.]/g, ''))}
            style={{ width: 90 }}
            aria-label="Stake amount"
          />
          <button className="btn btn-sm" onClick={() => setStake(suggestedStake ? String(Math.round(suggestedStake)) : '10')}>
            Use {suggestedStake ? money(suggestedStake) : 'stake'}
          </button>
        </div>
        <div className="inline-form" style={{ marginTop: 8 }}>
          {outcomes.map((o) => (
            <button
              key={o.key}
              className="btn btn-sm"
              disabled={busy || !o.odds || o.odds <= 1}
              onClick={() => placeBet(o.key, o.prob, o.odds ?? 0, '1X2')}
              title={o.odds ? `Model ${o.prob.toFixed(1)}% · market ${(100 / o.odds).toFixed(1)}%` : 'No price'}
            >
              {o.label} <span className="mono">{o.odds ? o.odds.toFixed(2) : '—'}</span>
            </button>
          ))}
        </div>
        {err && <p className="tiny" style={{ color: 'var(--danger)', marginTop: 8 }}>{err}</p>}
        {!row.odds && <p className="tiny faint" style={{ marginTop: 8 }}>No market odds set for this fixture. Add them on the Feeds tab or via the API.</p>}
      </div>

      {p.keyInsights?.length > 0 && (
        <div className="card">
          <div className="card-head"><span className="card-title">Model notes</span></div>
          <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12.5, color: 'var(--ink-soft)' }}>
            {p.keyInsights.slice(0, 5).map((k, i) => <li key={i} style={{ marginBottom: 3 }}>{k}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
