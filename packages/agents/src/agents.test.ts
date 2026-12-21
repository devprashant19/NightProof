import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb, type CveJobRow } from '@nightproof/core';
import {
  CuriosityOrgan,
  FairCveQueue,
  NightProofMailbox,
  applyWorktreePackageUpgrade,
  forgeAndAdmitCodemod,
} from './index.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'nightproof-agents-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProof Agents Runtime', () => {
  it('schedules CVEs fairly across repos by CVSS * Reachability and segregates DLQ', () => {
    const queue = new FairCveQueue({ maxAttemptsPerJob: 3 });
    const base: Omit<CveJobRow, 'job_id' | 'repo' | 'cve_id' | 'cvss' | 'attempts'> = {
      shift_id: 's1',
      package: 'pkg',
      installed_version: '1.0.0',
      fixed_version: '2.0.0',
      stage: 'STAGE_1_MAPPED',
      reachable: 1,
      reachability_status: 'REACHABLE',
      blast_radius: 10,
      worktree_path: null,
      branch_name: null,
      pr_url: null,
      tirion_session_id: null,
      repro_hash: null,
      stage_1_runs: 1,
      error_message: null,
      updated_at: new Date().toISOString(),
    };

    const batch = queue.scheduleFairly([
      { ...base, job_id: 'j1', repo: 'repo-a', cve_id: 'CVE-1', cvss: 9.0, attempts: 0 },
      { ...base, job_id: 'j2', repo: 'repo-a', cve_id: 'CVE-2', cvss: 8.0, attempts: 0 },
      { ...base, job_id: 'j3', repo: 'repo-b', cve_id: 'CVE-3', cvss: 7.5, attempts: 0 },
      { ...base, job_id: 'j4', repo: 'repo-b', cve_id: 'CVE-4', cvss: 9.8, attempts: 3 },
    ]);

    expect(batch.deadLettered.map((j) => j.job_id)).toEqual(['j4']);
    expect(batch.active.map((j) => j.repo)).toEqual(['repo-a', 'repo-b', 'repo-a']);
  });

  it('reclaims crashed mailbox leases and triggers curiosity strategy mutation on repeat failure', async () => {
    const dir = makeTempDir();
    const mailbox = new NightProofMailbox(join(dir, 'mailbox.json'));
    await mailbox.init('shift-test');
    await mailbox.enqueueRepairOrder({
      jobId: 'job-1',
      repo: 'devprashant19/demo',
      cveId: 'CVE-2024-1111',
      packageName: 'axios',
      workerId: 'dead-worker-pid-999',
    });

    const reclaimed = await mailbox.reclaimCrashedLeases('recovered-commander');
    expect(reclaimed).toBe(1);

    const curiosity = new CuriosityOrgan();
    expect(curiosity.recordFailure('job-1', 'TypeError at line 12').repeated).toBe(false);
    expect(curiosity.recordFailure('job-1', 'TypeError at line 99').repeated).toBe(true);
  });

  it('forges, tests out-of-band, and admits a codemod via RuntimeToolForge', () => {
    const dir = makeTempDir();
    const db = new NightProofDb(join(dir, 'forge.db'));
    try {
      const forged = forgeAndAdmitCodemod({
        db,
        jobId: 'job-forge',
        forgeDir: join(dir, 'forged'),
        packageName: 'express-validator',
        fromSymbol: 'checkBody',
        toSymbol: 'body',
      });
      expect(forged.testPassed).toBe(true);
      expect(forged.admitted).toBe(true);
      expect(forged.empowermentScore).toBeGreaterThanOrEqual(0.8);
    } finally {
      db.close();
    }
  });

  it('upgrades dependencies/devDependencies in offline mode and reports non-offline npm errors cleanly', () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({ name: 'demo', devDependencies: { typescript: '^4.9.0' } }, null, 2),
      'utf8',
    );
    writeFileSync(
      join(dir, 'package-lock.json'),
      JSON.stringify({ name: 'demo', dependencies: { typescript: { version: '4.9.0' } } }, null, 2),
      'utf8',
    );

    const offlineErr = applyWorktreePackageUpgrade({
      worktreePath: dir,
      packageName: 'typescript',
      resolvedVersion: '5.5.3',
      offline: true,
    });
    expect(offlineErr).toBe('');
    const pkgAfter = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      devDependencies: Record<string, string>;
    };
    expect(pkgAfter.devDependencies.typescript).toBe('^5.5.3');

    const failMsg = applyWorktreePackageUpgrade({
      worktreePath: dir,
      packageName: '@nightproof-nonexistent/pkg-404',
      resolvedVersion: '9.9.9',
      offline: false,
      extraNpmFlags: ['--offline'],
    });
    expect(failMsg).toContain('npm --package-lock-only failed');
  });
});
