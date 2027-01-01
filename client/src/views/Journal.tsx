import { useEffect, useMemo, useRef, useState } from 'react';
import type { Bet, JournalStats } from '../types';
import { api } from '../api';
import { getOfflineState, subscribeOffline } from '../offline';
import { readQueue, type QueuedBet } from '../pendingBets';
import { Chip, Empty, Loading, SectionTitle, Sparkline, Stat, money, pct } from '../ui';

const STATUS_TONE = { won: 'high', lost: 'low', void: 'tag', pending: 'med' } as const;

export default function Journal({ onChanged }: { onChanged: () => void }) {
  const [stats, setStats] = useState<JournalStats | null>(null);
  const [bets, setBets] = useState<Bet[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'settled'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [queue, setQueue] = useState<QueuedBet[]>(readQueue);

  const load = () => {
    Promise.all([api.get<JournalStats>('/journal/stats'), api.get<{ bets: Bet[] }>('/bets')])
      .then(([s, b]) => {
        setStats(s);
        setBets(b.bets);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load the journal.'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  // Keep the list of unsent bets fresh, and reload once a sync sends them so
  // they move from "pending sync" into the saved journal.
  const prevPending = useRef(getOfflineState().pending);
  useEffect(
    () =>
      subscribeOffline((state) => {
        setQueue(readQueue());
        // The queue only reaches zero after a sync reached the server, so reload
        // even if the offline flag is still set from the last failed read.
        if (prevPending.current > 0 && state.pending === 0) load();
        prevPending.current = state.pending;
      }),
    [],
  );

  const visible = useMemo(() => {
    const sorted = [...bets].sort((a, b) => +new Date(b.placedAt) - +new Date(a.placedAt));
    if (filter === 'pending') return sorted.filter((b) => b.status === 'pending');
    if (filter === 'settled') return sorted.filter((b) => b.status !== 'pending');
    return sorted;
  }, [bets, filter]);

  // Bets saved on this device show first, marked "pending sync" instead of a
  // settled status. They count as pending, so the settled filter hides them.
  const queued = useMemo<Bet[]>(() => {
    if (filter === 'settled') return [];
    return queue.map((q) => ({
      id: q.localId,
      fixtureId: q.payload.fixtureId,
      match: q.payload.match,
      market: q.payload.market,
      outcome: q.payload.outcome,
      modelProb: q.payload.modelProb,
      odds: q.payload.odds,
      impliedProb: 100 / q.payload.odds,
      edgePercent: q.payload.modelProb - 100 / q.payload.odds,
      expectedValue: 0,
      stake: q.payload.stake,
      stakePercent: 0,
      status: 'pending',
      pnl: 0,
      placedAt: new Date(q.queuedAt).toISOString(),
    }));
  }, [queue, filter]);
  const queuedIds = useMemo(() => new Set(queued.map((b) => b.id)), [queued]);
  const rows = useMemo(() => [...queued, ...visible], [queued, visible]);

  const settle = async (bet: Bet, status: 'won' | 'lost' | 'void') => {
    setBusy(bet.id);
    setMsg(null);
    try {
      await api.post(`/bets/${bet.id}/settle`, { status });
      setMsg(`Bet ${bet.id} settled as ${status}.`);
      load();
      onChanged();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not settle the bet.');
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <Loading label="Loading the journal" />;
  if (error) return <Empty>{error}</Empty>;
  if (!stats) return <Empty>No journal statistics available.</Empty>;

  const equity = stats.equityCurve.map((p) => p.bankroll);
  const curve = equity.length > 0 ? [stats.initialBankroll, ...equity] : [stats.initialBankroll];

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Bankroll journal</div>
          <h1 className="page-title">{money(stats.currentBankroll)}</h1>
        </div>
        <div className="inline-form">
          {(['all', 'pending', 'settled'] as const).map((f) => (
            <button
              key={f}
              className="btn btn-sm"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              style={filter === f ? { background: 'var(--model)', color: '#0b0d0c', borderColor: 'var(--model)' } : undefined}
            >
              {f === 'all' ? `All (${bets.length})` : f === 'pending' ? `Pending (${stats.pendingBets})` : `Settled (${stats.settledBets})`}
            </button>
          ))}
        </div>
      </div>

      {msg && <div className="notice" style={{ marginBottom: 12 }}>{msg}</div>}

      <div className="stat-grid" style={{ marginBottom: 16 }}>
        <Stat label="Starting" value={money(stats.initialBankroll)} />
        <Stat label="Net profit" value={money(stats.netProfit)} tone={stats.netProfit >= 0 ? 'pos' : 'neg'} />
        <Stat label="ROI" value={pct(stats.roiPercent)} tone={stats.roiPercent >= 0 ? 'pos' : 'neg'} />
        <Stat label="Win rate" value={pct(stats.winRate)} />
        <Stat label="Staked" value={money(stats.totalStaked)} />
        <Stat label="Max drawdown" value={pct(stats.maxDrawdownPercent)} />
        <Stat label="Brier" value={stats.brierScore === null ? '—' : stats.brierScore.toFixed(3)} />
        <Stat label="Voided" value={stats.voidBets} />
      </div>

      <SectionTitle>Equity curve</SectionTitle>
      <div className="card">
        {curve.length < 2 ? (
          <p className="small faint">Settle a bet to start the curve.</p>
        ) : (
          <>
            <Sparkline values={curve} baseline={stats.initialBankroll} width={620} height={90} />
            <div className="legend" style={{ marginTop: 6 }}>
              <span>Started {money(stats.initialBankroll)}</span>
              <span>Now {money(stats.currentBankroll)}</span>
              <span className="faint">Dashed line is break-even</span>
            </div>
          </>
        )}
      </div>

      <SectionTitle right={<span className="tiny faint">{rows.length} shown</span>}>Bets</SectionTitle>
      {rows.length === 0 ? (
        <Empty>No bets recorded yet. Use the Slate or Edges tab to record one.</Empty>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Match</th>
                  <th>Pick</th>
                  <th className="num-cell">Odds</th>
                  <th className="num-cell">Stake</th>
                  <th className="num-cell">Edge</th>
                  <th>Status</th>
                  <th className="num-cell">P&amp;L</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const isQueued = queuedIds.has(b.id);
                  return (
                  <tr key={b.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{b.match}</div>
                      <div className="tiny faint">{new Date(b.placedAt).toLocaleDateString()}</div>
                    </td>
                    <td>
                      <div>{b.outcome}</div>
                      <div className="tiny faint">{b.market}</div>
                    </td>
                    <td className="num-cell">{b.odds.toFixed(2)}</td>
                    <td className="num-cell">{money(b.stake)}</td>
                    <td className="num-cell muted">{b.edgePercent > 0 ? '+' : ''}{b.edgePercent.toFixed(1)}%</td>
                    <td>
                      {isQueued ? (
                        <Chip tone="med">pending sync</Chip>
                      ) : (
                        <Chip tone={STATUS_TONE[b.status]}>
                          {b.status}{b.actualScore ? ` · ${b.actualScore}` : ''}
                        </Chip>
                      )}
                    </td>
                    <td className="num-cell" style={{ color: b.pnl > 0 ? 'var(--model)' : b.pnl < 0 ? 'var(--danger)' : undefined }}>
                      {b.status === 'pending' ? '—' : money(b.pnl)}
                    </td>
                    <td>
                      {isQueued ? (
                        <span className="tiny faint">Waiting for connection</span>
                      ) : b.status === 'pending' && (
                        <span className="inline-form">
                          <button className="btn btn-sm" disabled={busy === b.id} onClick={() => settle(b, 'won')}>Won</button>
                          <button className="btn btn-sm" disabled={busy === b.id} onClick={() => settle(b, 'lost')}>Lost</button>
                          <button className="btn btn-sm" disabled={busy === b.id} onClick={() => settle(b, 'void')}>Void</button>
                        </span>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <SectionTitle>Why voids matter</SectionTitle>
      <p className="small muted" style={{ maxWidth: 620 }}>
        A void returns the stake and leaves the record intact. Markets the app cannot
        interpret are voided rather than marked lost, so an unknown bet can never
        silently drain the bankroll. Closing a fixture through its result endpoint
        settles every pending bet on it automatically.
      </p>
    </div>
  );
}
