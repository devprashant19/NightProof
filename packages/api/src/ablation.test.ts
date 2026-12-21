import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import {
  computeEmpiricalAblationArms,
  evaluateRepoPortfolio,
  readRepoAblationCsv,
  writeAblationCsv,
  writeRepoAblationCsv,
} from './ablation.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Empirical 3-Arm Ablation Benchmark', () => {
  it('computes Arm-A vs Arm-B vs Arm-C metrics and writes bench-ablation.csv', async () => {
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

      // Per-repo portfolio benchmark + CSV round-trip
      const repoDir = join(dir, 'sample-pkg');
      mkdirSync(repoDir, { recursive: true });
      writeFileSync(
        join(repoDir, 'package.json'),
        JSON.stringify({ name: 'sample-pkg', dependencies: { axios: '^1.6.0', lodash: '^4.17.20' } }),
      );
      writeFileSync(
        join(repoDir, 'package-lock.json'),
        JSON.stringify({
          lockfileVersion: 3,
          packages: {
            'node_modules/axios': { version: '1.6.0' },
            'node_modules/lodash': { version: '4.17.20' },
          },
        }),
      );
      writeFileSync(join(repoDir, 'index.ts'), "import axios from 'axios'; export { axios };\n");

      const repoRows = await evaluateRepoPortfolio({
        targets: [{ repo: 'devprashant19/sample-pkg', dir: repoDir }],
        queryAdvisories: async () => [
          {
            cveId: 'CVE-2026-1',
            osvId: 'GHSA-1',
            aliases: [],
            packageName: 'axios',
            installedVersion: '1.6.0',
            fixedVersion: '1.15.2',
            cvssScore: 8.5,
            cvssVector: null,
            severity: 'HIGH',
            summary: 'axios flaw',
            references: [],
            source: 'osv.dev',
          },
          {
            cveId: 'CVE-2021-23337',
            osvId: 'GHSA-2',
            aliases: [],
            packageName: 'lodash',
            installedVersion: '4.17.20',
            fixedVersion: '4.17.21',
            cvssScore: 7.2,
            cvssVector: null,
            severity: 'HIGH',
            summary: 'lodash unreachable',
            references: [],
            source: 'osv.dev',
          },
        ],
      });
      expect(repoRows).toHaveLength(1);
      expect(repoRows[0]?.vexSilenced).toBe(1);
      expect(repoRows[0]?.reachableCves).toBe(1);
      expect(repoRows[0]?.downgradesPrevented).toBe(2);

      const repoCsv = writeRepoAblationCsv(repoRows, join(dir, 'bench-repos.csv'));
      expect(readRepoAblationCsv(repoCsv)).toHaveLength(1);
    } finally {
      db.close();
    }
  });
});
