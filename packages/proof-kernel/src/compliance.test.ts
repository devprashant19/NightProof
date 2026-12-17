import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GENESIS_HASH, NightProofDb } from '@nightproof/core';
import {
  checkWorktreeTypeRegression,
  computePrReadinessScore,
  computeProofLedgerMerkleRoot,
} from './compliance.js';
import { issueAndRecordProofReceipts } from './kernel.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Proof Kernel Compliance & Merkle Verification', () => {
  it('computes Merkle root over chained opr-* receipts and scores PR readiness 100/100', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-comp-test-'));
    tempDirs.push(dir);
    const ledgerPath = join(dir, 'ledger.json');

    expect(computeProofLedgerMerkleRoot(ledgerPath).merkleRoot).toBe(GENESIS_HASH);

    const db = new NightProofDb(join(dir, 'comp.db'));
    try {
      const job = {
        job_id: 'j-ready-1',
        shift_id: 's-ready',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2026-42033',
        package: 'axios',
        installed_version: '1.6.0',
        fixed_version: '1.8.2',
        cvss: 9.1,
        reachable: 1,
        reachability_status: 'REACHABLE' as const,
        blast_radius: 10,
        stage: 'STAGE_5A_PR_WAITING' as const,
        worktree_path: null,
        branch_name: 'nightproof/j-ready-1',
        pr_url: 'https://github.com/devprashant19/demo/pull/1',
        tirion_session_id: 't-1',
        repro_hash: 'sha256-locked',
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      };
      db.upsertJob(job);

      issueAndRecordProofReceipts({
        db,
        ledgerPath,
        jobId: job.job_id,
        repo: job.repo,
        cveId: job.cve_id,
        audit: {
          passed: true,
          porExitCode: 0,
          repoTestsExitCode: 0,
          sonarGateStatus: 'OK',
          independentReviewVerdict: 'APPROVE',
          changedFiles: ['package.json'],
          reason: 'All checks passed',
        },
        surgeonId: 'tirion-surgeon',
        gatekeeperId: 'gatekeeper-groq',
      });

      const merkle = computeProofLedgerMerkleRoot(ledgerPath);
      expect(merkle.leafCount).toBe(2);
      expect(merkle.merkleRoot).toMatch(/^[a-f0-9]{64}$/);

      const readiness = computePrReadinessScore(job, db.listProofReceipts(job.job_id));
      expect(readiness.score).toBe(100);
      expect(readiness.checks.independentReceipts).toBe(true);
    } finally {
      db.close();
    }
  });

  it('detects TypeScript regression inside isolated worktree cleanly', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-tsc-test-'));
    tempDirs.push(dir);
    expect(checkWorktreeTypeRegression(dir).checked).toBe(false);

    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, noEmit: true } }), 'utf8');
    writeFileSync(join(dir, 'broken.ts'), 'const count: number = "not-a-number";\n', 'utf8');

    const rootTsc = resolve(process.cwd(), 'node_modules', 'typescript', 'bin', 'tsc');
    const res = checkWorktreeTypeRegression(dir, rootTsc);
    expect(res.checked).toBe(true);
    expect(res.passed).toBe(false);
    expect(res.exitCode).not.toBe(0);
  });
});
