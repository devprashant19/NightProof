import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import { decideApprovalGate } from './approvals.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('decideApprovalGate', () => {
  it('updates parked wait node decision and appends WAIT_NODE_DECISION audit event', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-apr-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'apr.db'));
    try {
      expect(() =>
        decideApprovalGate(db, 'wfr-missing', 'rejected', 'judge', 'not found'),
      ).toThrow('Approval wait node not found: wfr-missing');

      db.upsertJob({
        job_id: 'job-apr-1',
        shift_id: 'shift-apr',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2025-2222',
        package: 'ws',
        installed_version: '7.0.0',
        fixed_version: '7.5.10',
        cvss: 7.5,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 8,
        stage: 'STAGE_5A_PR_WAITING',
        worktree_path: null,
        branch_name: 'nightproof/cve-2025-2222',
        pr_url: 'https://github.com/devprashant19/demo/pull/4',
        tirion_session_id: 'tirion-1',
        repro_hash: 'deadbeef',
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      });

      db.upsertApprovalGate({
        workflow_run_id: 'wfr-job-apr-1',
        job_id: 'job-apr-1',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2025-2222',
        pr_url: 'https://github.com/devprashant19/demo/pull/4',
        status: 'waiting',
        approver: null,
        reason: null,
        decided_at: null,
        created_at: new Date().toISOString(),
      });

      const updated = decideApprovalGate(
        db,
        'wfr-job-apr-1',
        'rejected',
        'sec-lead',
        'Hold until staging smoke verification finishes',
      );
      expect(updated.status).toBe('rejected');
      expect(updated.approver).toBe('sec-lead');
      expect(updated.decided_at).toBeTruthy();

      const events = db.listAuditEvents(10);
      expect(events.some((e) => e.kind === 'WAIT_NODE_DECISION')).toBe(true);
    } finally {
      db.close();
    }
  });
});
