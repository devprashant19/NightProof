import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DurableFsmCheckpointer, NightProofDb, executeSagaQuarantine } from './index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('executeSagaQuarantine', () => {
  it('cleans up temporary worktree directory and moves job to STAGE_5B_QUARANTINED', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-saga-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'saga.db'));
    try {
      const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));
      const wt = join(dir, '.worktrees', 'job-q');
      mkdirSync(wt, { recursive: true });

      db.upsertShiftRun({
        shift_id: 's1',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 5,
        token_savings_pct: 0,
      });
      db.upsertJob({
        job_id: 'job-q',
        shift_id: 's1',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2024-7777',
        package: 'typeorm',
        installed_version: '0.2.45',
        fixed_version: '0.3.20',
        stage: 'STAGE_2_REPRO_RED',
        cvss: 7.5,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 40,
        worktree_path: wt,
        branch_name: 'nightproof/job-q',
        pr_url: null,
        tirion_session_id: null,
        repro_hash: 'h',
        stage_1_runs: 1,
        attempts: 3,
        error_message: null,
        updated_at: new Date().toISOString(),
      });

      executeSagaQuarantine(db, fsm, {
        jobId: 'job-q',
        repoDir: dir,
        worktreePath: wt,
        branchName: 'nightproof/job-q',
        reason: 'Exceeded max breaking migration attempts',
      });

      const after = db.getJob('job-q');
      expect(after?.stage).toBe('STAGE_5B_QUARANTINED');
      expect(after?.error_message).toContain('Exceeded max');
      expect(existsSync(wt)).toBe(false);
    } finally {
      db.close();
    }
  });
});
