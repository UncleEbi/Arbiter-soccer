import { useMemo, useState } from 'react';
import type { PredictionRow, Sport } from '../types';
import { Chip, Empty, Loading, SectionTitle } from '../ui';

const SPORT_NAME: Record<Sport, string> = { soccer: 'Football', basketball: 'Basketball', hockey: 'Ice hockey', tennis: 'Tennis' };

/** Flatten every sport's native prediction shape into two comparable numbers:
 *  the model's probability for the listed side, and the market's implied price. */
function primaryLine(r: PredictionRow): { label: string; model: number; market?: number; odds?: number } {
  const p = r.prediction;
  if (p.outcomeProbabilities) {
    return { label: r.homeTeam, model: p.outcomeProbabilities.homeWin, market: r.odds ? 100 / r.odds.home : undefined, odds: r.odds?.home };
  }
  if (p.moneylineProbabilities) {
    return { label: r.homeTeam, model: p.moneylineProbabilities.homeWin, market: r.odds ? 100 / r.odds.home : undefined, odds: r.odds?.home };
  }
  if (p.matchWinner) {
    return { label: r.homeTeam, model: p.matchWinner.player1Prob, market: r.odds ? 100 / r.odds.home : undefined, odds: r.odds?.home };
  }
  return { label: r.homeTeam, model: 50 };
}

function secondaryLine(r: PredictionRow): { label: string; model: number } | null {
  const p = r.prediction;
  if (p.outcomeProbabilities) return { label: 'Draw', model: p.outcomeProbabilities.draw };
  if (p.regulation60m) return { label: 'Reg. draw', model: p.regulation60m.draw };
  if (p.totals?.over25 !== undefined) return { label: 'Over 2.5', model: p.totals.over25 };
  if (p.totalGames) return { label: `Over ${p.totalGames.line} games`, model: p.totalGames.overProb };
  return null;
}

export default function Matrix({ rows, loading }: { rows: PredictionRow[]; loading: boolean }) {
  const [sortKey, setSortKey] = useState<'kickoff' | 'confidence' | 'edge'>('confidence');

  const enriched = useMemo(() => {
    const list = rows.map((r) => {
      const primary = primaryLine(r);
      const edge = primary.market !== undefined ? primary.model - primary.market : null;
      const rank = { 'Very High': 4, High: 3, Moderate: 2, 'Low (Toss-up)': 1 }[r.prediction.confidenceRating] ?? 0;
      return { r, primary, secondary: secondaryLine(r), edge, rank };
    });
    return [...list].sort((a, b) => {
      if (sortKey === 'edge') return (b.edge ?? -999) - (a.edge ?? -999);
      if (sortKey === 'kickoff') return +new Date(a.r.kickoffDate) - +new Date(b.r.kickoffDate);
      return b.rank - a.rank;
    });
  }, [rows, sortKey]);

  if (loading && rows.length === 0) return <Loading label="Building cross-sport matrix" />;
  if (rows.length === 0) return <Empty>No fixtures available to compare.</Empty>;

  const bySport = (s: Sport) => enriched.filter((e) => e.r.sport === s).length;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Cross-sport matrix</div>
          <h1 className="page-title">Every fixture on one axis</h1>
        </div>
        <div className="inline-form">
          <label className="small muted" htmlFor="sort">Sort by</label>
          <select id="sort" className="field small" value={sortKey} onChange={(e) => setSortKey(e.target.value as any)}>
            <option value="confidence">Model confidence</option>
            <option value="edge">Model vs market edge</option>
            <option value="kickoff">Kick-off time</option>
          </select>
        </div>
      </div>

      <p className="small muted" style={{ maxWidth: 620, marginBottom: 14 }}>
        Each model reports a different set of markets. This table reduces them to the home side's
        win probability plus one secondary line, so football, basketball, hockey and tennis can be
        read side by side.
      </p>

      <div className="inline-form" style={{ marginBottom: 12 }}>
        {(Object.keys(SPORT_NAME) as Sport[]).map((s) => (
          <Chip key={s} tone="tag">{SPORT_NAME[s]} · {bySport(s)}</Chip>
        ))}
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Fixture</th>
                <th>Sport</th>
                <th>Home win (model)</th>
                <th>Market</th>
                <th style={{ textAlign: 'right' }}>Edge</th>
                <th>Secondary line</th>
                <th>Confidence</th>
              </tr>
            </thead>
            <tbody>
              {enriched.map(({ r, primary, secondary, edge }) => (
                <tr key={r.fixtureId}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.homeTeam} <span className="faint">v</span> {r.awayTeam}</div>
                    <div className="tiny faint">{r.league}</div>
                  </td>
                  <td className="small muted">{SPORT_NAME[r.sport]}</td>
                  <td className="num-cell">{primary.model.toFixed(1)}%</td>
                  <td className="num-cell">{primary.market !== undefined ? `${primary.market.toFixed(1)}%` : <span className="faint">—</span>}</td>
                  <td className="num-cell" style={{ color: edge !== null && edge > 0 ? 'var(--model)' : edge !== null && edge < 0 ? 'var(--danger)' : undefined, fontWeight: 600 }}>
                    {edge !== null ? `${edge > 0 ? '+' : ''}${edge.toFixed(1)}%` : '—'}
                  </td>
                  <td className="small">
                    {secondary ? <><span className="muted">{secondary.label}</span> <span className="mono">{secondary.model.toFixed(1)}%</span></> : <span className="faint">—</span>}
                  </td>
                  <td>
                    <Chip tone={r.prediction.confidenceRating === 'Very High' || r.prediction.confidenceRating === 'High' ? 'high' : r.prediction.confidenceRating === 'Moderate' ? 'med' : 'low'}>
                      {r.prediction.confidenceRating}
                    </Chip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <SectionTitle>Reading the edge column</SectionTitle>
      <p className="small muted" style={{ maxWidth: 620 }}>
        Positive means the market's implied probability (after removing the bookmaker margin it is
        still raw 1/odds here) sits below the model's number, i.e. the price is longer than the model
        thinks it should be. That is the only column that should drive a staking decision.
      </p>
    </div>
  );
}
