import { randomUUID } from "node:crypto";
import type { MemoryAdapter, VectorStoreAdapter } from "../../../types.js";

export interface MemoryRecord {
  id?: string;
  namespace: string;
  text: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface MemorySearchOptions {
  namespace?: string;
  tags?: string[];
  limit?: number;
}

export class InMemoryMemoryStore implements MemoryAdapter<MemoryRecord, MemorySearchOptions> {
  private readonly records: MemoryRecord[] = [];
  private readonly normalized = new Map<string, string>();
  private readonly byNamespace = new Map<string, Set<string>>();
  private readonly byTag = new Map<string, Set<string>>();

  async put(record: MemoryRecord): Promise<MemoryRecord> {
    const stored = { ...record, id: record.id ?? randomUUID(), tags: record.tags ?? [] };
    this.records.push(stored);
    this.normalized.set(stored.id!, stored.text.toLowerCase());
    addIndex(this.byNamespace, stored.namespace, stored.id!);
    for (const tag of stored.tags ?? []) addIndex(this.byTag, tag, stored.id!);
    return stored;
  }

  async search(query: string, options: MemorySearchOptions = {}): Promise<MemoryRecord[]> {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const candidates = this.candidates(options);
    const scored = candidates
      .map((record) => ({
        record,
        score: terms.reduce(
          (sum, term) => sum + ((this.normalized.get(record.id!) ?? "").includes(term) ? 1 : 0),
          0
        )
      }))
      .filter((entry) => entry.score > 0 || terms.length === 0)
      .sort((a, b) => b.score - a.score);

    return scored.slice(0, options.limit ?? 10).map((entry) => entry.record);
  }

  diagnostics(): { records: number; namespaceIndexes: number; tagIndexes: number } {
    return {
      records: this.records.length,
      namespaceIndexes: this.byNamespace.size,
      tagIndexes: this.byTag.size
    };
  }

  private candidates(options: MemorySearchOptions): MemoryRecord[] {
    let ids: Set<string> | undefined;
    if (options.namespace) ids = new Set(this.byNamespace.get(options.namespace) ?? []);
    for (const tag of options.tags ?? []) {
      const tagIds = this.byTag.get(tag) ?? new Set<string>();
      ids = ids ? intersect(ids, tagIds) : new Set(tagIds);
    }
    if (!ids) return this.records;
    return this.records.filter((record) => ids.has(record.id!));
  }
}

function addIndex(index: Map<string, Set<string>>, key: string, id: string): void {
  const existing = index.get(key) ?? new Set<string>();
  existing.add(id);
  index.set(key, existing);
}

function intersect(a: Set<string>, b: Set<string>): Set<string> {
  return new Set([...a].filter((value) => b.has(value)));
}

export interface VectorRecord {
  id: string;
  vector: number[];
}

export class InMemoryVectorStore<T extends VectorRecord> implements VectorStoreAdapter<T> {
  private readonly records = new Map<string, T>();

  async upsert(record: T): Promise<void> {
    this.records.set(record.id, record);
  }

  async query(vector: number[], limit = 10): Promise<T[]> {
    return [...this.records.values()]
      .map((record) => ({ record, score: cosine(vector, record.vector) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => entry.record);
  }
}

function cosine(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let aMag = 0;
  let bMag = 0;
  for (let i = 0; i < length; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    aMag += av * av;
    bMag += bv * bv;
  }
  if (aMag === 0 || bMag === 0) return 0;
  return dot / (Math.sqrt(aMag) * Math.sqrt(bMag));
}
