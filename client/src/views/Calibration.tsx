import { useEffect, useState } from 'react';
import type { CalibrationMetrics, LearningBacktestResult, LearningStatus, Sport } from '../types';
import { api } from '../api';
import { Empty, Loading, SectionTitle, Stat } from '../ui';

const SPORT_NAME: Record<Sport, string> = { soccer: 'Football', basketball: 'Basketball', hockey: 'Ice hockey', tennis: 'Tennis' };
const GAP = { 'well-calibrated': 'var(--model)', overconfident: 'var(--danger)', underconfident: 'var(--amber)', sparse: 'var(--ink-faint)' } as const;

export default function Calibration() {
  const [data, setData] = useState<CalibrationMetrics | null>(null);
  const [learning, setLearning] = useState<LearningStatus | null>(null);
  const [backtest, setBacktest] = useState<LearningBacktestResult | null>(null);
  const [sport, setSport] = useState<Sport | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .get<CalibrationMetrics>(`/calibration/metrics${sport === 'all' ? '' : `?sport=${sport}`}`)
      .then((d) => { setData(d); setError(null); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [sport]);

  useEffect(() => {
    api
      .get<LearningStatus>('/learning/status')
      .then(setLearning)
      .catch(() => setLearning(null));
    api
      .get<LearningBacktestResult>('/learning/backtest')
      .then(setBacktest)
      .catch(() => setBacktest(null));
  }, []);

  const maxSamples = data ? Math.max(1, ...data.bins.map((b) => b.sampleCount)) : 1;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Calibration</div>
          <h1 className="page-title">Does 70% mean 70%?</h1>
        </div>
        <div className="inline-form">
          {(['all', 'soccer', 'basketball', 'hockey', 'tennis'] as const).map((s) => (
            <button key={s} className="btn btn-sm" aria-pressed={sport === s} onClick={() => setSport(s)}
              style={sport === s ? { background: 'var(--model)', color: '#0b0d0c', borderColor: 'var(--model)' } : undefined}>
              {s === 'all' ? 'All' : SPORT_NAME[s]}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="notice err">{error}</div>}
      {loading && !data ? <Loading label="Computing calibration" /> : !data ? <Empty>No calibration data.</Empty> : (
        <>
          <div className="stat-grid" style={{ marginBottom: 6 }}>
            <Stat label="Predictions" value={data.totalPredictions} />
            <Stat label="Brier score" value={data.brierScore.toFixed(3)} />
            <Stat label="Log loss" value={data.logLoss.toFixed(3)} />
            <Stat label="ECE" value={`${data.expectedCalibrationError.toFixed(1)}%`} />
            <Stat label="Max error" value={`${data.maxCalibrationError.toFixed(1)}%`} />
            <Stat label="Quality" value={data.calibrationQuality} />
          </div>

          <div className="notice" style={{ margin: '12px 0 16px' }}>
            The tracker ships with a seeded demonstration sample, so these figures describe the
            seeded data as much as live results. Only records created by recording real match
            results should be read as evidence about the model.
          </div>

          <SectionTitle>Reliability — predicted vs observed</SectionTitle>
          <div className="card">
            <div className="legend" style={{ marginBottom: 12 }}>
              <span><i className="swatch" style={{ background: 'var(--ink)' }} /> predicted</span>
              <span><i className="swatch" style={{ background: 'var(--model)' }} /> observed</span>
            </div>
            {data.bins.map((b) => (
              <div key={b.binIndex} style={{ display: 'grid', gridTemplateColumns: '66px 1fr 62px', gap: 10, alignItems: 'center', padding: '5px 0' }}>
                <span className="tiny mono muted">{b.range}</span>
                <div style={{ position: 'relative', height: 16, background: 'var(--rule)', borderRadius: 2 }}>
                  <div style={{ position: 'absolute', inset: '0 auto 0 0', width: `${b.predictedAvg}%`, background: 'var(--ink)', opacity: 0.25, borderRadius: 2 }} />
                  <div style={{ position: 'absolute', top: 2, bottom: 2, width: `${b.empiricalWinRate}%`, background: GAP[b.status], borderRadius: 2, opacity: b.sampleCount === 0 ? 0 : 1 }} />
                </div>
                <span className="tiny mono" style={{ textAlign: 'right', color: GAP[b.status] }}>
                  {b.sampleCount > 0 ? `${b.empiricalWinRate.toFixed(0)}%` : '—'}
                </span>
              </div>
            ))}
            <p className="tiny faint" style={{ marginTop: 8 }}>
              Faint ink bar is the average predicted probability in each decile; the coloured bar is
              the share of those predictions that actually happened.
            </p>
          </div>

          <SectionTitle>Sample weight per decile</SectionTitle>
          <div className="card">
            {data.bins.map((b) => (
              <div key={b.binIndex} style={{ display: 'grid', gridTemplateColumns: '66px 1fr 54px', gap: 10, alignItems: 'center', padding: '3px 0' }}>
                <span className="tiny mono muted">{b.range}</span>
                <div className="bar-track" style={{ height: 6 }}>
                  <div className="bar-model" style={{ width: `${(b.sampleCount / maxSamples) * 100}%` }} />
                </div>
                <span className="tiny mono" style={{ textAlign: 'right' }}>{b.sampleCount}</span>
              </div>
            ))}
          </div>

          <SectionTitle>Adaptive learning — corrections from settled results</SectionTitle>
          <div className="card" style={{ padding: 0 }}>
            {!learning || learning.markets.every((m) => m.samples === 0) ? (
              <p className="tiny faint" style={{ padding: 12 }}>
                No settled results yet. Each recorded result teaches the model where its
                Over 1.5, Go-Go (BTTS) and straight-win calls were wrong.
              </p>
            ) : (
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Market</th>
                      <th className="num-cell">Results</th>
                      <th className="num-cell">Misses</th>
                      <th className="num-cell">Predicted</th>
                      <th className="num-cell">Actual</th>
                      <th className="num-cell">Correction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {learning.markets.map((m) => (
                      <tr key={m.market}>
                        <td>{m.label}</td>
                        <td className="num-cell">{m.samples}</td>
                        <td className="num-cell">{m.misses}</td>
                        <td className="num-cell">{m.samples > 0 ? `${m.predictedAvg.toFixed(0)}%` : '—'}</td>
                        <td className="num-cell">{m.samples > 0 ? `${m.actualRate.toFixed(0)}%` : '—'}</td>
                        <td className="num-cell" style={{ color: m.shiftAt50 === 0 ? 'var(--ink-faint)' : m.shiftAt50 > 0 ? 'var(--model)' : 'var(--danger)' }}>
                          {m.samples === 0 || m.shiftAt50 === 0 ? 'none' : `${m.shiftAt50 > 0 ? '+' : ''}${m.shiftAt50.toFixed(1)} pts`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="tiny faint" style={{ padding: '8px 12px' }}>
                  Correction is the change applied to new predictions at a 50% probability, learned
                  from the last 60 settled results per market. A correction appears after 5 results.
                </p>
              </div>
            )}
          </div>

          <SectionTitle>Learning backtest — raw vs corrected</SectionTitle>
          <div className="card" style={{ padding: 0 }}>
            {!backtest || backtest.matches === 0 ? (
              <p className="tiny faint" style={{ padding: 12 }}>
                No settled results yet. Record match results to replay them through the learner
                and compare the raw and corrected calls.
              </p>
            ) : (
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Market</th>
                      <th className="num-cell">Results</th>
                      <th className="num-cell">Raw hit</th>
                      <th className="num-cell">Corrected hit</th>
                      <th className="num-cell">Raw Brier</th>
                      <th className="num-cell">Corrected Brier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backtest.summary.map((r) => {
                      const hitDelta = r.correctedHitRate - r.rawHitRate;
                      const brierDelta = r.correctedBrier - r.rawBrier;
                      return (
                        <tr key={r.key}>
                          <td>{r.label}</td>
                          <td className="num-cell">{r.samples}</td>
                          <td className="num-cell">{r.rawHitRate.toFixed(1)}%</td>
                          <td className="num-cell" style={{ color: hitDelta > 0 ? 'var(--model)' : hitDelta < 0 ? 'var(--danger)' : undefined }}>
                            {r.correctedHitRate.toFixed(1)}%
                          </td>
                          <td className="num-cell">{r.rawBrier.toFixed(3)}</td>
                          <td className="num-cell" style={{ color: brierDelta < 0 ? 'var(--model)' : brierDelta > 0 ? 'var(--danger)' : undefined }}>
                            {r.correctedBrier.toFixed(3)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="tiny faint" style={{ padding: '8px 12px' }}>
                  Walk-forward replay of {backtest.matches} settled result{backtest.matches === 1 ? '' : 's'}: each match is scored using
                  only earlier results, then teaches the learner. A hit means the called side matched the result.
                  Straight wins use the 1X2 pick; their Brier score is averaged over home, draw and away. The first{' '}
                  {backtest.warmup} results warm up the learner before corrections start. Lower Brier is better.
                </p>
              </div>
            )}
          </div>

          <SectionTitle>By sport</SectionTitle>
          <div className="card" style={{ padding: 0 }}>
            <div className="tbl-wrap">
              <table>
                <thead>
                  <tr><th>Sport</th><th className="num-cell">Records</th><th className="num-cell">Brier</th><th className="num-cell">ECE</th></tr>
                </thead>
                <tbody>
                  {Object.entries(data.bySport).map(([s, v]) => (
                    <tr key={s}>
                      <td>{SPORT_NAME[s as Sport] ?? s}</td>
                      <td className="num-cell">{v.count}</td>
                      <td className="num-cell">{v.brierScore.toFixed(3)}</td>
                      <td className="num-cell">{v.ece.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
