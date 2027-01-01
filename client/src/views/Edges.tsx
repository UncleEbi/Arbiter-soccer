import { useMemo, useState } from 'react';
import type { JournalStats, PredictionRow, ValueOpportunity } from '../types';
import { placeBet } from '../pendingBets';
import { Chip, Empty, Loading, SectionTitle, Stat, confidenceTone, money, pct } from '../ui';

export default function Edges({
  opportunities, rows, loading, journal, onChanged,
}: {
  opportunities: ValueOpportunity[];
  rows: PredictionRow[];
  loading: boolean;
  journal: JournalStats | null;
  onChanged: () => void;
}) {
  const [minEdge, setMinEdge] = useState(1);
  const [market, setMarket] = useState<'all' | 'O/U 2.5' | 'Both teams to score' | 'Match winner'>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const flat = useMemo(() => {
    return opportunities
      .flatMap((o) =>
        o.valueAnalysis.valueBets
          .filter((b) => b.isValueBet && b.edgePercent >= minEdge)
          .map((b) => ({ o, b })),
      )
      .sort((a, b) => b.b.expectedValue - a.b.expectedValue);
  }, [opportunities, minEdge]);

  const filtered = useMemo(() => {
    if (market === 'all') return flat;
    if (market === 'O/U 2.5') return flat.filter((x) => x.b.market === 'Totals');
    if (market === 'Both teams to score') return flat.filter((x) => x.b.market === 'BTTS');
    return flat.filter((x) => x.b.market === '1X2');
  }, [flat, market]);

  const totalEdge = flat.reduce((s, x) => s + x.b.edgePercent, 0);

  const place = async (fixtureId: number, match: string, market: string, outcome: string, prob: number, odds: number, stake: number) => {
    setBusy(`${fixtureId}-${outcome}`);
    setMsg(null);
    try {
      const { queued } = await placeBet({
        fixtureId, match, market, outcome, modelProb: prob, odds, stake,
      });
      if (queued) {
        setMsg(`Saved ${money(stake)} on ${outcome} at ${odds.toFixed(2)} on this device. It will sync when the connection returns.`);
      } else {
        setMsg(`Recorded ${money(stake)} on ${outcome} at ${odds.toFixed(2)}.`);
        onChanged();
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not record the bet.');
    } finally {
      setBusy(null);
    }
  };

  if (loading && opportunities.length === 0) return <Loading label="Scanning prices" />;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Edge scanner</div>
          <h1 className="page-title">{filtered.length} priced above the model</h1>
        </div>
        <div className="inline-form">
          <label className="small muted" htmlFor="edge">Min edge</label>
          <input
            id="edge" className="field mono" type="number" min={0} step={0.5}
            value={minEdge}
            onChange={(e) => setMinEdge(Math.max(0, parseFloat(e.target.value) || 0))}
            style={{ width: 74 }}
          />
          <select className="field small" value={market} onChange={(e) => setMarket(e.target.value as any)} aria-label="Market">
            <option value="all">All markets</option>
            <option value="Match winner">Match winner</option>
            <option value="O/U 2.5">Over / under 2.5</option>
            <option value="Both teams to score">Both teams to score</option>
          </select>
        </div>
      </div>

      <div className="stat-grid" style={{ marginBottom: 16 }}>
        <Stat label="Opportunities" value={filtered.length} />
        <Stat label="Combined edge" value={`+${totalEdge.toFixed(1)}%`} tone="pos" />
        <Stat label="Bankroll" value={journal ? money(journal.currentBankroll) : '—'} />
        <Stat label="Fixtures with prices" value={rows.filter((r) => r.odds).length} />
      </div>

      {msg && <div className="notice" style={{ marginBottom: 12 }}>{msg}</div>}

      {filtered.length === 0 ? (
        <Empty>
          No side clears a {minEdge.toFixed(1)}% edge at the current prices. That is a normal
          result — most fixtures are priced close to fair.
        </Empty>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fixture</th>
                  <th>Pick</th>
                  <th style={{ textAlign: 'right' }}>Model</th>
                  <th style={{ textAlign: 'right' }} title="Market probability with the bookmaker margin removed">Fair</th>
                  <th style={{ textAlign: 'right' }}>Edge</th>
                  <th style={{ textAlign: 'right' }}>Odds</th>
                  <th style={{ textAlign: 'right' }}>Stake</th>
                  <th>Confidence</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ o, b }) => (
                  <tr key={`${o.fixtureId}-${b.market}-${b.outcome}`}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{o.match}</div>
                      <div className="tiny faint">{o.league}</div>
                    </td>
                    <td>
                      <div>{b.outcome}</div>
                      <div className="tiny faint">{b.market}</div>
                    </td>
                    <td className="num-cell">{b.modelProbability.toFixed(1)}%</td>
                    <td className="num-cell muted" title={`Raw implied ${b.impliedProbability.toFixed(1)}% — margin removed`}>
                      {b.fairProbability?.toFixed(1) ?? b.impliedProbability.toFixed(1)}%
                    </td>
                    <td className="num-cell" style={{ color: 'var(--model)', fontWeight: 600 }}>+{b.edgePercent.toFixed(1)}%</td>
                    <td className="num-cell">{b.odds.toFixed(2)}</td>
                    <td className="num-cell">{b.recommendedStake > 0 ? money(b.recommendedStake) : '—'}</td>
                    <td><Chip tone={confidenceTone(b.confidence)}>{b.confidence}</Chip></td>
                    <td>
                      <button
                        className="btn btn-sm"
                        disabled={busy !== null || b.recommendedStake <= 0}
                        onClick={() => place(o.fixtureId, o.match, b.market, b.outcome, b.modelProbability, b.odds, b.recommendedStake)}
                      >
                        {busy === `${o.fixtureId}-${b.outcome}` ? '…' : 'Record'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <SectionTitle>What "edge" means here</SectionTitle>
      <p className="small muted" style={{ maxWidth: 640 }}>
        Implied probability is shown from the raw decimal price (1 ÷ odds), which still contains the
        bookmaker's margin. Stake figures come from half-Kelly, capped at 5% of the current bankroll.
        Treat a long list of edges as a sign that the model and the market disagree — not as ten
        guaranteed profits.
      </p>
    </div>
  );
}
