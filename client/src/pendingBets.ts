// Bets recorded while the API is unreachable wait here (localStorage) and are
// sent in order when the connection returns.

import { api, ApiError } from './api';
import { getOfflineState, setOfflineState } from './offline';

export interface BetPayload {
  fixtureId: number;
  match: string;
  market: string;
  outcome: string;
  modelProb: number;
  odds: number;
  stake: number;
}

export interface QueuedBet {
  localId: string;
  queuedAt: number;
  payload: BetPayload;
}

export interface FlushResult {
  sent: number;
  rejected: number;
}

const QUEUE_KEY = 'arbiter:pending-bets';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readQueue(): QueuedBet[] {
  const store = storage();
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(QUEUE_KEY) || '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueuedBet =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as QueuedBet).localId === 'string' &&
        typeof (item as QueuedBet).queuedAt === 'number' &&
        !!(item as QueuedBet).payload,
    );
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedBet[]): void {
  const store = storage();
  if (store) {
    try {
      if (queue.length === 0) store.removeItem(QUEUE_KEY);
      else store.setItem(QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // Storage is full or blocked. The in-memory count still updates.
    }
  }
  setOfflineState({ pending: queue.length });
}

function newLocalId(): string {
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Record a bet. If the API cannot be reached, keep it on this device until a sync sends it. */
export async function placeBet(payload: BetPayload): Promise<{ queued: boolean }> {
  try {
    await api.post('/bets', payload);
    return { queued: false };
  } catch (e) {
    // A 4xx reply means the server saw the bet and refused it (bad input).
    // Only a network failure or a server error sends the bet to the queue.
    if (e instanceof ApiError && e.status < 500) throw e;
    writeQueue([...readQueue(), { localId: newLocalId(), queuedAt: Date.now(), payload }]);
    return { queued: true };
  }
}

let flushing: Promise<FlushResult> | null = null;

/** Send queued bets in order. Stop at the first outage so the order is kept. */
export function flushPendingBets(): Promise<FlushResult> {
  if (!flushing) {
    flushing = runFlush().finally(() => {
      flushing = null;
    });
  }
  return flushing;
}

async function runFlush(): Promise<FlushResult> {
  let sent = 0;
  let rejected = 0;
  let queue = readQueue();
  setOfflineState({ pending: queue.length });
  while (queue.length > 0) {
    const item = queue[0];
    try {
      await api.post('/bets', item.payload);
      sent += 1;
    } catch (e) {
      if (!(e instanceof ApiError && e.status < 500)) break; // still offline: keep the queue
      rejected += 1; // the server refused this bet, so drop it to unblock the rest
    }
    queue = queue.slice(1);
    writeQueue(queue);
  }
  if (rejected > 0) {
    setOfflineState({
      notice: `${rejected} saved bet${rejected === 1 ? ' was' : 's were'} rejected by the server.`,
    });
  }
  return { sent, rejected };
}
