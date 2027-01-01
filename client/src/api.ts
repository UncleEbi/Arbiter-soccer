import { getOfflineState, readCache, setOfflineState, writeCache } from './offline';

const DEV = import.meta.env.DEV;

// Development proxies /api-server to the local Express server. In production the
// API is a serverless catch-all at /api/*, so both modes reach the same routes.
export const API_BASE = DEV ? '/api-server' : '/api';

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** True when a response is JSON rather than a stray HTML page. */
function looksLikeJson(res: Response): boolean {
  return (res.headers.get('content-type') || '').includes('application/json');
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    // Predictions roll with the clock; a cached copy would look stale.
    cache: 'no-store',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });

  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!res.ok) {
    const msg =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  // A single-page host answers unknown paths with index.html and a 200. Parsing
  // that as JSON fails, and the raw HTML string used to land in component state
  // and crash the app on render. Surface it as an error instead.
  if (!looksLikeJson(res)) {
    throw new ApiError(
      `The API at ${API_BASE || '/'} returned ${res.headers.get('content-type') || 'a non-JSON response'} instead of data. ` +
        'The server may not be deployed alongside this site.',
      res.status,
    );
  }

  return body as T;
}

export const api = {
  get: async <T>(path: string): Promise<T> => {
    try {
      const body = await request<T>(path);
      writeCache(path, body);
      if (getOfflineState().offline) setOfflineState({ offline: false, cachedAt: null });
      return body;
    } catch (e) {
      // Network failure or server error: show the last saved copy when there is
      // one. A 4xx reply is a real answer from the API, so it is not hidden.
      const outage = !(e instanceof ApiError) || e.status >= 500;
      const hit = outage ? readCache<T>(path) : null;
      if (!hit) throw e;
      setOfflineState({ offline: true, cachedAt: hit.savedAt });
      return hit.body;
    }
  },
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
};
