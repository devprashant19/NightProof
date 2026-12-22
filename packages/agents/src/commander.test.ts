import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShiftCommander } from './commander.js';

const tempDirs: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('ShiftCommander', () => {
  it('initializes shift telemetry cleanly and sweeps stale sessions idempotently', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-cmd-test-'));
    tempDirs.push(dir);

    const commander = await ShiftCommander.create({
      shiftId: 'shift-cmd-1',
      dbPath: join(dir, 'nightproof.db'),
      snapshotDir: join(dir, 'snapshots'),
      sessionStorePath: join(dir, 'subagent-sessions.json'),
      mailboxPath: join(dir, 'mailbox.json'),
      memoryDbPath: join(dir, 'omega-memory.db'),
      dreamReceiptsPath: join(dir, 'dream-receipts.json'),
      vexDir: join(dir, 'vex'),
      forgeDir: join(dir, 'forged-tools'),
      jsonlPath: join(dir, 'shift.jsonl'),
      textLogPath: join(dir, 'shift.log'),
      maxRunUsd: 2.5,
    });

    try {
      const recovery = await commander.recoverCrashedWorker();
      expect(recovery.sweptStaleSessions).toBe(0);
      expect(recovery.reclaimedLeases).toBe(0);

      const shift = commander.db.getShiftRun('shift-cmd-1');
      expect(shift?.status).toBe('running');
      expect(shift?.max_run_usd).toBe(2.5);
    } finally {
      commander.close();
    }
  });

  it('maps live OSV advisories, emits CycloneDX VEX for unreachable packages, skips repeat Stage 1 scans, and patches reachable CVEs', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-cmd-flow-'));
    tempDirs.push(dir);

    const targetDir = join(dir, 'target-repo');
    mkdirSync(join(targetDir, 'coverage'), { recursive: true });
    writeFileSync(
      join(targetDir, 'package.json'),
      JSON.stringify({ name: 'sample-app', version: '1.0.0', dependencies: { ws: '^7.5.0', minimist: '^1.2.5' } }, null, 2) + '\n',
      'utf8',
    );
    writeFileSync(
      join(targetDir, 'package-lock.json'),
      JSON.stringify({
        name: 'sample-app',
        lockfileVersion: 3,
        packages: {
          '': { name: 'sample-app', dependencies: { ws: '^7.5.0', minimist: '^1.2.5' } },
          'node_modules/ws': { version: '7.5.0' },
          'node_modules/minimist': { version: '1.2.5' },
        },
      }, null, 2) + '\n',
      'utf8',
    );
    writeFileSync(join(targetDir, 'index.ts'), "import WebSocket from 'ws';\nexport { WebSocket };\n", 'utf8');
    writeFileSync(join(targetDir, 'coverage', 'lcov.info'), 'LF:20\nLH:16\n', 'utf8');
    execFileSync('git', ['init'], { cwd: targetDir, stdio: 'pipe' });
    execFileSync('git', ['config', 'user.email', 'test@nightproof.local'], { cwd: targetDir, stdio: 'pipe' });
    execFileSync('git', ['config', 'user.name', 'NightProof Test'], { cwd: targetDir, stdio: 'pipe' });
    execFileSync('git', ['add', '.'], { cwd: targetDir, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'chore: seed target'], { cwd: targetDir, stdio: 'pipe' });

    const origFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('querybatch')) {
        return new Response(
          JSON.stringify({
            results: [
              { vulns: [{ id: 'GHSA-ws-0001' }] },
              { vulns: [{ id: 'GHSA-min-0002' }] },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('GHSA-ws-0001')) {
        return new Response(
          JSON.stringify({
            id: 'GHSA-ws-0001',
            aliases: ['CVE-2026-50001'],
            summary: 'ws DoS vulnerability',
            affected: [
              {
                package: { name: 'ws', ecosystem: 'npm' },
                ranges: [{ type: 'SEMVER', events: [{ introduced: '7.0.0' }, { fixed: '8.18.0' }] }],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('GHSA-min-0002')) {
        return new Response(
          JSON.stringify({
            id: 'GHSA-min-0002',
            aliases: ['CVE-2026-50002'],
            summary: 'minimist prototype pollution',
            affected: [
              {
                package: { name: 'minimist', ecosystem: 'npm' },
                ranges: [{ type: 'SEMVER', events: [{ introduced: '1.0.0' }, { fixed: '1.2.8' }] }],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ vulns: [], data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const commander = await ShiftCommander.create({
      shiftId: 'shift-cmd-flow',
      dbPath: join(dir, 'nightproof.db'),
      snapshotDir: join(dir, 'snapshots'),
      sessionStorePath: join(dir, 'subagent-sessions.json'),
      mailboxPath: join(dir, 'mailbox.json'),
      memoryDbPath: join(dir, 'omega-memory.db'),
      dreamReceiptsPath: join(dir, 'dream-receipts.json'),
      vexDir: join(dir, 'vex'),
      forgeDir: join(dir, 'forged-tools'),
      jsonlPath: join(dir, 'shift.jsonl'),
      textLogPath: join(dir, 'shift.log'),
      maxRunUsd: 5.0,
    });

    try {
      vi.spyOn(commander.router, 'complete').mockResolvedValue({
        text: '- Upgrade ws 7.5.0 -> 8.18.0',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        promptTokens: 0,
        completionTokens: 0,
        usdCost: 0,
        attempts: 1,
      });

      const firstScan = await commander.scanAndMapTarget(
        { slug: 'devprashant19/sample-app', dir: targetDir },
        { runDebate: false, maxJobsPerRepo: 10 },
      );
      expect(firstScan.totalAdvisories).toBe(2);
      expect(firstScan.unreachableCount).toBe(1);
      expect(firstScan.reachableCount).toBe(1);
      expect(firstScan.vexPath).toBeTruthy();
      expect(existsSync(firstScan.vexPath!)).toBe(true);

      // Re-scan verifies Stage 1 idempotency skip path
      const secondScan = await commander.scanAndMapTarget(
        { slug: 'devprashant19/sample-app', dir: targetDir },
        { runDebate: false, maxJobsPerRepo: 10 },
      );
      expect(secondScan.unreachableCount).toBe(1);
      expect(secondScan.reachableCount).toBe(1);

      const reachableJob = commander.db.listJobs('shift-cmd-flow').find((j) => j.reachable === 1)!;
      expect(reachableJob.stage_1_runs).toBe(1);

      const patched = await commander.processReachableJob(reachableJob, targetDir);
      expect(patched.patched).toBe(true);
      expect(commander.db.getJob(reachableJob.job_id)?.stage).toBe('STAGE_3_TIRION_PATCHED');

      // Second processReachableJob short-circuits cleanly on completed STAGE_3_TIRION_PATCHED
      const again = await commander.processReachableJob(commander.db.getJob(reachableJob.job_id)!, targetDir);
      expect(again.patched).toBe(true);

      // Repeated failure on another reachable job exercises task-tree decomposition, codemod forge, & saga quarantine
      const quarantineJob = {
        ...reachableJob,
        job_id: 'job-quarantine-1',
        cve_id: 'CVE-2026-QUAR',
        stage: 'STAGE_1_MAPPED' as const,
        fixed_version: null,
        tirion_session_id: null,
        worktree_path: null,
        branch_name: null,
      };
      commander.db.upsertJob(quarantineJob);
      vi.spyOn(commander.router, 'complete').mockResolvedValue({
        text: '- Impossible upgrade cycle\n- Cannot patch lockfile',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        promptTokens: 0,
        completionTokens: 0,
        usdCost: 0,
        attempts: 1,
      });

      const firstFail = await commander.processReachableJob(quarantineJob, targetDir);
      expect(firstFail.patched).toBe(false);
      expect(commander.db.getJob('job-quarantine-1')?.stage).toBe('STAGE_5B_QUARANTINED');

      // Second identical failure reason flips curiosity.recordFailure().repeated -> task tree + codemod forge
      const secondFailJob = {
        ...quarantineJob,
        job_id: 'job-quarantine-2',
        cve_id: 'CVE-2026-QUAR2',
      };
      commander.db.upsertJob(secondFailJob);
      const secondFail = await commander.processReachableJob(secondFailJob, targetDir);
      expect(secondFail.patched).toBe(false);

      // Baseline Red PoR test failure (exit 0 when vulnerable version absent from lockfile) quarantines cleanly
      const reproThrowJob = {
        ...reachableJob,
        job_id: 'job-repro-throw',
        cve_id: 'CVE-2026-BASELINE0',
        installed_version: '99.9.9',
        stage: 'STAGE_1_MAPPED' as const,
        tirion_session_id: null,
        worktree_path: null,
        branch_name: null,
        repro_hash: null,
      };
      commander.db.upsertJob(reproThrowJob);
      const reproFail = await commander.processReachableJob(reproThrowJob, targetDir);
      expect(reproFail.patched).toBe(false);
      expect(commander.db.getJob('job-repro-throw')?.stage).toBe('STAGE_5B_QUARANTINED');
    } finally {
      commander.close();
      globalThis.fetch = origFetch;
    }
  });
});
