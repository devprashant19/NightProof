import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { canonicalJson, sha256Hex } from './atomic.js';

export type JobStage =
  | 'QUEUED'
  | 'STAGE_1_MAPPED'
  | 'STAGE_2_REPRO_RED'
  | 'STAGE_3_TIRION_PATCHED'
  | 'STAGE_4_GATE_VERIFIED'
  | 'STAGE_5A_PR_WAITING'
  | 'STAGE_5B_QUARANTINED';

export type ReachabilityStatus =
  | 'UNREACHABLE'
  | 'REACHABLE'
  | 'INDETERMINATE_ESCALATE'
  | 'PENDING';

export interface ShiftRunRow {
  shift_id: string;
  started_at: string;
  ended_at: string | null;
  status: 'running' | 'completed' | 'crashed' | 'halted_budget';
  crash_count: number;
  recovered_count: number;
  total_usd: number;
  max_run_usd: number;
  token_savings_pct: number;
}

export interface CveJobRow {
  job_id: string;
  shift_id: string;
  repo: string;
  cve_id: string;
  package: string;
  installed_version: string;
  fixed_version: string | null;
  stage: JobStage;
  cvss: number;
  reachable: number;
  reachability_status: ReachabilityStatus;
  blast_radius: number;
  worktree_path: string | null;
  branch_name: string | null;
  pr_url: string | null;
  tirion_session_id: string | null;
  repro_hash: string | null;
  stage_1_runs: number;
  attempts: number;
  error_message: string | null;
  updated_at: string;
}

export interface VortexAuditRow {
  audit_id: string;
  job_id: string;
  phase: 'guide' | 'verify' | 'solve';
  rule_key: string;
  severity: string;
  file_path: string;
  auto_fixed: number;
  duration_ms: number;
  created_at: string;
}

export interface ProofReceiptRow {
  receipt_id: string;
  job_id: string;
  oracle_kind: string;
  trust_tier: 'execution' | 'strong';
  passed: number;
  payload_json: string;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export interface ApprovalGateRow {
  workflow_run_id: string;
  job_id: string;
  repo: string;
  cve_id: string;
  pr_url: string | null;
  status: 'waiting' | 'approved' | 'rejected';
  approver: string | null;
  reason: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface AuditEventRow {
  event_id: string;
  shift_id: string;
  job_id: string | null;
  kind: string;
  actor: string;
  payload_json: string;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export const GENESIS_HASH = '0'.repeat(64);

/**
 * Durable SQLite WAL checkpoint store backing NightProof FSM,
 * cryptographic hash-chained proof receipts, and crash recovery state.
 */
export class NightProofDb {
  readonly db: DatabaseSync;
  readonly dbPath: string;
  private txDepth = 0;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = FULL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS shift_runs (
        shift_id TEXT PRIMARY KEY,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        status TEXT NOT NULL,
        crash_count INTEGER NOT NULL DEFAULT 0,
        recovered_count INTEGER NOT NULL DEFAULT 0,
        total_usd REAL NOT NULL DEFAULT 0,
        max_run_usd REAL NOT NULL DEFAULT 10,
        token_savings_pct REAL NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS cve_jobs (
        job_id TEXT PRIMARY KEY,
        shift_id TEXT NOT NULL,
        repo TEXT NOT NULL,
        cve_id TEXT NOT NULL,
        package TEXT NOT NULL,
        installed_version TEXT NOT NULL,
        fixed_version TEXT,
        stage TEXT NOT NULL,
        cvss REAL NOT NULL DEFAULT 0,
        reachable INTEGER NOT NULL DEFAULT 0,
        reachability_status TEXT NOT NULL DEFAULT 'PENDING',
        blast_radius REAL NOT NULL DEFAULT 0,
        worktree_path TEXT,
        branch_name TEXT,
        pr_url TEXT,
        tirion_session_id TEXT,
        repro_hash TEXT,
        stage_1_runs INTEGER NOT NULL DEFAULT 0,
        attempts INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_cve_jobs_stage ON cve_jobs(stage);
      CREATE INDEX IF NOT EXISTS idx_cve_jobs_repo ON cve_jobs(repo);

      CREATE TABLE IF NOT EXISTS vortex_audits (
        audit_id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        phase TEXT NOT NULL,
        rule_key TEXT NOT NULL,
        severity TEXT NOT NULL,
        file_path TEXT NOT NULL,
        auto_fixed INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS proof_receipts (
        receipt_id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        oracle_kind TEXT NOT NULL,
        trust_tier TEXT NOT NULL,
        passed INTEGER NOT NULL,
        payload_json TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS approval_gates (
        workflow_run_id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        repo TEXT NOT NULL,
        cve_id TEXT NOT NULL,
        pr_url TEXT,
        status TEXT NOT NULL,
        approver TEXT,
        reason TEXT,
        decided_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_events (
        event_id TEXT PRIMARY KEY,
        shift_id TEXT NOT NULL,
        job_id TEXT,
        kind TEXT NOT NULL,
        actor TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cost_ledger (
        entry_id TEXT PRIMARY KEY,
        shift_id TEXT NOT NULL,
        job_id TEXT,
        agent_role TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        completion_tokens INTEGER NOT NULL DEFAULT 0,
        saved_tokens INTEGER NOT NULL DEFAULT 0,
        usd_cost REAL NOT NULL DEFAULT 0,
        strategies_used_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS debate_records (
        debate_id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        verdict TEXT NOT NULL,
        confidence REAL NOT NULL,
        dissent_json TEXT NOT NULL,
        rounds_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tool_forge_records (
        tool_id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        admitted INTEGER NOT NULL DEFAULT 0,
        empowerment_score REAL NOT NULL DEFAULT 0,
        code_path TEXT NOT NULL,
        test_passed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS replay_diffs (
        diff_id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        attempt_1_findings INTEGER NOT NULL,
        attempt_2_findings INTEGER NOT NULL,
        severity_delta TEXT NOT NULL,
        summary_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }

  transaction<T>(fn: () => T): T {
    if (this.txDepth > 0) {
      this.txDepth += 1;
      try {
        return fn();
      } finally {
        this.txDepth -= 1;
      }
    }
    this.db.exec('BEGIN IMMEDIATE;');
    this.txDepth = 1;
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    } finally {
      this.txDepth = 0;
    }
  }

  upsertShiftRun(run: Omit<ShiftRunRow, 'ended_at'> & { ended_at?: string | null }): void {
    const stmt = this.db.prepare(`
      INSERT INTO shift_runs (
        shift_id, started_at, ended_at, status, crash_count, recovered_count,
        total_usd, max_run_usd, token_savings_pct
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(shift_id) DO UPDATE SET
        ended_at = excluded.ended_at,
        status = excluded.status,
        crash_count = excluded.crash_count,
        recovered_count = excluded.recovered_count,
        total_usd = excluded.total_usd,
        max_run_usd = excluded.max_run_usd,
        token_savings_pct = excluded.token_savings_pct
    `);
    stmt.run(
      run.shift_id,
      run.started_at,
      run.ended_at ?? null,
      run.status,
      run.crash_count,
      run.recovered_count,
      run.total_usd,
      run.max_run_usd,
      run.token_savings_pct,
    );
  }

  getShiftRun(shiftId: string): ShiftRunRow | undefined {
    const stmt = this.db.prepare('SELECT * FROM shift_runs WHERE shift_id = ?');
    return stmt.get(shiftId) as ShiftRunRow | undefined;
  }

  listShiftRuns(): ShiftRunRow[] {
    const stmt = this.db.prepare('SELECT * FROM shift_runs ORDER BY started_at DESC');
    return stmt.all() as unknown as ShiftRunRow[];
  }

  recordShiftCrashRecovery(shiftId: string): void {
    this.db
      .prepare(
        `UPDATE shift_runs
         SET crash_count = crash_count + 1, recovered_count = recovered_count + 1
         WHERE shift_id = ?`,
      )
      .run(shiftId);
  }

  upsertJob(job: CveJobRow): void {
    this.db
      .prepare(`
        INSERT INTO cve_jobs (
          job_id, shift_id, repo, cve_id, package, installed_version, fixed_version,
          stage, cvss, reachable, reachability_status, blast_radius,
          worktree_path, branch_name, pr_url, tirion_session_id, repro_hash,
          stage_1_runs, attempts, error_message, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(job_id) DO UPDATE SET
          fixed_version = excluded.fixed_version,
          stage = excluded.stage,
          cvss = excluded.cvss,
          reachable = excluded.reachable,
          reachability_status = excluded.reachability_status,
          blast_radius = excluded.blast_radius,
          worktree_path = excluded.worktree_path,
          branch_name = excluded.branch_name,
          pr_url = excluded.pr_url,
          tirion_session_id = excluded.tirion_session_id,
          repro_hash = excluded.repro_hash,
          stage_1_runs = excluded.stage_1_runs,
          attempts = excluded.attempts,
          error_message = excluded.error_message,
          updated_at = excluded.updated_at
      `)
      .run(
        job.job_id,
        job.shift_id,
        job.repo,
        job.cve_id,
        job.package,
        job.installed_version,
        job.fixed_version,
        job.stage,
        job.cvss,
        job.reachable,
        job.reachability_status,
        job.blast_radius,
        job.worktree_path,
        job.branch_name,
        job.pr_url,
        job.tirion_session_id,
        job.repro_hash,
        job.stage_1_runs,
        job.attempts,
        job.error_message,
        job.updated_at,
      );
  }

  getJob(jobId: string): CveJobRow | undefined {
    return this.db.prepare('SELECT * FROM cve_jobs WHERE job_id = ?').get(jobId) as
      | CveJobRow
      | undefined;
  }

  listJobs(shiftId?: string): CveJobRow[] {
    if (shiftId) {
      return this.db
        .prepare('SELECT * FROM cve_jobs WHERE shift_id = ? ORDER BY (cvss * MAX(reachable, 1)) DESC, updated_at DESC')
        .all(shiftId) as unknown as CveJobRow[];
    }
    return this.db
      .prepare('SELECT * FROM cve_jobs ORDER BY updated_at DESC')
      .all() as unknown as CveJobRow[];
  }

  appendVortexAudit(row: VortexAuditRow): void {
    this.db
      .prepare(`
        INSERT OR REPLACE INTO vortex_audits (
          audit_id, job_id, phase, rule_key, severity, file_path,
          auto_fixed, duration_ms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        row.audit_id,
        row.job_id,
        row.phase,
        row.rule_key,
        row.severity,
        row.file_path,
        row.auto_fixed,
        row.duration_ms,
        row.created_at,
      );
  }

  listVortexAudits(jobId?: string): VortexAuditRow[] {
    if (jobId) {
      return this.db
        .prepare('SELECT * FROM vortex_audits WHERE job_id = ? ORDER BY created_at ASC')
        .all(jobId) as unknown as VortexAuditRow[];
    }
    return this.db
      .prepare('SELECT * FROM vortex_audits ORDER BY created_at DESC')
      .all() as unknown as VortexAuditRow[];
  }

  appendProofReceipt(input: {
    receipt_id: string;
    job_id: string;
    oracle_kind: string;
    trust_tier: 'execution' | 'strong';
    passed: boolean;
    payload: Record<string, unknown>;
    created_at?: string;
  }): ProofReceiptRow {
    return this.transaction(() => {
      const last = this.db
        .prepare('SELECT entry_hash FROM proof_receipts ORDER BY rowid DESC LIMIT 1')
        .get() as { entry_hash: string } | undefined;
      const prevHash = last?.entry_hash ?? GENESIS_HASH;
      const createdAt = input.created_at ?? new Date().toISOString();
      const payloadJson = canonicalJson(input.payload);
      const entryHash = sha256Hex(
        canonicalJson({
          receipt_id: input.receipt_id,
          job_id: input.job_id,
          oracle_kind: input.oracle_kind,
          trust_tier: input.trust_tier,
          passed: input.passed ? 1 : 0,
          payload_json: payloadJson,
          prev_hash: prevHash,
          created_at: createdAt,
        }),
      );

      this.db
        .prepare(`
          INSERT INTO proof_receipts (
            receipt_id, job_id, oracle_kind, trust_tier, passed,
            payload_json, prev_hash, entry_hash, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          input.receipt_id,
          input.job_id,
          input.oracle_kind,
          input.trust_tier,
          input.passed ? 1 : 0,
          payloadJson,
          prevHash,
          entryHash,
          createdAt,
        );

      return {
        receipt_id: input.receipt_id,
        job_id: input.job_id,
        oracle_kind: input.oracle_kind,
        trust_tier: input.trust_tier,
        passed: input.passed ? 1 : 0,
        payload_json: payloadJson,
        prev_hash: prevHash,
        entry_hash: entryHash,
        created_at: createdAt,
      };
    });
  }

  listProofReceipts(jobId?: string): ProofReceiptRow[] {
    if (jobId) {
      return this.db
        .prepare('SELECT * FROM proof_receipts WHERE job_id = ? ORDER BY rowid ASC')
        .all(jobId) as unknown as ProofReceiptRow[];
    }
    return this.db
      .prepare('SELECT * FROM proof_receipts ORDER BY rowid ASC')
      .all() as unknown as ProofReceiptRow[];
  }

  upsertApprovalGate(gate: ApprovalGateRow): void {
    this.db
      .prepare(`
        INSERT INTO approval_gates (
          workflow_run_id, job_id, repo, cve_id, pr_url, status,
          approver, reason, decided_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(workflow_run_id) DO UPDATE SET
          pr_url = excluded.pr_url,
          status = excluded.status,
          approver = excluded.approver,
          reason = excluded.reason,
          decided_at = excluded.decided_at
      `)
      .run(
        gate.workflow_run_id,
        gate.job_id,
        gate.repo,
        gate.cve_id,
        gate.pr_url,
        gate.status,
        gate.approver,
        gate.reason,
        gate.decided_at,
        gate.created_at,
      );
  }

  listApprovalGates(): ApprovalGateRow[] {
    return this.db
      .prepare('SELECT * FROM approval_gates ORDER BY created_at DESC')
      .all() as unknown as ApprovalGateRow[];
  }

  getApprovalGate(workflowRunId: string): ApprovalGateRow | undefined {
    return this.db
      .prepare('SELECT * FROM approval_gates WHERE workflow_run_id = ?')
      .get(workflowRunId) as ApprovalGateRow | undefined;
  }

  appendAuditEvent(input: {
    event_id: string;
    shift_id: string;
    job_id?: string | null;
    kind: string;
    actor: string;
    payload: Record<string, unknown>;
    created_at?: string;
  }): AuditEventRow {
    return this.transaction(() => {
      const last = this.db
        .prepare('SELECT entry_hash FROM audit_events ORDER BY rowid DESC LIMIT 1')
        .get() as { entry_hash: string } | undefined;
      const prevHash = last?.entry_hash ?? GENESIS_HASH;
      const createdAt = input.created_at ?? new Date().toISOString();
      const payloadJson = canonicalJson(input.payload);
      const entryHash = sha256Hex(
        canonicalJson({
          event_id: input.event_id,
          shift_id: input.shift_id,
          job_id: input.job_id ?? null,
          kind: input.kind,
          actor: input.actor,
          payload_json: payloadJson,
          prev_hash: prevHash,
          created_at: createdAt,
        }),
      );

      this.db
        .prepare(`
          INSERT INTO audit_events (
            event_id, shift_id, job_id, kind, actor,
            payload_json, prev_hash, entry_hash, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          input.event_id,
          input.shift_id,
          input.job_id ?? null,
          input.kind,
          input.actor,
          payloadJson,
          prevHash,
          entryHash,
          createdAt,
        );

      return {
        event_id: input.event_id,
        shift_id: input.shift_id,
        job_id: input.job_id ?? null,
        kind: input.kind,
        actor: input.actor,
        payload_json: payloadJson,
        prev_hash: prevHash,
        entry_hash: entryHash,
        created_at: createdAt,
      };
    });
  }

  listAuditEvents(limit = 200): AuditEventRow[] {
    return this.db
      .prepare('SELECT * FROM audit_events ORDER BY rowid DESC LIMIT ?')
      .all(limit) as unknown as AuditEventRow[];
  }
}
