import { randomUUID } from "node:crypto";

export interface WorkItem {
  id: string;
  type: string;
  payload: unknown;
  status: "queued" | "running" | "completed" | "failed" | "dead-letter";
  attempts: number;
  output?: unknown;
  error?: string | undefined;
  lease?: WorkerLease | undefined;
}

export interface WorkerLease {
  workerId: string;
  expiresAt: number;
}

export interface EnqueueWork {
  type: string;
  payload: unknown;
}

export type WorkHandlers = Record<string, (payload: unknown, item: WorkItem) => Promise<unknown> | unknown>;

export interface WorkQueueOptions {
  visibilityTimeoutMs?: number;
  maxAttempts?: number;
}

export class WorkQueue {
  private readonly items: WorkItem[] = [];
  private readonly itemsById = new Map<string, WorkItem>();
  private readonly queuedIds: string[] = [];
  private readonly completedIds = new Set<string>();
  private readonly deadLetterIds = new Set<string>();

  constructor(private readonly options: WorkQueueOptions = {}) {}

  async enqueue(input: EnqueueWork): Promise<WorkItem> {
    const item: WorkItem = {
      id: randomUUID(),
      type: input.type,
      payload: input.payload,
      status: "queued",
      attempts: 0
    };
    this.items.push(item);
    this.itemsById.set(item.id, item);
    this.queuedIds.push(item.id);
    return item;
  }

  queued(): WorkItem[] {
    this.reclaimExpired();
    return this.queuedIds.map((id) => this.itemsById.get(id)).filter((item): item is WorkItem => item?.status === "queued");
  }

  async claim(workerId: string): Promise<WorkItem | undefined> {
    this.reclaimExpired();
    const id = this.queuedIds.shift();
    const item = id ? this.itemsById.get(id) : undefined;
    if (!item) return undefined;
    item.status = "running";
    item.lease = {
      workerId,
      expiresAt: Date.now() + (this.options.visibilityTimeoutMs ?? 30000)
    };
    return item;
  }

  async fail(id: string, error: Error): Promise<WorkItem> {
    const item = this.require(id);
    item.attempts += 1;
    item.error = error.message;
    item.lease = undefined;
    if (item.attempts >= (this.options.maxAttempts ?? 3)) {
      item.status = "dead-letter";
      this.deadLetterIds.add(item.id);
    } else {
      item.status = "queued";
      this.queuedIds.push(item.id);
    }
    return item;
  }

  deadLetter(): WorkItem[] {
    return [...this.deadLetterIds].map((id) => this.itemsById.get(id)).filter((item): item is WorkItem => item !== undefined);
  }

  async complete(id: string, output: unknown): Promise<WorkItem> {
    const item = this.require(id);
    item.status = "completed";
    item.output = output;
    item.lease = undefined;
    this.completedIds.add(id);
    return item;
  }

  async work(workerId: string, handlers: WorkHandlers): Promise<WorkItem | undefined> {
    const item = await this.claim(workerId);
    if (!item) return undefined;
    const handler = handlers[item.type];
    if (!handler) throw new Error(`No handler registered for work type: ${item.type}`);

    try {
      item.attempts += 1;
      await this.complete(item.id, await handler(item.payload, item));
    } catch (error) {
      await this.fail(item.id, error instanceof Error ? error : new Error(String(error)));
      item.output = { workerId };
    }
    return item;
  }

  private reclaimExpired(): void {
    const now = Date.now();
    for (const item of this.items) {
      if (item.status === "running" && item.lease && item.lease.expiresAt <= now) {
        item.status = "queued";
        item.lease = undefined;
        this.queuedIds.push(item.id);
      }
    }
  }

  private require(id: string): WorkItem {
    const item = this.itemsById.get(id);
    if (!item) throw new Error(`Work item not found: ${id}`);
    return item;
  }

  diagnostics(): { total: number; queued: number; completed: number; deadLetter: number } {
    this.reclaimExpired();
    return {
      total: this.items.length,
      queued: this.queuedIds.length,
      completed: this.completedIds.size,
      deadLetter: this.deadLetterIds.size
    };
  }
}
