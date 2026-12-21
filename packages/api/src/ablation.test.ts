import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import { computeEmpiricalAblationArms, writeAblationCsv } from './ablation.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Empirical 3-Arm Ablation Benchmark', () => {
  it('computes Arm-A vs Arm-B vs Arm-C metrics and writes bench-ablation.csv', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-ablation-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'ablation.db'));
    try {
      db.upsertShiftRun({
        shift_id: 's-abl',
        started_at: new Date().toISOString(),
        status: 'completed',
        crash_count: 1,
        recovered_count: 1,
        total_usd: 0.0048,
        max_run_usd: 8,
        token_savings_pct: 30.6,
      });

      const base = {
        shift_id: 's-abl',
        repo: 'devprashant19/demo',
        package: 'ws',
        installed_version: '7.5.0',
        fixed_version: '8.18.0',
        cvss: 8.0,
        blast_radius: 4,
        worktree_path: null,
        branch_name: null,
        pr_url: 'https://github.com/devprashant19/demo/pull/1',
        tirion_session_id: 'sess-1',
        repro_hash: 'abc',
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      };
      db.upsertJob({ ...base, job_id: 'j-1', cve_id: 'CVE-1', stage: 'STAGE_1_MAPPED', reachable: 0, reachability_status: 'UNREACHABLE', pr_url: null });
      db.upsertJob({ ...base, job_id: 'j-2', cve_id: 'CVE-2', stage: 'STAGE_5A_PR_WAITING', reachable: 1, reachability_status: 'REACHABLE' });

      const safeCsv = join(dir, 'chaos.csv');
      const ctrlCsv = join(dir, 'chaos-control.csv');
      writeFileSync(safeCsv, 'n,seed,target,step,moment,recover_s,repeated,lost\n1,7,t,s,during,0.2,0,0\n', 'utf8');
      writeFileSync(ctrlCsv, 'n,seed,target,step,moment,recover_s,repeated,lost\n1,12,t,s,during,0.2,4,0\n', 'utf8');

      const arms = computeEmpiricalAblationArms({
        db,
        ledger: { valid: true },
        chaosCsvPath: safeCsv,
        chaosControlCsvPath: ctrlCsv,
      });

      expect(arms).toHaveLength(3);
      expect(arms[0]?.vexSilenced).toBe(0);
      expect(arms[0]?.repeatedWritesUnderKill).toBe(4);
      expect(arms[1]?.sonarGate).toBe('BYPASSED');
      expect(arms[2]?.vexSilenced).toBe(1);
      expect(arms[2]?.cheatFixturesBlocked).toBe(11);
      expect(arms[2]?.cheatFixturesTotal).toBe(11);
      expect(arms[2]?.repeatedWritesUnderKill).toBe(0);

      const csvPath = writeAblationCsv(arms, join(dir, 'bench-ablation.csv'));
      const csv = readFileSync(csvPath, 'utf8');
      expect(csv).toContain('Arm-C:nightproof-full-crew');
      expect(csv).toContain(',11,11,');
    } finally {
      db.close();
    }
  });
});
