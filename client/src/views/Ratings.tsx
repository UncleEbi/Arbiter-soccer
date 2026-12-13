import { useEffect, useMemo, useState } from 'react';
import type { RatingItem, Sport } from '../types';
import { api } from '../api';
import { Empty, Loading, SectionTitle, Sparkline } from '../ui';

const SPORT_NAME: Record<Sport, string> = { soccer: 'Football', basketball: 'Basketball', hockey: 'Ice hockey', tennis: 'Tennis' };
const TREND_GLYPH = { improving: '▲', declining: '▼', stable: '▬' } as const;
const TREND_COLOR = { improving: 'var(--model)', declining: 'var(--danger)', stable: 'var(--ink-faint)' } as const;

export default function Ratings() {
  const [teams, setTeams] = useState<RatingItem[]>([]);
  const [sport, setSport] = useState<Sport | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .get<{ total: number; ratings: RatingItem[] }>(`/ratings/teams${sport === 'all' ? '' : `?sport=${sport}`}`)
      .then((d) => {
        // The endpoint returns { total, ratings }. Guard the shape so an
        // unexpected payload degrades to an empty table instead of crashing.
        setTeams(Array.isArray(d?.ratings) ? d.ratings : []);
        setError(null);
      })
      .catch((e) => {
        setTeams([]);
        setError(e instanceof Error ? e.message : 'Could not load team ratings.');
      })
      .finally(() => setLoading(false));
  }, [sport]);

  const rows = useMemo(
    () => [...teams].sort((a, b) => b.homeAttack - a.homeAttack),
    [teams],
  );

  const selected = rows.find((t) => t.normalizedName === open) ?? null;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Bayesian ratings</div>
          <h1 className="page-title">Strength, updated per result</h1>
        </div>
        <div className="inline-form">
          {(['all', 'soccer', 'basketball', 'hockey', 'tennis'] as const).map((s) => (
            <button
              key={s}
              className="btn btn-sm"
              aria-pressed={sport === s}
              onClick={() => setSport(s)}
              style={sport === s ? { background: 'var(--model)', color: '#0b0d0c', borderColor: 'var(--model)' } : undefined}
            >
              {s === 'all' ? 'All' : SPORT_NAME[s]}
            </button>
          ))}
        </div>
      </div>

      <p className="small muted" style={{ maxWidth: 620, marginBottom: 14 }}>
        Attack and defence multipliers are nudged after every recorded result, with mild reversion
        to 1.00 so a single blowout cannot rewrite a season. Trend compares the latest update with
        the previous one.
      </p>

      {error && <div className="notice err">{error}</div>}
      {loading && teams.length === 0 ? (
        <Loading label="Loading ratings" />
      ) : rows.length === 0 ? (
        <Empty>No ratings stored yet.</Empty>
      ) : (
        <div className="two-col">
          <div className="card" style={{ padding: 0 }}>
            <div className="tbl-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Team</th>
                    <th className="num-cell">Attack</th>
                    <th className="num-cell">Defence</th>
                    <th className="num-cell">Games</th>
                    <th>Trend</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => (
                    <tr
                      key={t.normalizedName}
                      onClick={() => setOpen(t.normalizedName)}
                      style={{ cursor: 'pointer', background: open === t.normalizedName ? 'var(--model-wash)' : undefined }}
                    >
                      <td>
                        <div style={{ fontWeight: 600 }}>{t.team}</div>
                        <div className="tiny faint">{SPORT_NAME[t.sport]}</div>
                      </td>
                      <td className="num-cell">{t.homeAttack.toFixed(2)}</td>
                      <td className="num-cell">{t.homeDefence.toFixed(2)}</td>
                      <td className="num-cell muted">{t.matchesAnalyzed}</td>
                      <td style={{ color: TREND_COLOR[t.formTrend], fontWeight: 600 }}>
                        {TREND_GLYPH[t.formTrend]} <span className="tiny">{t.formTrend}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            {selected ? (
              <div className="card">
                <div className="card-head">
                  <span className="card-title">{selected.team}</span>
                  <span className="tiny faint">{selected.matchesAnalyzed} games analysed</span>
                </div>
                <div className="stat-grid" style={{ marginBottom: 12 }}>
                  <div className="stat"><div className="k">Home attack</div><div className="v">{selected.homeAttack.toFixed(2)}</div></div>
                  <div className="stat"><div className="k">Away attack</div><div className="v">{selected.awayAttack.toFixed(2)}</div></div>
                  <div className="stat"><div className="k">Home defence</div><div className="v">{selected.homeDefence.toFixed(2)}</div></div>
                  <div className="stat"><div className="k">Home edge</div><div className="v">{selected.homeAdvantage.toFixed(2)}</div></div>
                </div>

                <div className="card-title" style={{ marginBottom: 6 }}>Attack rating history</div>
                <Sparkline
                  values={(selected.history ?? []).map((h) => h.attackRating)}
                  baseline={1}
                  width={280}
                  height={60}
                />

                <div style={{ marginTop: 10 }}>
                  {(selected.history ?? []).length === 0 && <p className="small faint">No result history recorded yet. Record a match result to start the trend.</p>}
                  {[...(selected.history ?? [])].reverse().slice(0, 6).map((h, i) => (
                    <div className="kv" key={i}>
                      <span>
                        <span className="muted">{h.venue === 'home' ? 'vs' : 'at'} {h.opponent}</span>
                        <span className="mono" style={{ marginLeft: 6 }}>{h.score}</span>
                      </span>
                      <span className="num" style={{ color: h.attackRating >= 1 ? 'var(--model)' : 'var(--danger)' }}>
                        {h.attackRating.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <Empty>Select a team to see its rating path.</Empty>
            )}
          </div>
        </div>
      )}

      <SectionTitle>Why multiplicative ratings</SectionTitle>
      <p className="small muted" style={{ maxWidth: 620 }}>
        Expected goals are attack × opponent defence × home edge × a league baseline. A rating of
        1.20 means a side scores about 20% more than an average team in the same spot, which keeps
        the numbers interpretable across leagues and sports.
      </p>
    </div>
  );
}
