import React from 'react';

export function Chip({ tone, children }: { tone: 'high' | 'med' | 'low' | 'live' | 'tag'; children: React.ReactNode }) {
  return <span className={`chip chip-${tone}`}>{children}</span>;
}

export function confidenceTone(c: string): 'high' | 'med' | 'low' {
  if (c === 'Very High' || c === 'High') return 'high';
  if (c === 'Moderate' || c === 'Medium') return 'med';
  return 'low';
}

/** Model probability as a filled bar, with the market's implied probability
 *  marked as a tick. A tick to the left of the fill is positive edge. */
export function ProbBar({
  model,
  market,
  label,
  showCaption = true,
}: {
  model: number;
  market?: number;
  label?: string;
  showCaption?: boolean;
}) {
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  return (
    <div>
      {showCaption && (
        <div className="bar-caption">
          <span>{label}</span>
          <span className="mono">
            {model.toFixed(1)}%
            {market !== undefined && (
              <span style={{ color: 'var(--market)' }}> / {market.toFixed(1)}%</span>
            )}
          </span>
        </div>
      )}
      <div
        className="bar-track"
        role="img"
        aria-label={`Model ${model.toFixed(1)} percent${market !== undefined ? `, market ${market.toFixed(1)} percent` : ''}`}
      >
        <div className="bar-model" style={{ width: `${clamp(model)}%` }} />
        {market !== undefined && <div className="bar-market" style={{ left: `${clamp(market)}%` }} />}
      </div>
    </div>
  );
}

export function FormStrip({ form }: { form?: Array<'W' | 'D' | 'L'> }) {
  if (!form || form.length === 0) return <span className="faint small">—</span>;
  return (
    <span className="form-strip" title={`Last ${form.length}: ${form.join(' ')}`}>
      {form.map((r, i) => (
        <span key={i} className={`form-pip form-${r}`}>{r}</span>
      ))}
    </span>
  );
}

export function Sparkline({
  values,
  width = 260,
  height = 46,
  color = 'var(--model)',
  baseline,
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  baseline?: number;
}) {
  if (values.length < 2) {
    return <div className="faint small">Not enough points to plot yet.</div>;
  }
  const min = Math.min(...values, baseline ?? Infinity);
  const max = Math.max(...values, baseline ?? -Infinity);
  const span = max - min || 1;
  const pad = 3;
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => height - pad - ((v - min) / span) * (height - pad * 2);
  const path = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${path} L${x(values.length - 1).toFixed(1)},${height - pad} L${x(0).toFixed(1)},${height - pad} Z`;

  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={area} fill={color} opacity={0.1} />
      {baseline !== undefined && (
        <line
          x1={pad} x2={width - pad} y1={y(baseline)} y2={y(baseline)}
          stroke="var(--rule-strong)" strokeDasharray="3 3" strokeWidth={1}
        />
      )}
      <path d={path} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div className="stat">
      <div className="k">{label}</div>
      <div className={`v ${tone ?? ''}`}>{value}</div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <div className="empty">{label}…</div>;
}

export function Notice({ children, kind }: { children: React.ReactNode; kind?: 'err' }) {
  return <div className={`notice ${kind === 'err' ? 'err' : ''}`}>{children}</div>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="section-title">
      <span style={{ flex: 1 }}>{children}</span>
      {right}
    </div>
  );
}

export const money = (n: number) =>
  `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const pct = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

export function fmtKickoff(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

export function relativeKickoff(iso: string): string {
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return '';
  const diff = d - Date.now();
  const abs = Math.abs(diff);
  const h = Math.round(abs / 3600000);
  if (abs < 3600000) return diff >= 0 ? 'in under an hour' : 'under an hour ago';
  if (h < 48) return diff >= 0 ? `in ${h}h` : `${h}h ago`;
  return diff >= 0 ? `in ${Math.round(h / 24)}d` : `${Math.round(h / 24)}d ago`;
}
