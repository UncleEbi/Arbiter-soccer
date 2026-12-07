import { useEffect, useState } from 'react';
import type { FeedStatus } from '../types';
import { api } from '../api';
import { Chip, Empty, Loading, SectionTitle, Stat } from '../ui';

export default function Feeds({ onSynced }: { onSynced: () => void }) {
  const [status, setStatus] = useState<FeedStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [fdKey, setFdKey] = useState('');
  const [afKey, setAfKey] = useState('');

  const load = () => {
    api.get<FeedStatus>('/api/feed/status').then(setStatus).catch(() => setStatus(null)).finally(() => setLoading(false));
  };

  useEffect(load, []);

  const sync = async (provider: string) => {
    setBusy(provider);
    setMsg(null);
    try {
      const r = await api.post<{ result: { message: string; source: string } }>('/api/feed/sync', { provider });
      setMsg(r.result?.message ?? 'Sync complete.');
      load();
      onSynced();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Sync failed.');
    } finally {
      setBusy(null);
    }
  };

  const saveKeys = async () => {
    setBusy('keys');
    setMsg(null);
    try {
      await api.post('/api/feed/config', {
        footballDataApiKey: fdKey || undefined,
        apiFootballApiKey: afKey || undefined,
      });
      setMsg('Provider keys updated for this session.');
      setFdKey('');
      setAfKey('');
      load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not update provider keys.');
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <Loading label="Checking feeds" />;
  if (!status) return <Empty>Feed status unavailable. Is the API running?</Empty>;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-kicker">Ingestion</div>
          <h1 className="page-title">Where fixtures come from</h1>
        </div>
      </div>

      <p className="small muted" style={{ maxWidth: 640, marginBottom: 14 }}>
        Without a provider key the app runs on the simulated pipeline, which advances in-play clocks
        and adds stand-in fixtures. That is demo data, not live scores. Real feeds need a key from
        the provider.
      </p>

      <div className="stat-grid" style={{ marginBottom: 16 }}>
        <Stat label="Active source" value={status.activeProvider} />
        <Stat label="Managed fixtures" value={status.totalManagedFixtures} />
        <Stat label="Auto-sync" value={status.autoSyncEnabled ? `every ${status.autoSyncIntervalSec}s` : 'off'} />
      </div>

      {msg && <div className="notice" style={{ marginBottom: 12 }}>{msg}</div>}

      <SectionTitle>Providers</SectionTitle>
      {status.availableProviders.map((p) => (
        <div className="card" key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600 }}>{p.name}</div>
            <div className="tiny faint">
              {p.requiresKey ? (p.hasKeyConfigured ? 'Key configured' : 'No key — will fall back to simulation') : 'No key required'}
            </div>
          </div>
          <Chip tone={p.hasKeyConfigured ? 'high' : 'low'}>{p.hasKeyConfigured ? 'ready' : 'unconfigured'}</Chip>
          <button className="btn btn-sm" disabled={busy !== null} onClick={() => sync(p.id)}>
            {busy === p.id ? 'Syncing…' : 'Sync'}
          </button>
        </div>
      ))}

      {status.lastSyncResult && (
        <>
          <SectionTitle>Last sync</SectionTitle>
          <div className="card" style={{ fontSize: 12.5 }}>
            <div className="kv"><span className="muted">Source</span><span>{status.lastSyncResult.source}</span></div>
            <div className="kv"><span className="muted">Added / updated</span><span className="num">{status.lastSyncResult.fixturesAdded} / {status.lastSyncResult.fixturesUpdated}</span></div>
            <div className="kv"><span className="muted">Message</span><span style={{ textAlign: 'right' }}>{status.lastSyncResult.message}</span></div>
            {status.lastSyncTimestamp && (
              <div className="kv"><span className="muted">When</span><span>{new Date(status.lastSyncTimestamp).toLocaleString()}</span></div>
            )}
          </div>
        </>
      )}

      <SectionTitle>Provider keys</SectionTitle>
      <div className="card">
        <div className="stack">
          <label className="small muted" htmlFor="fd">Football-Data.org token</label>
          <input id="fd" className="field" value={fdKey} onChange={(e) => setFdKey(e.target.value)} placeholder="paste token" type="password" />
          <label className="small muted" htmlFor="af">API-Football / RapidAPI key</label>
          <input id="af" className="field" value={afKey} onChange={(e) => setAfKey(e.target.value)} placeholder="paste key" type="password" />
          <div>
            <button className="btn btn-primary btn-sm" onClick={saveKeys} disabled={busy !== null || (!fdKey && !afKey)}>
              Save keys for this session
            </button>
          </div>
        </div>
        <p className="tiny faint" style={{ marginTop: 10 }}>
          Keys are held by the running API process and disappear when it restarts. Set them through
          environment variables for anything persistent.
        </p>
      </div>
    </div>
  );
}
