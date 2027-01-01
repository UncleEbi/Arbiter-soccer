import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import type { JournalStats, PredictionRow, ValueOpportunity } from './types';
import { money, pct, relativeKickoff } from './ui';
import { applyUpdate, subscribeToUpdate } from './pwaUpdate';
import { getOfflineState, setOfflineState, subscribeOffline, type OfflineState } from './offline';
import { flushPendingBets, readQueue } from './pendingBets';
import ErrorBoundary from './ErrorBoundary';
import Slate from './views/Slate';
import Matrix from './views/Matrix';
import Edges from './views/Edges';
import Calibration from './views/Calibration';
import Ratings from './views/Ratings';
import Brief from './views/Brief';
import Feeds from './views/Feeds';
import Journal from './views/Journal';
import History from './views/History';
import Backtest from './views/Backtest';

export type ViewKey =
  | 'slate'
  | 'matrix'
  | 'edges'
  | 'journal'
  | 'history'
  | 'backtest'
  | 'ratings'
  | 'calibration'
  | 'brief'
  | 'feeds';

const NAV: Array<{ key: ViewKey; label: string; glyph: string }> = [
  { key: 'slate', label: 'Slate', glyph: '▤' },
  { key: 'matrix', label: 'Matrix', glyph: '▥' },
  { key: 'edges', label: 'Edges', glyph: '◈' },
  { key: 'journal', label: 'Journal', glyph: '▦' },
  { key: 'history', label: 'History', glyph: '◷' },
  { key: 'backtest', label: 'Backtest', glyph: '◺' },
  { key: 'ratings', label: 'Ratings', glyph: '⌁' },
  { key: 'calibration', label: 'Calibration', glyph: '◑' },
  { key: 'brief', label: 'Brief', glyph: '✉' },
  { key: 'feeds', label: 'Feeds', glyph: '⇄' },
];

export default function App() {
  const [view, setView] = useState<ViewKey>('slate');
  const [rows, setRows] = useState<PredictionRow[]>([]);
  const [journal, setJournal] = useState<JournalStats | null>(null);
  const [edges, setEdges] = useState<ValueOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const [net, setNet] = useState<OfflineState>(getOfflineState());

  const load = useCallback(async () => {
    try {
      setError(null);
      const [pred, stats, vals] = await Promise.all([
        api.get<{ total: number; generatedAt?: string; predictions: PredictionRow[] }>('/matches/predictions'),
        api.get<JournalStats>('/journal/stats'),
        api.get<{ opportunities: ValueOpportunity[] }>('/matches/value-bets'),
      ]);
      // Guard the shapes: a malformed or unexpected payload must degrade to an
      // empty view rather than crashing on the first render.
      setRows(Array.isArray(pred?.predictions) ? pred.predictions : []);
      setUpdatedAt(typeof pred?.generatedAt === 'string' ? pred.generatedAt : new Date().toISOString());
      setJournal(stats && typeof stats === 'object' ? stats : null);
      setEdges(Array.isArray(vals?.opportunities) ? vals.opportunities : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the prediction API.');
      setRows([]);
      setEdges([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => subscribeToUpdate(setUpdateReady), []);

  useEffect(() => subscribeOffline(setNet), []);

  // Send any bets saved while offline, on load and when the connection returns.
  useEffect(() => {
    setOfflineState({ pending: readQueue().length });
    const sync = () => {
      flushPendingBets().then(({ sent }) => {
        if (sent > 0) load();
      });
    };
    window.addEventListener('online', sync);
    sync();
    return () => window.removeEventListener('online', sync);
  }, [load]);

  const refresh = () => {
    setLoading(true);
    // A pending bet may go out on this refresh, so reload the data after it.
    flushPendingBets().finally(load);
  };

  const topEdges = useMemo(() => {
    return [...edges]
      .flatMap((o) =>
        o.valueAnalysis.valueBets
          .filter((b) => b.isValueBet)
          .map((b) => ({ fixtureId: o.fixtureId, match: o.match, kickoffDate: o.kickoffDate, bet: b })),
      )
      .sort((a, b) => b.bet.edgePercent - a.bet.edgePercent)
      .slice(0, 5);
  }, [edges]);

  const upcoming = useMemo(
    () => rows.filter((r) => r.status !== 'finished').length,
    [rows],
  );

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">ARBITER</span>
          <span className="brand-sub">Signal desk</span>
        </div>
        <span className="topbar-spacer" />
        <span className="small muted" style={{ display: 'flex', alignItems: 'center' }}>
          <span className={`live-dot ${error || net.offline ? 'off' : ''}`} />
          {net.offline
            ? 'Offline · saved data'
            : error
              ? 'API offline'
              : `${upcoming} fixtures · ${edges.length} with edge${updatedAt ? ` · updated ${new Date(updatedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : ''}`}
        </span>
        {net.pending > 0 && (
          <span className="chip chip-med" title="Bets saved on this device and not sent yet">
            {net.pending} bet{net.pending === 1 ? '' : 's'} pending sync
          </span>
        )}
        <div className="bankroll-chip">
          <span className="label">Bankroll</span>
          <span className="num" style={{ fontWeight: 600 }}>
            {journal ? money(journal.currentBankroll) : '—'}
          </span>
        </div>
        {updateReady && (
          <button
            className="btn btn-sm btn-primary"
            onClick={applyUpdate}
            title="Load the new version of the app"
          >
            Update ready · Reload
          </button>
        )}
        <button className="btn btn-sm" onClick={refresh} disabled={loading}>
          {loading ? 'Syncing' : 'Refresh'}
        </button>
      </header>

      <div className="body-grid">
        <nav className="rail" aria-label="Sections">
          {NAV.map((n) => (
            <button
              key={n.key}
              className="rail-btn"
              aria-current={view === n.key}
              onClick={() => setView(n.key)}
            >
              <span className="glyph" aria-hidden="true">{n.glyph}</span>
              <span>{n.label}</span>
            </button>
          ))}
        </nav>

        <main className="main">
          <ErrorBoundary resetKey={view}>
          {net.offline && (
            <div className="notice" style={{ marginBottom: 16 }}>
              You are offline. This is the last saved data{net.cachedAt ? ` from ${new Date(net.cachedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}.
              New bets are saved on this device and sent when the connection returns.
            </div>
          )}
          {net.notice && (
            <div className="notice err" style={{ marginBottom: 16 }}>
              {net.notice}{' '}
              <button className="btn btn-ghost btn-sm" onClick={() => setOfflineState({ notice: null })}>dismiss</button>
            </div>
          )}
          {error && (
            <div className="notice err" style={{ marginBottom: 16 }}>
              {error} The dashboard reads live predictions from the API — start the server and refresh, or reconnect to see the last saved data.
            </div>
          )}

          {view === 'slate' && <Slate rows={rows} loading={loading} journal={journal} onChanged={refresh} />}
          {view === 'matrix' && <Matrix rows={rows} loading={loading} />}
          {view === 'edges' && <Edges opportunities={edges} rows={rows} loading={loading} journal={journal} onChanged={refresh} />}
          {view === 'journal' && <Journal onChanged={refresh} />}
          {view === 'history' && <History />}
          {view === 'backtest' && <Backtest />}
          {view === 'ratings' && <Ratings />}
          {view === 'calibration' && <Calibration />}
          {view === 'brief' && <Brief />}
          {view === 'feeds' && <Feeds onSynced={refresh} />}
          </ErrorBoundary>
        </main>

        <aside className="aside">
          <div className="aside-block">
            <div className="card-title" style={{ marginBottom: 8 }}>Top edges</div>
            {topEdges.length === 0 && <p className="small faint">No price beats the model right now.</p>}
            {topEdges.map((e) => (
              <div className="edge-item" key={`${e.fixtureId}-${e.bet.outcome}`}>
                <div className="edge-top">
                  <span className="edge-name">{e.match}</span>
                  <span className="edge-edge">+{e.bet.edgePercent.toFixed(1)}%</span>
                </div>
                <div className="edge-meta">
                  {e.bet.outcome} @ {e.bet.odds.toFixed(2)} · model {pct(e.bet.modelProbability)} · {relativeKickoff(e.kickoffDate)}
                </div>
              </div>
            ))}
          </div>

          <div className="aside-block">
            <div className="card-title" style={{ marginBottom: 8 }}>Legend</div>
            <div className="legend" style={{ display: 'grid', gap: 6 }}>
              <span><i className="swatch" style={{ background: 'var(--model)' }} /> Model probability</span>
              <span><i className="swatch" style={{ background: 'var(--market)' }} /> Market implied</span>
            </div>
            <p className="tiny faint" style={{ marginTop: 10, lineHeight: 1.5 }}>
              A market tick left of the filled bar means the price pays more than the model thinks
              the outcome is worth.
            </p>
          </div>

          <div className="aside-block">
            <div className="card-title" style={{ marginBottom: 8 }}>Today</div>
            <div className="kv"><span className="muted">Staked</span><span className="num">{journal ? money(journal.totalStaked) : '—'}</span></div>
            <div className="kv"><span className="muted">Net</span><span className="num" style={{ color: (journal?.netProfit ?? 0) >= 0 ? 'var(--model)' : 'var(--danger)' }}>{journal ? money(journal.netProfit) : '—'}</span></div>
            <div className="kv"><span className="muted">Win rate</span><span className="num">{journal ? pct(journal.winRate) : '—'}</span></div>
            <div className="kv"><span className="muted">Max drawdown</span><span className="num">{journal ? pct(journal.maxDrawdownPercent) : '—'}</span></div>
          </div>
        </aside>
      </div>
    </div>
  );
}
