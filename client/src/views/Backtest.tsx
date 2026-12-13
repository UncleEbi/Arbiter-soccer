import { useEffect, useMemo, useState } from 'react';
import type { BacktestResult } from '../types';
import { api } from '../api';
import { Chip, Empty, Loading, SectionTitle, Sparkline, Stat, money, pct } from '../ui';

const STRATEGIES = [
  { key: 'half-kelly', label: 'Half Kelly', note: 'Default. Aggressive but survivable.' },
  { key: 'quarter-kelly', label: 'Quarter Kelly', note: 'Slowest growth, smallest drawdowns.' },
  { key: 'full-kelly', label: 'Full Kelly', note: 'Maximum theoretical growth, brutal swings.' },
  { key: 'flat-stake', label: 'Flat 2%', note: 'Same stake every bet. No model sizing.' },
] as const;

type StrategyKey = (typeof STRATEGIES)[number]['key'];

export default function Backtest() {
  const [strategy, setStrategy] = useState<StrategyKey>('half-kelly');
  const [minEdge, setMinEdge] = useState(1);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<'chrono' | 'edge'>('chrono');

  const run = (next: StrategyKey, edge: number) => {
    setLoading(true);
    setError(null);
    api
      .post<{ success: boolean; result: BacktestResult }>('/backtest', {
        strategy: next,
        minEdgePercent: edge,
        initialBankroll: 1000,
      })
      .then((r) => setResult(r.result))
      .catch((e) => setError(e instanceof Error ? e.message : 'The backtest could not run.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    run('half-kelly', 1);
  }, []);

  const bets = useMemo(() => {
    if (!result) return [];
    const list = [...result.bets];
    if (sort === 'edge') list.sort((a, b) => b.edgePercent - a.edgePercent);
    return list;
  }, [result, sort]);

  const curve = result ? [result.initialBankroll, ...result.equityCurve.map((p) => p.bankroll)] : [];
  const losing = result ? result.bets.filter((b) => !b.won) : [];

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Walk-forward simulation</div>
          <h1 className="page-title">Backtest</h1>
          <p className="small muted" style={{ maxWidth: 620, marginTop: 6 }}>
            Every strategy is replayed over the same historical sample with the same
            model probabilities, so the only difference is staking.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="inline-form" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
          {STRATEGIES.map((s) => (
            <button
              key={s.key}
              className="btn btn-sm"
              aria-pressed={strategy === s.key}
              onClick={() => {
                setStrategy(s.key);
                run(s.key, minEdge);
              }}
              style={
                strategy === s.key
                  ? { background: 'var(--model)', color: '#0b0d0c', borderColor: 'var(--model)' }
                  : undefined
              }
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="small faint" style={{ marginBottom: 12 }}>
          {STRATEGIES.find((s) => s.key === strategy)?.note}
        </div>

        <label className="small" style={{ display: 'block', maxWidth: 320 }}>
          <span className="faint">Minimum edge: {minEdge.toFixed(1)}%</span>
          <input
            type="range"
            min={0}
            max={15}
            step={0.5}
            value={minEdge}
            onChange={(e) => setMinEdge(parseFloat(e.target.value))}
            onMouseUp={() => run(strategy, minEdge)}
            onTouchEnd={() => run(strategy, minEdge)}
            onKeyUp={() => run(strategy, minEdge)}
            style={{ width: '100%' }}
          />
        </label>
        <p className="tiny faint" style={{ marginTop: 6 }}>
          Raising the threshold filters out marginal bets. If the model has no real
          skill, a higher threshold usually means fewer bets and a steadily worse curve.
        </p>
      </div>

      {error && <div className="notice err" style={{ marginTop: 16 }}>{error}</div>}

      {loading && <Loading label="Simulating" />}

      {!loading && result && (
        <>
          <div className="stat-grid" style={{ marginTop: 16 }}>
            <Stat label="Final bankroll" value={money(result.finalBankroll)} tone={result.netProfit >= 0 ? 'pos' : 'neg'} />
            <Stat label="Net profit" value={money(result.netProfit)} tone={result.netProfit >= 0 ? 'pos' : 'neg'} />
            <Stat label="ROI" value={pct(result.roiPercent)} tone={result.roiPercent >= 0 ? 'pos' : 'neg'} />
            <Stat label="Win rate" value={pct(result.winRate)} />
            <Stat label="Bets" value={`${result.betsPlaced} of ${result.totalMatchesAnalyzed}`} />
            <Stat label="Won / lost" value={`${result.betsWon} / ${result.betsLost}`} />
            <Stat label="Max drawdown" value={pct(result.maxDrawdownPercent)} tone={result.maxDrawdownPercent > 10 ? 'neg' : undefined} />
            <Stat label="Brier" value={result.brierScore.toFixed(3)} />
          </div>

          <SectionTitle right={<span className="tiny faint">{result.strategyUsed}</span>}>Equity curve</SectionTitle>
          <div className="card">
            <Sparkline values={curve} baseline={result.initialBankroll} width={640} height={100} />
            <div className="legend" style={{ marginTop: 8 }}>
              <span>Start {money(result.initialBankroll)}</span>
              <span>Peak drawdown {money(result.maxDrawdownAmount)}</span>
              <span>End {money(result.finalBankroll)}</span>
            </div>
          </div>

          <SectionTitle
            right={
              <span className="inline-form">
                <button className="btn btn-sm" aria-pressed={sort === 'chrono'} onClick={() => setSort('chrono')}>By time</button>
                <button className="btn btn-sm" aria-pressed={sort === 'edge'} onClick={() => setSort('edge')}>By edge</button>
              </span>
            }
          >
            Simulated bets
          </SectionTitle>

          {result.bets.length === 0 ? (
            <Empty>
              No bets cleared the {minEdge.toFixed(1)}% edge floor, so the bankroll never moved.
              Lower the threshold to see the model in action.
            </Empty>
          ) : (
            <div className="card" style={{ padding: 0 }}>
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Match</th>
                      <th>Pick</th>
                      <th>Result</th>
                      <th className="num-cell">Model</th>
                      <th className="num-cell">Odds</th>
                      <th className="num-cell">Edge</th>
                      <th className="num-cell">Stake</th>
                      <th className="num-cell">P&amp;L</th>
                      <th className="num-cell">Bank</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bets.map((b, i) => (
                      <tr key={`${b.fixtureId}-${b.chosenOutcome}-${i}`}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{b.match}</div>
                          <div className="tiny faint">{b.score}</div>
                        </td>
                        <td>{b.chosenOutcome}</td>
                        <td>
                          <Chip tone={b.won ? 'high' : 'low'}>{b.won ? 'Won' : 'Lost'}</Chip>
                        </td>
                        <td className="num-cell muted">{b.modelProb.toFixed(1)}%</td>
                        <td className="num-cell">{b.odds.toFixed(2)}</td>
                        <td className="num-cell" style={{ color: 'var(--model)' }}>+{b.edgePercent.toFixed(1)}%</td>
                        <td className="num-cell">{money(b.stake)}</td>
                        <td className="num-cell" style={{ color: b.pnl > 0 ? 'var(--model)' : 'var(--danger)' }}>
                          {money(b.pnl)}
                        </td>
                        <td className="num-cell muted">{money(b.bankrollAfter)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <SectionTitle>Reading this honestly</SectionTitle>
          <p className="small muted" style={{ maxWidth: 660 }}>
            {losing.length > 0 ? (
              <>
                {losing.length} of {result.betsPlaced} simulated bets lost, and the peak
                drawdown reached {pct(result.maxDrawdownPercent)}. A backtest only shows what
                the current model would have done on this sample — it is not evidence the
                model will win going forward.
              </>
            ) : (
              <>
                Every bet won, which is a red flag rather than a triumph: the sample is
                small and derived from the same assumptions as the model. Treat a clean
                sweep as a sign the data is too easy, not that the strategy is proven.
              </>
            )}
          </p>
        </>
      )}
    </div>
  );
}
