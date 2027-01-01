// Offline read cache and shared connection state for the client.
// GET responses are copied into localStorage, so the last data the user read
// stays available when the network is gone. Queued writes live in pendingBets.ts.

export interface OfflineState {
  /** True when the last read came from the saved copy instead of the API. */
  offline: boolean;
  /** When the saved copy was stored, if the app is showing one. */
  cachedAt: number | null;
  /** Number of bets saved on this device and not sent yet. */
  pending: number;
  /** One-line message after a sync, for example a bet the server refused. */
  notice: string | null;
}

type Listener = (state: OfflineState) => void;

const CACHE_PREFIX = 'arbiter:cache:';
const MAX_CACHE_ENTRIES = 30;

let state: OfflineState = { offline: false, cachedAt: null, pending: 0, notice: null };
const listeners = new Set<Listener>();

export function getOfflineState(): OfflineState {
  return state;
}

export function setOfflineState(patch: Partial<OfflineState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener(state);
}

export function subscribeOffline(listener: Listener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

/** localStorage throws in private mode or when storage is blocked. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function cacheKeys(store: Storage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key && key.startsWith(CACHE_PREFIX)) keys.push(key);
  }
  return keys;
}

function savedAtOf(raw: string | null): number {
  if (!raw) return 0;
  try {
    return (JSON.parse(raw) as { savedAt?: number }).savedAt ?? 0;
  } catch {
    return 0;
  }
}

/** Keep the newest reads only, so old responses cannot fill the storage quota. */
function prune(store: Storage, keepKey: string, max: number): void {
  const entries = cacheKeys(store)
    .map((key) => ({ key, savedAt: savedAtOf(store.getItem(key)) }))
    .sort((a, b) => b.savedAt - a.savedAt);
  for (const old of entries.slice(max)) {
    if (old.key !== keepKey) store.removeItem(old.key);
  }
}

export function writeCache(path: string, body: unknown): void {
  const store = storage();
  if (!store) return;
  const key = CACHE_PREFIX + path;
  const entry = JSON.stringify({ savedAt: Date.now(), body });
  try {
    store.setItem(key, entry);
  } catch {
    // Quota exceeded: drop the other cached reads and try once more.
    for (const other of cacheKeys(store)) {
      if (other !== key) store.removeItem(other);
    }
    try {
      store.setItem(key, entry);
    } catch {
      return;
    }
  }
  prune(store, key, MAX_CACHE_ENTRIES);
}

export function readCache<T>(path: string): { savedAt: number; body: T } | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(CACHE_PREFIX + path);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; body?: T };
    if (typeof parsed.savedAt !== 'number') return null;
    return { savedAt: parsed.savedAt, body: parsed.body as T };
  } catch {
    return null;
  }
}
