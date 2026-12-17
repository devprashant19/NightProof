import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SqliteMemoryStore } from '@future-agi/omega-core';
import { createMemoryWriteGate } from '@future-agi/omega-memory/guards';
import {
  DreamingEngine,
  FileDreamReceiptStore,
  type DreamReceipt,
} from '@future-agi/omega-memory/dreaming';
import {
  InMemoryMemoryStore,
  MemoryWriteBlockedError,
  type MemoryRecord,
  type MemorySearchResult,
  type MemoryStore,
} from '@future-agi/omega-memory';
import { atomicWriteJsonSync } from './atomic.js';

export interface BlockedMemoryAttempt {
  timestamp: string;
  repo: string;
  blockedBy: string[];
  reason: string;
}

export interface LessonWriteInput {
  repo: string;
  cveId?: string;
  content: string;
  importance?: number;
  tags?: string[];
  ttlDays?: number;
}

function hasSqliteFts5(): boolean {
  const probe = new DatabaseSync(':memory:');
  try {
    const row = probe.prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') AS ok").get() as
      | { ok: number }
      | undefined;
    return row?.ok === 1;
  } finally {
    probe.close();
  }
}

/**
 * Governed Bi-Temporal Observational Memory backed by @future-agi/omega-core's
 * SqliteMemoryStore (when host SQLite supports FTS5) or @future-agi/omega-memory's
 * InMemoryMemoryStore with atomic JSON snapshot persistence + BM25 lexical recall,
 * secret-blocking write gate, and DreamingEngine.
 */
export class NightProofMemory {
  private readonly store: MemoryStore & { close?: () => void };
  private readonly dreamEngine: DreamingEngine;
  private readonly receiptStore: FileDreamReceiptStore;
  private readonly snapshotPath: string | null;
  readonly backendKind: 'sqlite' | 'snapshot-memory';
  readonly blockedLog: BlockedMemoryAttempt[] = [];

  private constructor(
    store: MemoryStore & { close?: () => void },
    receiptPath: string,
    backendKind: 'sqlite' | 'snapshot-memory',
    snapshotPath: string | null,
  ) {
    this.store = store;
    this.backendKind = backendKind;
    this.snapshotPath = snapshotPath;
    this.receiptStore = new FileDreamReceiptStore(receiptPath);
    this.dreamEngine = new DreamingEngine({
      store,
      receiptStore: this.receiptStore,
    });
  }

  static async open(memoryDbPath: string, dreamReceiptsPath: string): Promise<NightProofMemory> {
    mkdirSync(dirname(memoryDbPath), { recursive: true });
    mkdirSync(dirname(dreamReceiptsPath), { recursive: true });
    const writeGate = createMemoryWriteGate({
      blockOn: { secrets: true, detectorErrors: true },
      redactSecrets: true,
      redactPii: true,
    });

    if (hasSqliteFts5()) {
      const store = await SqliteMemoryStore.open(memoryDbPath, {
        lexical: true,
        writeGate,
      });
      return new NightProofMemory(store, dreamReceiptsPath, 'sqlite', null);
    }

    const snapshotPath = `${memoryDbPath}.records.json`;
    const memStore = new InMemoryMemoryStore({
      lexical: true,
      graph: true,
      writeGate,
    });

    if (existsSync(snapshotPath)) {
      const saved = JSON.parse(readFileSync(snapshotPath, 'utf8')) as Array<{
        content: string;
        importance: number;
        tags: string[];
        metadata?: MemoryRecord['metadata'];
      }>;
      for (const item of saved) {
        await memStore.put({
          scope: 'global',
          kind: 'procedural',
          content: item.content,
          importance: item.importance,
          tags: item.tags,
          metadata: item.metadata,
        });
      }
    }

    return new NightProofMemory(memStore, dreamReceiptsPath, 'snapshot-memory', snapshotPath);
  }

  close(): void {
    this.store.close?.();
  }

  private async flushSnapshot(): Promise<void> {
    if (!this.snapshotPath) return;
    const all = await this.store.list('global');
    atomicWriteJsonSync(this.snapshotPath, all);
  }

  async rememberLesson(input: LessonWriteInput): Promise<MemoryRecord> {
    const now = new Date();
    const ttlDays = input.ttlDays ?? 30;
    const expiresAt = new Date(now.getTime() + ttlDays * 86_400_000).toISOString();

    try {
      const saved = await this.store.put({
        scope: 'global',
        kind: 'procedural',
        content: input.content,
        importance: input.importance ?? 0.8,
        tags: ['nightproof', input.repo, ...(input.cveId ? [input.cveId] : []), ...(input.tags ?? [])],
        metadata: {
          repo: input.repo,
          cveId: input.cveId ?? null,
          expiresAt,
          source: { timestamp: now.toISOString() },
        },
      });
      await this.flushSnapshot();
      return saved;
    } catch (err) {
      if (
        err instanceof MemoryWriteBlockedError ||
        (err as { code?: string }).code === 'MEMORY_WRITE_BLOCKED'
      ) {
        const blockedBy = (err as { blockedBy?: readonly string[] }).blockedBy ?? ['secret'];
        this.blockedLog.push({
          timestamp: now.toISOString(),
          repo: input.repo,
          blockedBy: [...blockedBy],
          reason: (err as Error).message,
        });
      }
      throw err;
    }
  }

  async recall(queryText: string, limit = 8): Promise<MemorySearchResult[]> {
    return this.store.search({
      text: queryText,
      scopes: ['global'],
      limit,
    });
  }

  /**
   * Bi-temporal recall filtering out lessons whose TTL expiresAt timestamp has elapsed.
   */
  async recallActive(
    queryText: string,
    limit = 8,
    nowMs = Date.now(),
  ): Promise<MemorySearchResult[]> {
    const raw = await this.recall(queryText, limit * 2);
    return raw
      .filter((hit) => {
        const exp = (hit.record.metadata as Record<string, unknown> | undefined)?.expiresAt;
        if (typeof exp !== 'string') return true;
        const parsed = Date.parse(exp);
        return Number.isNaN(parsed) || parsed > nowMs;
      })
      .slice(0, limit);
  }

  async getBiTemporalStats(nowMs = Date.now()): Promise<{
    totalRecords: number;
    activeRecords: number;
    expiredRecords: number;
    blockedWritesCount: number;
  }> {
    const all = await this.listAll();
    let expiredRecords = 0;
    for (const r of all) {
      const exp = (r.metadata as Record<string, unknown> | undefined)?.expiresAt;
      if (typeof exp === 'string') {
        const parsed = Date.parse(exp);
        if (!Number.isNaN(parsed) && parsed <= nowMs) {
          expiredRecords += 1;
        }
      }
    }
    return {
      totalRecords: all.length,
      activeRecords: all.length - expiredRecords,
      expiredRecords,
      blockedWritesCount: this.blockedLog.length,
    };
  }

  async listAll(): Promise<MemoryRecord[]> {
    return this.store.list('global');
  }

  async runDreamConsolidation(): Promise<DreamReceipt> {
    const receipt = await this.dreamEngine.runDreamCycle({
      actorId: 'nightproof-dream-daemon',
    });
    await this.flushSnapshot();
    return receipt;
  }

  async listDreamReceipts(limit = 10): Promise<readonly DreamReceipt[]> {
    return this.dreamEngine.history({ limit, includeUndo: false });
  }
}
