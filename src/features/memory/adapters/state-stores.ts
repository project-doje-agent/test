import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { RunState, StateStoreAdapter } from "../../../types.js";

export interface JsonFileStateStoreOptions {
  autoFlush?: boolean;
}

export class JsonFileStateStore implements StateStoreAdapter {
  private states: Record<string, RunState> | undefined;
  private dirty = false;

  constructor(
    private readonly filePath: string,
    private readonly options: JsonFileStateStoreOptions = {}
  ) {}

  async set(state: RunState): Promise<void> {
    const states = await this.readAll();
    states[state.runId] = state;
    this.dirty = true;
    if (this.options.autoFlush ?? true) await this.flush();
  }

  async get(runId: string): Promise<RunState | undefined> {
    return (await this.readAll())[runId];
  }

  async flush(): Promise<void> {
    if (!this.dirty || !this.states) return;
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(this.states, null, 2));
    this.dirty = false;
  }

  diagnostics(): { dirty: boolean; cached: boolean; records: number } {
    return {
      dirty: this.dirty,
      cached: this.states !== undefined,
      records: this.states ? Object.keys(this.states).length : 0
    };
  }

  private async readAll(): Promise<Record<string, RunState>> {
    if (this.states) return this.states;
    try {
      this.states = JSON.parse(await readFile(this.filePath, "utf8")) as Record<string, RunState>;
      return this.states;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "ENOENT") {
        this.states = {};
        return this.states;
      }
      throw error;
    }
  }
}

export class SqliteStateStore extends JsonFileStateStore {
  private db: any;
  private opened = 0;
  private isClosed = false;

  constructor(private readonly sqlitePath: string) {
    super(sqlitePath);
  }

  override async set(state: RunState): Promise<void> {
    await mkdir(dirname(this.sqlitePath), { recursive: true });
    const db = this.open();
    this.ensureSchema();
    db.prepare(`
      insert into run_states (
        run_id, agent_name, status, thread_id, input, output, error, updated_at, json
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
      on conflict(run_id) do update set
        agent_name = excluded.agent_name,
        status = excluded.status,
        thread_id = excluded.thread_id,
        input = excluded.input,
        output = excluded.output,
        error = excluded.error,
        updated_at = excluded.updated_at,
        json = excluded.json
    `).run(
      state.runId,
      state.agentName,
      state.status,
      state.threadId ?? null,
      state.input,
      state.output ?? null,
      state.error ?? null,
      state.updatedAt,
      JSON.stringify(state)
    );
  }

  override async get(runId: string): Promise<RunState | undefined> {
    const db = this.open();
    this.ensureSchema();
    const row = db.prepare("select json from run_states where run_id = ?").get(runId) as
      | { json: string }
      | undefined;
    return row ? (JSON.parse(row.json) as RunState) : undefined;
  }

  async backend(): Promise<"sqlite" | "json"> {
    return "sqlite";
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = undefined;
      this.isClosed = true;
    }
  }

  override diagnostics(): { openCount: number; closed: boolean; dirty: boolean; cached: boolean; records: number } {
    return {
      ...super.diagnostics(),
      openCount: this.opened,
      closed: this.isClosed
    };
  }

  private ensureSchema(): void {
    this.open().exec(`
        create table if not exists run_states (
          run_id text primary key,
          agent_name text not null,
          status text not null,
          thread_id text,
          input text not null,
          output text,
          error text,
          updated_at text not null,
          json text not null
        )
      `);
  }

  private open(): any {
    if (this.db) return this.db;
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
      DatabaseSync: new (path: string) => any;
    };
    this.db = new DatabaseSync(this.sqlitePath);
    this.opened += 1;
    this.isClosed = false;
    return this.db;
  }
}
