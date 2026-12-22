import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type CveJobRow,
  DurableFsmCheckpointer,
  NightProofDb,
  ResilientModelRouter,
  SharedSpendLedger,
} from '@nightproof/core';

const spawnMock = vi.fn();

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    spawnSync: (...args: unknown[]) => spawnMock(...args),
  };
});

import { applyWorktreePackageUpgrade, runTirionSurgeon } from './tirion-surgeon.js';

describe('TirionSurgeon Override, ERESOLVE & Fail-Closed Paths', () => {
  const dirs: string[] = [];

  afterEach(() => {
    spawnMock.mockReset();
    while (dirs.length) {
      const d = dirs.pop();
      if (d) rmSync(d, { recursive: true, force: true });
    }
  });

  it('adds transitive overrides, retries ERESOLVE with --legacy-peer-deps, and enforces fail-closed requireCompletedTirion', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'np-ts-override-'));
    dirs.push(dir);
    mkdirSync(join(dir, 'node_modules', 'prisma', 'build'), { recursive: true });
    mkdirSync(join(dir, 'prisma'), { recursive: true });
    writeFileSync(join(dir, 'prisma', 'schema.prisma'), 'datasource db { provider = "sqlite" }\n', 'utf8');
    writeFileSync(join(dir, 'node_modules', 'prisma', 'build', 'index.js'), 'console.log("ok");\n', 'utf8');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', dependencies: {} }, null, 2), 'utf8');
    writeFileSync(
      join(dir, 'package-lock.json'),
      JSON.stringify({ packages: { 'node_modules/nested/node_modules/ansi-regex': { version: '5.0.0' } } }, null, 2),
      'utf8',
    );

    spawnMock
      .mockReturnValueOnce({ status: 1, stdout: '', stderr: 'npm error code ERESOLVE conflict' })
      .mockReturnValueOnce({ status: 0, stdout: '', stderr: '' });

    const err = applyWorktreePackageUpgrade({
      worktreePath: dir,
      packageName: 'ansi-regex',
      resolvedVersion: '5.0.1',
      offline: false,
      materializeModules: false,
    });
    expect(err).toBe('');
    const pkgAfter = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      overrides?: Record<string, string>;
    };
    expect(pkgAfter.overrides?.['ansi-regex']).toBe('^5.0.1');

    // Also verify materializeModules ERESOLVE retry on npm ci + prisma generate
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', dependencies: { 'ansi-regex': '^5.0.0' } }, null, 2), 'utf8');
    spawnMock
      .mockReturnValueOnce({ status: 0, stdout: '', stderr: '' })
      .mockReturnValueOnce({ status: 1, stdout: '', stderr: 'npm error code ERESOLVE ci' })
      .mockReturnValueOnce({ status: 0, stdout: '', stderr: '' })
      .mockReturnValueOnce({ status: 0, stdout: '', stderr: '' });
    const ciErr = applyWorktreePackageUpgrade({
      worktreePath: dir,
      packageName: 'ansi-regex',
      resolvedVersion: '6.0.0',
      offline: false,
      materializeModules: true,
    });
    expect(ciErr).toBe('');

    const db = new NightProofDb(join(dir, 'nightproof.db'));
    const shiftId = 'shift-fc';
    db.upsertShiftRun({
      shift_id: shiftId,
      started_at: new Date().toISOString(),
      status: 'running',
      crash_count: 0,
      recovered_count: 0,
      total_usd: 0,
      max_run_usd: 5,
      token_savings_pct: 0,
    });
    const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));
    const spend = new SharedSpendLedger(db, shiftId, 5);
    const router = new ResilientModelRouter(spend, shiftId);
    const job: CveJobRow = {
      job_id: 'job-fc-1',
      shift_id: shiftId,
      repo: 'devprashant19/app',
      cve_id: 'CVE-2026-FC',
      package: 'ansi-regex',
      installed_version: '5.0.0',
      fixed_version: '5.0.1',
      cvss: 7.5,
      reachable: 1,
      reachability_status: 'REACHABLE',
      blast_radius: 1,
      worktree_path: dir,
      branch_name: 'nightproof/job-fc-1',
      pr_url: null,
      tirion_session_id: null,
      repro_hash: 'h'.repeat(64),
      stage_1_runs: 1,
      stage: 'STAGE_2_REPRO_RED',
      attempts: 0,
      error_message: null,
      updated_at: new Date().toISOString(),
    };
    db.upsertJob(job);

    const prevHeadless = process.env.NIGHTPROOF_HEADLESS_TIRION;
    process.env.NIGHTPROOF_HEADLESS_TIRION = '0';
    try {
      spawnMock.mockReturnValue({ status: 0, stdout: 'aaaabbbb\n', stderr: '' });
      const res = await runTirionSurgeon({
        db,
        fsm,
        spendLedger: spend,
        router,
        job,
        worktreePath: dir,
        porTestRelPath: 'nightproof.por.mjs',
        reproHash: 'h'.repeat(64),
        sessionStorePath: join(dir, 'sessions.json'),
        supervisorId: 'sup-fc',
        requireCompletedTirion: true,
      });
      expect(res.succeeded).toBe(false);
      expect(res.tirionCompleted).toBe(false);
      expect(res.reason).toContain('Fail-closed');
    } finally {
      if (prevHeadless === undefined) delete process.env.NIGHTPROOF_HEADLESS_TIRION;
      else process.env.NIGHTPROOF_HEADLESS_TIRION = prevHeadless;
      db.close();
    }
  });
});
