// Durable state for the bankroll journal, ratings, calibration and learning.
//
// The app runs as a long-lived server locally and as many short-lived serverless
// functions on Vercel, so a local file is not a safe source of truth. State is a
// single JSON document stored in a shared hosted Postgres database when
// DATABASE_URL is set. The local file remains only as a fallback for local
// development and as the one-time import source for existing state.
//
// Every stateful request loads the latest document before it runs, so two
// serverless instances do not drift apart. Saves are awaited before the response
// is sent: a serverless function can freeze right after its response.

import fs from 'fs';
import path from 'path';
import { neon } from '@neondatabase/serverless';

export interface PersistableStore<T> {
  /** Plain-JSON snapshot of the store. */
  snapshot(): T;
  /** Replace the store's contents from a snapshot. */
  restore(data: T): void;
}

const STATE_VERSION = 1;
const STATE_ROW_ID = 'arbiter';

export interface StateFile {
  version: number;
  savedAt: string;
  journal?: unknown;
  ratings?: unknown;
  calibration?: unknown;
  learning?: unknown;
}

export type StatePayload = Omit<StateFile, 'version' | 'savedAt'>;

export interface StateBackend {
  /** Short name shown in logs and /health. */
  readonly name: string;
  /** True when the store is shared by all app instances. */
  readonly shared: boolean;
  load(): Promise<StateFile | null>;
  save(state: StateFile): Promise<void>;
}

/** Parse and validate a state document. Returns null when it is unusable. */
function parseState(raw: unknown, source: string): StateFile | null {
  try {
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as StateFile;
    if (!parsed || typeof parsed !== 'object') {
      console.warn(`[persist] ignoring ${source}: not a state object`);
      return null;
    }
    if (parsed.version !== STATE_VERSION) {
      console.warn(`[persist] state version ${parsed.version} in ${source} does not match ${STATE_VERSION}; ignoring`);
      return null;
    }
    return parsed;
  } catch (err) {
    console.warn(`[persist] could not parse state from ${source}:`, err instanceof Error ? err.message : err);
    return null;
  }
}

/** Local-file store. Used for development when no hosted database is set. */
export class FileStateBackend implements StateBackend {
  public readonly name = 'file';
  public readonly shared = false;

  constructor(private readonly file: string) {}

  public async load(): Promise<StateFile | null> {
    try {
      if (!fs.existsSync(this.file)) return null;
      return parseState(fs.readFileSync(this.file, 'utf8'), this.file);
    } catch (err) {
      // A corrupt or unreadable file must not stop the server from booting.
      console.warn(`[persist] could not read ${this.file}:`, err instanceof Error ? err.message : err);
      return null;
    }
  }

  public async save(state: StateFile): Promise<void> {
    try {
      const dir = path.dirname(this.file);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmp, this.file); // atomic on the same filesystem
    } catch (err) {
      console.warn(`[persist] could not write ${this.file}:`, err instanceof Error ? err.message : err);
    }
  }
}

/**
 * Shared Postgres store (Neon serverless driver over HTTPS).
 * The whole state document lives in one row so a save is atomic.
 */
export class PostgresStateBackend implements StateBackend {
  public readonly name = 'postgres';
  public readonly shared = true;
  private readonly sql: ReturnType<typeof neon>;
  private schemaReady: Promise<void> | null = null;

  constructor(connectionString: string) {
    this.sql = neon(connectionString);
  }

  private ensureSchema(): Promise<void> {
    if (!this.schemaReady) {
      this.schemaReady = (async () => {
        await this.sql`
          CREATE TABLE IF NOT EXISTS arbiter_state (
            id text PRIMARY KEY,
            state jsonb NOT NULL,
            revision bigint NOT NULL DEFAULT 1,
            updated_at timestamptz NOT NULL DEFAULT now()
          )
        `;
      })().catch((err) => {
        // Retry the schema check on the next call instead of caching a failure.
        this.schemaReady = null;
        throw err;
      });
    }
    return this.schemaReady;
  }

  public async load(): Promise<StateFile | null> {
    await this.ensureSchema();
    const rows = (await this.sql`
      SELECT state FROM arbiter_state WHERE id = ${STATE_ROW_ID}
    `) as Array<{ state: unknown }>;
    if (!rows || rows.length === 0) return null;
    return parseState(rows[0].state, 'postgres');
  }

  public async save(state: StateFile): Promise<void> {
    await this.ensureSchema();
    const payload = JSON.stringify(state);
    await this.sql`
      INSERT INTO arbiter_state (id, state, revision, updated_at)
      VALUES (${STATE_ROW_ID}, ${payload}::jsonb, 1, now())
      ON CONFLICT (id) DO UPDATE
        SET state = EXCLUDED.state,
            revision = arbiter_state.revision + 1,
            updated_at = now()
    `;
  }
}

export class Persistence {
  public readonly enabled: boolean;

  constructor(
    private readonly backend: StateBackend,
    enabled: boolean = true,
    /** Local state file to copy into a shared store the first time it is empty. */
    private readonly legacyImportFile?: string,
  ) {
    this.enabled = enabled;
  }

  public static defaultPath(): string {
    return process.env.ARBITER_STATE_FILE || path.resolve(process.cwd(), 'data', 'state.json');
  }

  /**
   * Load the latest saved state. When a shared store is empty and a local legacy
   * file exists, that file is imported once so existing bets and ratings are kept.
   */
  public async load(): Promise<StateFile | null> {
    if (!this.enabled) return null;

    const stored = await this.backend.load();
    if (stored) return stored;

    if (this.backend.shared && this.legacyImportFile && process.env.ARBITER_IMPORT_LOCAL !== 'off') {
      const legacy = await new FileStateBackend(this.legacyImportFile).load();
      if (legacy) {
        console.log(`[persist] importing ${this.legacyImportFile} into ${this.backend.name}`);
        await this.backend.save(legacy);
        return legacy;
      }
    }
    return null;
  }

  /** Save the state document now. Callers await this before sending a response. */
  public async save(state: StatePayload): Promise<void> {
    if (!this.enabled) return;
    const payload: StateFile = {
      version: STATE_VERSION,
      savedAt: new Date().toISOString(),
      ...state,
    };
    await this.backend.save(payload);
  }

  /** Safe summary for /health. */
  public describe(): { enabled: boolean; backend: string; shared: boolean } {
    return { enabled: this.enabled, backend: this.backend.name, shared: this.backend.shared };
  }
}

/** Use Postgres when a connection string is present; otherwise fall back to a local file. */
export function createPersistence(enabled: boolean, legacyFilePath = Persistence.defaultPath()): Persistence {
  const connectionString =
    process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL;

  if (connectionString) {
    return new Persistence(new PostgresStateBackend(connectionString), enabled, legacyFilePath);
  }

  if (enabled) {
    console.warn(
      `[persist] DATABASE_URL is not set; state will use the local file ${legacyFilePath}. ` +
        'Set DATABASE_URL to share state across deploys and serverless instances.',
    );
  }
  return new Persistence(new FileStateBackend(legacyFilePath), enabled);
}

export function isPersistenceDisabled(): boolean {
  return process.env.ARBITER_PERSIST === 'off';
}
