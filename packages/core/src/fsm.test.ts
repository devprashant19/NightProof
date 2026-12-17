import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DurableFsmCheckpointer,
  InvalidStageTransitionError,
  NightProofDb,
  buildJobIdempotencyKey,
} from './index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('DurableFsmCheckpointer', () => {
  it('enforces valid FSM edges, tracks completed stages, and writes atomic snapshots', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-fsm-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'fsm.db'));
    const snapDir = join(dir, 'snapshots');
    try {
      const id = buildJobIdempotencyKey('org/repo', 'CVE-2025-0001', 'lodash', '4.17.20');
      expect(id).toBe(buildJobIdempotencyKey('org/repo', 'CVE-2025-0001', 'lodash', '4.17.20'));

      db.upsertJob({
        job_id: id,
        shift_id: 's-fsm',
        repo: 'org/repo',
        cve_id: 'CVE-2025-0001',
        package: 'lodash',
        installed_version: '4.17.20',
        fixed_version: '4.17.21',
        cvss: 7.5,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 12,
        stage: 'QUEUED',
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: 0,
        attempts: 0,
        error_message: null,
        updated_at: new Date().toISOString(),
      });

      const fsm = new DurableFsmCheckpointer(db, snapDir);
      expect(() => fsm.transition(id, 'STAGE_3_TIRION_PATCHED')).toThrow(InvalidStageTransitionError);

      const mapped = fsm.transition(id, 'STAGE_1_MAPPED');
      expect(mapped.stage_1_runs).toBe(1);
      expect(fsm.isStageCompleted(mapped, 'STAGE_1_MAPPED')).toBe(true);
      expect(fsm.isStageCompleted(mapped, 'STAGE_2_REPRO_RED')).toBe(false);

      const snapFile = join(snapDir, `${id}.json`);
      expect(existsSync(snapFile)).toBe(true);
      const parsed = JSON.parse(readFileSync(snapFile, 'utf8')) as { stage: string };
      expect(parsed.stage).toBe('STAGE_1_MAPPED');
    } finally {
      db.close();
    }
  });
});
