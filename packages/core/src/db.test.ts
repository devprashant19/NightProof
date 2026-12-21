import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GENESIS_HASH, NightProofDb } from './db.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProofDb Hash Chain & Crash Counters', () => {
  it('chains audit_events prev_hash to entry_hash and tracks crash recoveries', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-db-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'chain.db'));
    try {
      db.upsertShiftRun({
        shift_id: 's-db',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 5,
        token_savings_pct: 0,
      });

      const e1 = db.appendAuditEvent({
        event_id: 'evt-1',
        shift_id: 's-db',
        kind: 'INIT',
        actor: 'commander',
        payload: { ok: true },
      });
      const e2 = db.appendAuditEvent({
        event_id: 'evt-2',
        shift_id: 's-db',
        kind: 'STEP',
        actor: 'scout',
        payload: { step: 2 },
      });

      expect(e1.prev_hash).toBe(GENESIS_HASH);
      expect(e2.prev_hash).toBe(e1.entry_hash);

      db.recordShiftCrashRecovery('s-db');
      const run = db.getShiftRun('s-db');
      expect(run?.crash_count).toBe(1);
      expect(run?.recovered_count).toBe(1);
      expect(db.getShiftRun('s-missing')).toBeUndefined();
      expect(db.listShiftRuns().length).toBeGreaterThanOrEqual(1);

      // Update shift via upsert conflict path
      db.upsertShiftRun({
        shift_id: 's-db',
        started_at: run!.started_at,
        ended_at: new Date().toISOString(),
        status: 'completed',
        crash_count: 1,
        recovered_count: 1,
        total_usd: 0.42,
        max_run_usd: 5,
        token_savings_pct: 28.4,
      });
      expect(db.getShiftRun('s-db')?.status).toBe('completed');

      // Nested transaction + rollback error coverage
      const txVal = db.transaction(() => {
        return db.transaction(() => 'nested-ok');
      });
      expect(txVal).toBe('nested-ok');
      expect(() =>
        db.transaction(() => {
          throw new Error('rollback-check');
        }),
      ).toThrow('rollback-check');

      // Job CRUD & shift-filtered vs unfiltered queries
      db.upsertJob({
        job_id: 'job-db-1',
        shift_id: 's-db',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2026-1001',
        package: 'ws',
        installed_version: '7.5.0',
        fixed_version: '8.18.0',
        stage: 'STAGE_1_MAPPED',
        cvss: 8.1,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 4,
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: 1,
        attempts: 0,
        error_message: null,
        updated_at: new Date().toISOString(),
      });
      expect(db.getJob('job-db-1')?.cve_id).toBe('CVE-2026-1001');
      expect(db.listJobs('s-db')).toHaveLength(1);
      expect(db.listJobs().length).toBeGreaterThanOrEqual(1);

      // Vortex audits filtered + unfiltered
      db.appendVortexAudit({
        audit_id: 'vx-1',
        job_id: 'job-db-1',
        phase: 'verify',
        rule_key: 'VORTEX_VERIFY_CLEAN',
        severity: 'INFO',
        file_path: 'package.json',
        auto_fixed: 1,
        duration_ms: 12,
        created_at: new Date().toISOString(),
      });
      expect(db.listVortexAudits('job-db-1')).toHaveLength(1);
      expect(db.listVortexAudits().length).toBeGreaterThanOrEqual(1);

      // Proof receipt chain filtered + unfiltered
      const pr1 = db.appendProofReceipt({
        receipt_id: 'opr-db-1',
        job_id: 'job-db-1',
        oracle_kind: 'sonarqube-gate',
        trust_tier: 'strong',
        passed: true,
        payload: { gate: 'OK' },
      });
      const pr2 = db.appendProofReceipt({
        receipt_id: 'opr-db-2',
        job_id: 'job-db-1',
        oracle_kind: 'por-test',
        trust_tier: 'execution',
        passed: false,
        payload: { exit: 1 },
      });
      expect(pr1.prev_hash).toBe(GENESIS_HASH);
      expect(pr2.prev_hash).toBe(pr1.entry_hash);
      expect(db.listProofReceipts('job-db-1')).toHaveLength(2);
      expect(db.listProofReceipts().length).toBeGreaterThanOrEqual(2);

      // Approval gate CRUD & unfiltered audit events
      db.upsertApprovalGate({
        workflow_run_id: 'wfr-db-1',
        job_id: 'job-db-1',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2026-1001',
        pr_url: 'https://github.com/devprashant19/demo/pull/1',
        status: 'waiting',
        approver: null,
        reason: null,
        decided_at: null,
        created_at: new Date().toISOString(),
      });
      expect(db.getApprovalGate('wfr-db-1')?.status).toBe('waiting');
      expect(db.listApprovalGates().length).toBeGreaterThanOrEqual(1);
      expect(db.listAuditEvents().length).toBeGreaterThanOrEqual(2);
    } finally {
      db.close();
    }
  });
});
