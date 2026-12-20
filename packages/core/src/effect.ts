import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  createSqliteSideEffectLedger,
  type SqliteSideEffectLedger,
} from '@future-agi/omega-core/harness-os-society-scheduler';

export interface EffectSpec<T extends Record<string, unknown>> {
  readonly societyId?: string;
  readonly key: string;
  readonly action: string;
  readonly leaseId?: string;
  readonly leaseMs?: number;
  /** Checks the remote state before mutating so crashes between act() and commit() never double-write. */
  readonly reconcile: () => Promise<T | undefined>;
  /** Performs the actual external side effect once claimed and verified absent remotely. */
  readonly act: () => Promise<T>;
  /** Chaos-control test switch only: omits remote reconcile() to prove duplicate-write detection. */
  readonly skipReconcileForChaosControl?: boolean;
}

export interface EffectExecutionResult<T> {
  readonly source: 'ledger' | 'reconciled' | 'performed';
  readonly key: string;
  readonly result: T;
  readonly resultHash: string;
}

export class EffectInFlightError extends Error {
  constructor(key: string, holderPid: number) {
    super(`Side-effect claim ${key} already active in PID ${holderPid}`);
    this.name = 'EffectInFlightError';
  }
}

export function computeEffectKey(parts: Record<string, string | number | boolean | null | undefined>): string {
  const ordered = Object.keys(parts)
    .sort((a, b) => a.localeCompare(b))
    .map((k) => `${k}=${String(parts[k] ?? '')}`)
    .join('&');
  return createHash('sha256').update(ordered).digest('hex');
}

function isProcessAlive(pid: number): boolean {
  if (pid <= 0 || Number.isNaN(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function sha256Json(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/**
 * Crash-safe two-phase external write gateway backed by Omega's SqliteSideEffectLedger
 * plus an exclusive SQLite WAL claim lock and mandatory remote reconciliation.
 */
export class SideEffectGateway {
  private readonly db: DatabaseSync;
  private readonly ledger: SqliteSideEffectLedger;

  constructor(databasePath: string) {
    mkdirSync(dirname(databasePath), { recursive: true });
    this.db = new DatabaseSync(databasePath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS side_effect_claims (
        effect_key TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        holder_pid INTEGER NOT NULL,
        lease_until_ms INTEGER NOT NULL,
        claimed_at TEXT NOT NULL
      );
    `);
    this.ledger = createSqliteSideEffectLedger({ databasePath, timeoutMs: 5000 });
  }

  private acquireClaim(key: string, action: string, leaseMs: number): void {
    const nowMs = Date.now();
    const leaseUntil = nowMs + leaseMs;
    const nowIso = new Date(nowMs).toISOString();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.db
        .prepare('SELECT holder_pid, lease_until_ms FROM side_effect_claims WHERE effect_key = ?')
        .get(key) as { holder_pid: number; lease_until_ms: number } | undefined;

      if (existing && existing.lease_until_ms > nowMs && isProcessAlive(existing.holder_pid)) {
        throw new EffectInFlightError(key, existing.holder_pid);
      }

      this.db
        .prepare(
          `INSERT INTO side_effect_claims (effect_key, action, holder_pid, lease_until_ms, claimed_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(effect_key) DO UPDATE SET
             action = excluded.action,
             holder_pid = excluded.holder_pid,
             lease_until_ms = excluded.lease_until_ms,
             claimed_at = excluded.claimed_at`,
        )
        .run(key, action, process.pid, leaseUntil, nowIso);
      this.db.exec('COMMIT');
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure if not active
      }
      throw err;
    }
  }

  private releaseClaim(key: string): void {
    this.db.prepare('DELETE FROM side_effect_claims WHERE effect_key = ?').run(key);
  }

  async run<T extends Record<string, unknown>>(spec: EffectSpec<T>): Promise<EffectExecutionResult<T>> {
    const societyId = spec.societyId ?? 'nightproof';
    const existing = this.ledger.get(societyId, spec.key, spec.action);
    if (existing) {
      return {
        source: 'ledger',
        key: spec.key,
        result: JSON.parse(existing.payloadJson) as T,
        resultHash: existing.resultHash,
      };
    }

    this.acquireClaim(spec.key, spec.action, spec.leaseMs ?? 120_000);
    try {
      const reconciled = spec.skipReconcileForChaosControl ? undefined : await spec.reconcile();
      const outcome = reconciled ?? (await spec.act());
      const source: 'reconciled' | 'performed' = reconciled ? 'reconciled' : 'performed';
      const resultHash = sha256Json(outcome);
      this.ledger.commitOnce({
        societyId,
        workItemId: spec.key,
        stage: spec.action,
        leaseId: spec.leaseId ?? `pid-${process.pid}`,
        workerPid: process.pid,
        resultHash,
        payload: outcome as Record<string, never>,
      });
      return { source, key: spec.key, result: outcome, resultHash };
    } finally {
      this.releaseClaim(spec.key);
    }
  }

  listCommitted(societyId = 'nightproof') {
    return this.ledger.list(societyId);
  }

  close(): void {
    this.ledger.close();
    this.db.close();
  }
}
