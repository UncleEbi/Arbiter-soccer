import { useEffect, useMemo, useState } from 'react';
import type { Bet, JournalStats } from '../types';
import { api } from '../api';
import { Chip, Empty, Loading, SectionTitle, Stat, money, pct } from '../ui';

/** Settled picks, split into the ones the model got right and the ones it missed. */
function BetTable({ bets, empty }: { bets: Bet[]; empty: string }) {
  if (bets.length === 0) return <Empty>{empty}</Empty>;
  return (
    <div className="card" style={{ padding: 0 }}>
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Match</th>
              <th>Pick</th>
              <th className="num-cell">Odds</th>
              <th className="num-cell">Model</th>
              <th className="num-cell">Stake</th>
              <th>Result</th>
              <th className="num-cell">P&amp;L</th>
            </tr>
          </thead>
          <tbody>
            {bets.map((b) => (
              <tr key={b.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{b.match}</div>
                  <div className="tiny faint">
                    {new Date(b.settledAt ?? b.placedAt).toLocaleDateString()}
                  </div>
                </td>
                <td>
                  <div>{b.outcome}</div>
                  <div className="tiny faint">{b.market}</div>
                </td>
                <td className="num-cell">{b.odds.toFixed(2)}</td>
                <td className="num-cell muted">{pct(b.modelProb * 100)}</td>
                <td className="num-cell">{money(b.stake)}</td>
                <td>
                  {/* Show the final score when one was recorded; otherwise fall
                      back to the settled status. */}
                  <span className="inline-form" style={{ alignItems: 'center', gap: 6 }}>
                    <Chip tone={b.status === 'won' ? 'high' : b.status === 'lost' ? 'low' : 'tag'}>
                      {b.actualScore ?? b.status}
                    </Chip>
                    {b.actualScore && <span className="tiny faint">{b.status}</span>}
                  </span>
                </td>
                <td
                  className="num-cell"
                  style={{ color: b.pnl > 0 ? 'var(--model)' : b.pnl < 0 ? 'var(--danger)' : undefined }}
                >
                  {money(b.pnl)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function History() {
  const [bets, setBets] = useState<Bet[]>([]);
  const [stats, setStats] = useState<JournalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.get<{ bets: Bet[] }>('/bets'), api.get<JournalStats>('/journal/stats')])
      .then(([b, s]) => {
        setBets(Array.isArray(b?.bets) ? b.bets : []);
        setStats(s && typeof s === 'object' ? s : null);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load the history.'))
      .finally(() => setLoading(false));
  }, []);

  const { passed, failed, voided } = useMemo(() => {
    const newestFirst = (a: Bet, b: Bet) =>
      +new Date(b.settledAt ?? b.placedAt) - +new Date(a.settledAt ?? a.placedAt);
    const settled = bets.filter((b) => b.status !== 'pending').sort(newestFirst);
    return {
      passed: settled.filter((b) => b.status === 'won'),
      failed: settled.filter((b) => b.status === 'lost'),
      voided: settled.filter((b) => b.status === 'void'),
    };
  }, [bets]);

  if (loading) return <Loading label="Loading the history" />;
  if (error) return <Empty>{error}</Empty>;

  // Voids return the stake, so they stay out of the hit rate.
  const decided = passed.length + failed.length;
  const hitRate = decided === 0 ? null : (passed.length / decided) * 100;
  const passedPnl = passed.reduce((sum, b) => sum + b.pnl, 0);
  const failedPnl = failed.reduce((sum, b) => sum + b.pnl, 0);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Record</div>
          <h1 className="page-title">
            {passed.length} passed · {failed.length} missed
          </h1>
        </div>
        <span className="small faint">Settled picks only. Pending bets stay in the Journal.</span>
      </div>

      <div className="stat-grid" style={{ marginBottom: 16 }}>
        <Stat label="Hit rate" value={hitRate === null ? '—' : pct(hitRate)} tone={hitRate !== null && hitRate >= 50 ? 'pos' : 'neg'} />
        <Stat label="Settled" value={decided} />
        <Stat label="Won" value={passed.length} tone="pos" />
        <Stat label="Lost" value={failed.length} tone="neg" />
        <Stat label="Voided" value={voided.length} />
        <Stat label="From wins" value={money(passedPnl)} tone={passedPnl >= 0 ? 'pos' : 'neg'} />
        <Stat label="From losses" value={money(failedPnl)} tone={failedPnl >= 0 ? 'pos' : 'neg'} />
        <Stat label="Net" value={money(passedPnl + failedPnl + voided.reduce((s, b) => s + b.pnl, 0))} />
      </div>

      {stats && (
        <p className="small muted" style={{ marginBottom: 16, maxWidth: 640 }}>
          The hit rate counts decided picks only. A void returns the stake and never counts as a
          miss, so it cannot pull the record down.
        </p>
      )}

      <SectionTitle right={<span className="tiny faint">{passed.length} shown</span>}>Passed</SectionTitle>
      <BetTable bets={passed} empty="No pick has won yet." />

      <SectionTitle right={<span className="tiny faint">{failed.length} shown</span>}>Missed</SectionTitle>
      <BetTable bets={failed} empty="No pick has lost yet." />

      {voided.length > 0 && (
        <>
          <SectionTitle right={<span className="tiny faint">{voided.length} shown</span>}>Voided</SectionTitle>
          <BetTable bets={voided} empty="" />
        </>
      )}
    </div>
  );
}
