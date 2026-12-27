// Durable state for the bankroll journal, ratings and calibration records.
//
// Everything lived in memory, so a restart erased the track record — which made
// the journal, calibration and ratings views meaningless beyond one session.
// State is written as a single JSON document, atomically (write temp, then
// rename) so a crash mid-write cannot leave a truncated file.

import fs from 'fs';
import path from 'path';

export interface PersistableStore<T> {
  /** Plain-JSON snapshot of the store. */
  snapshot(): T;
  /** Replace the store's contents from a snapshot. */
  restore(data: T): void;
}

const STATE_VERSION = 1;

interface StateFile {
  version: number;
  savedAt: string;
  journal?: unknown;
  ratings?: unknown;
  calibration?: unknown;
  learning?: unknown;
}

export class Persistence {
  private readonly file: string;
  private readonly enabled: boolean;
  private pending: ReturnType<typeof setTimeout> | null = null;

  constructor(filePath: string, enabled: boolean = true) {
    this.file = filePath;
    this.enabled = enabled;
  }

  public static defaultPath(): string {
    return process.env.ARBITER_STATE_FILE || path.resolve(process.cwd(), 'data', 'state.json');
  }

  /** Load a previously saved state file, or null when none exists / it is corrupt. */
  public load(): StateFile | null {
    if (!this.enabled) return null;
    try {
      if (!fs.existsSync(this.file)) return null;
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw) as StateFile;
      if (parsed.version !== STATE_VERSION) {
        console.warn(`[persist] state version ${parsed.version} does not match ${STATE_VERSION}; ignoring`);
        return null;
      }
      return parsed;
    } catch (err) {
      // A corrupt file must not stop the server from booting.
      console.warn(`[persist] could not read ${this.file}:`, err instanceof Error ? err.message : err);
      return null;
    }
  }

  /**
   * Queue a save. Writes are coalesced so a burst of bet settlements causes one
   * disk write rather than one per bet.
   */
  public save(state: Omit<StateFile, 'version' | 'savedAt'>): void {
    if (!this.enabled) return;
    if (this.pending) clearTimeout(this.pending);
    this.pending = setTimeout(() => {
      this.pending = null;
      this.writeNow(state);
    }, 250);
  }

  /** Flush synchronously, for shutdown and tests. */
  public flush(state?: Omit<StateFile, 'version' | 'savedAt'>): void {
    if (!this.enabled) return;
    if (this.pending) {
      clearTimeout(this.pending);
      this.pending = null;
    }
    if (state) this.writeNow(state);
  }

  private writeNow(state: Omit<StateFile, 'version' | 'savedAt'>): void {
    try {
      const dir = path.dirname(this.file);
      fs.mkdirSync(dir, { recursive: true });
      const payload: StateFile = { version: STATE_VERSION, savedAt: new Date().toISOString(), ...state };
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, this.file); // atomic on the same filesystem
    } catch (err) {
      console.warn(`[persist] could not write ${this.file}:`, err instanceof Error ? err.message : err);
    }
  }
}

export function isPersistenceDisabled(): boolean {
  return process.env.ARBITER_PERSIST === 'off';
}
