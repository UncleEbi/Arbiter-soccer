import { useEffect, useState } from 'react';
import type { Digest, Sport } from '../types';
import { api } from '../api';
import { Chip, Empty, Loading, SectionTitle } from '../ui';

const SPORT_NAME: Record<Sport, string> = { soccer: 'Football', basketball: 'Basketball', hockey: 'Ice hockey', tennis: 'Tennis' };

export default function Brief() {
  const [digest, setDigest] = useState<Digest | null>(null);
  const [webhook, setWebhook] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.get<Digest>('/digest/daily')
      .then(setDigest)
      .catch(() => setDigest(null))
      .finally(() => setLoading(false));
  }, []);

  const send = async () => {
    if (!webhook.trim()) return;
    setSending(true);
    setStatus(null);
    try {
      const r = await api.post<{ success: boolean; status?: number; error?: string }>('/export/webhook', { webhookUrl: webhook.trim() });
      setStatus(r.success ? `Delivered (HTTP ${r.status ?? 200}).` : `Not delivered: ${r.error ?? 'unknown error'}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Delivery failed.');
    } finally {
      setSending(false);
    }
  };

  const copy = async () => {
    if (!digest) return;
    try {
      await navigator.clipboard.writeText(digest.markdownBrief);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatus('Clipboard unavailable in this browser.');
    }
  };

  if (loading) return <Loading label="Assembling the brief" />;
  if (!digest) return <Empty>The brief could not be generated. Check that the API is running.</Empty>;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Daily brief · {digest.targetDate}</div>
          <h1 className="page-title">The morning read</h1>
        </div>
        <div className="inline-form">
          <button className="btn btn-sm" onClick={copy}>{copied ? 'Copied' : 'Copy markdown'}</button>
          <a className="btn btn-sm" href={`${import.meta.env.DEV ? '/api-server' : ''}/export/csv`}>CSV</a>
          <a className="btn btn-sm" href={`${import.meta.env.DEV ? '/api-server' : ''}/export/json`}>JSON</a>
        </div>
      </div>

      <p className="small muted" style={{ marginBottom: 14 }}>
        {digest.totalMatchesAnalyzed} fixtures across {digest.sportsIncluded.map((s) => SPORT_NAME[s]).join(', ')}.
      </p>

      <div className="two-col">
        <div>
          <SectionTitle>Highest-confidence markets</SectionTitle>
          {digest.topBankerPicks.length === 0 && <Empty>No fixture cleared the confidence threshold.</Empty>}
          {digest.topBankerPicks.map((b, i) => (
            <div className="card" key={i} style={{ padding: 12 }}>
              <div className="edge-top">
                <span style={{ fontWeight: 600 }}>{b.match}</span>
                <Chip tone="high">{b.probability.toFixed(1)}%</Chip>
              </div>
              <div className="small" style={{ marginTop: 2 }}>{b.prediction}</div>
              <div className="tiny faint" style={{ marginTop: 2 }}>{b.league} · {b.market}</div>
            </div>
          ))}
        </div>

        <div>
          <SectionTitle>Value anomalies</SectionTitle>
          {digest.topValueAnomalies.length === 0 && <Empty>No price is longer than the model today.</Empty>}
          {digest.topValueAnomalies.map((v, i) => (
            <div className="card" key={i} style={{ padding: 12 }}>
              <div className="edge-top">
                <span style={{ fontWeight: 600 }}>{v.match}</span>
                <span className="mono" style={{ color: 'var(--model)', fontWeight: 600 }}>+{v.edgePercent.toFixed(1)}%</span>
              </div>
              <div className="small" style={{ marginTop: 2 }}>{v.prediction} @ {v.marketOdds.toFixed(2)}</div>
              <div className="tiny faint" style={{ marginTop: 2 }}>model {v.modelProb.toFixed(1)}% · implied {(100 / v.marketOdds).toFixed(1)}%</div>
            </div>
          ))}
        </div>
      </div>

      {digest.tacticalKeyAlerts.length > 0 && (
        <>
          <SectionTitle>Lineup alerts</SectionTitle>
          {digest.tacticalKeyAlerts.map((a, i) => (
            <div className="notice" key={i} style={{ marginBottom: 6 }}>
              <strong>{a.match}:</strong> {a.alert}
            </div>
          ))}
        </>
      )}

      <SectionTitle>Send to a webhook</SectionTitle>
      <div className="card">
        <div className="inline-form">
          <input
            className="field"
            placeholder="Discord or Slack webhook URL"
            value={webhook}
            onChange={(e) => setWebhook(e.target.value)}
            style={{ flex: 1, minWidth: 240 }}
          />
          <button className="btn btn-primary btn-sm" onClick={send} disabled={sending || !webhook.trim()}>
            {sending ? 'Sending…' : 'Send brief'}
          </button>
        </div>
        {status && <p className="small" style={{ marginTop: 8 }}>{status}</p>}
        <p className="tiny faint" style={{ marginTop: 8 }}>
          Payload is Discord's embed format. Slack accepts it only through a compatible incoming
          webhook. The webhook URL is sent to the local API, never stored in the page.
        </p>
      </div>

      <SectionTitle>Markdown preview</SectionTitle>
      <pre className="card mono" style={{ fontSize: 11.5, whiteSpace: 'pre-wrap', lineHeight: 1.55, margin: 0, overflowX: 'auto' }}>
        {digest.markdownBrief}
      </pre>
    </div>
  );
}
