// Registers the service worker and watches for a new build. When a new worker
// installs, the UI shows a reload button so the user can move to the new
// version without closing the app.

type Listener = (ready: boolean) => void;

let registration: ServiceWorkerRegistration | null = null;
let updateReady = false;
const listeners = new Set<Listener>();

function setUpdateReady(next: boolean): void {
  if (updateReady === next) return;
  updateReady = next;
  for (const listener of listeners) listener(updateReady);
}

async function register(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
    registration = reg;

    // A worker may already be waiting from an earlier visit.
    if (reg.waiting && navigator.serviceWorker.controller) setUpdateReady(true);

    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        // An installed worker plus an existing controller means a new version
        // is ready while the page still runs the old one.
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          setUpdateReady(true);
        }
      });
    });

    const check = () => {
      reg.update().catch(() => {
        // Offline or the server is down: keep using the current version.
      });
    };

    check();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    window.addEventListener('online', check);
    window.setInterval(check, 15 * 60 * 1000);
  } catch (err) {
    console.warn('Service worker registration failed:', err);
  }
}

export function startServiceWorkerUpdates(): void {
  if (!('serviceWorker' in navigator)) return;
  if (document.readyState === 'complete') {
    void register();
  } else {
    window.addEventListener('load', () => void register(), { once: true });
  }
}

export function subscribeToUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(updateReady);
  return () => {
    listeners.delete(listener);
  };
}

/** Activate the waiting worker and reload onto the new build. */
export function applyUpdate(): void {
  const reg = registration;
  if (!reg) {
    window.location.reload();
    return;
  }

  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });

  if (reg.waiting) {
    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    // If the new worker is already in control, controllerchange may not fire
    // again. Reload anyway so the button never does nothing.
    window.setTimeout(reload, 1500);
  } else {
    reload();
  }
}
