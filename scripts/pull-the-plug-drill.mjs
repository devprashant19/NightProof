import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ShiftCommander } from '../packages/agents/dist/index.js';

async function runDrill() {
  const dir = mkdtempSync(join(tmpdir(), 'nightproof-sigkill-drill-'));
  const dbPath = join(dir, 'nightproof.db');
  const snapshotDir = join(dir, 'snapshots');
  const sessionStorePath = join(dir, 'subagent-sessions.json');
  const mailboxPath = join(dir, 'mailbox.json');
  const memoryDbPath = join(dir, 'omega-memory.db');
  const dreamReceiptsPath = join(dir, 'dream.json');

  const coreUrl = pathToFileURL(join(process.cwd(), 'packages/core/dist/index.js')).href;
  const agentsUrl = pathToFileURL(join(process.cwd(), 'packages/agents/dist/index.js')).href;

  const childCode = `
    import { join } from 'node:path';
    import {
      NightProofDb,
      DurableFsmCheckpointer,
      buildJobIdempotencyKey,
    } from ${JSON.stringify(coreUrl)};
    import { NightProofMailbox } from ${JSON.stringify(agentsUrl)};
    import { FileSubagentSessionStore } from '@future-agi/omega-core';

    const dir = process.env.DRILL_DIR;
    const db = new NightProofDb(join(dir, 'nightproof.db'));
    const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));
    const shiftId = 'shift-sigkill-drill';
    db.upsertShiftRun({
      shift_id: shiftId,
      started_at: new Date().toISOString(),
      status: 'running',
      crash_count: 0,
      recovered_count: 0,
      total_usd: 0,
      max_run_usd: 10,
      token_savings_pct: 0,
    });

    const jobId = buildJobIdempotencyKey('devprashant19/express-typescript-starter', 'CVE-2024-29041', 'express', '4.17.1');
    db.upsertJob({
      job_id: jobId,
      shift_id: shiftId,
      repo: 'devprashant19/express-typescript-starter',
      cve_id: 'CVE-2024-29041',
      package: 'express',
      installed_version: '4.17.1',
      fixed_version: '4.19.2',
      stage: 'QUEUED',
      cvss: 6.1,
      reachable: 1,
      reachability_status: 'REACHABLE',
      blast_radius: 24,
      worktree_path: null,
      branch_name: null,
      pr_url: null,
      tirion_session_id: 'tirion-sess-drill-001',
      repro_hash: 'sha256-locked-drill',
      stage_1_runs: 0,
      attempts: 1,
      error_message: null,
      updated_at: new Date().toISOString(),
    });

    fsm.transition(jobId, 'STAGE_1_MAPPED', {}, 'ReachabilityScout');
    fsm.transition(jobId, 'STAGE_2_REPRO_RED', {}, 'ReproArchitect');

    const mailbox = new NightProofMailbox(join(dir, 'mailbox.json'));
    await mailbox.init(shiftId);
    await mailbox.enqueueRepairOrder({
      jobId,
      repo: 'devprashant19/express-typescript-starter',
      cveId: 'CVE-2024-29041',
      packageName: 'express',
      workerId: 'doomed-worker-pid-' + process.pid,
    });

    const sessions = new FileSubagentSessionStore(join(dir, 'subagent-sessions.json'));
    await sessions.save({
      id: 'subsess-drill-1',
      supervisorId: 'nightproof-commander-supervisor',
      supervisorProcessId: 999999, // dead PID
      task: 'Upgrade express in worktree',
      profileId: 'tirion-surgeon',
      profileName: 'TirionSurgeon',
      runtime: 'code-agent',
      status: 'running',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      budget: { maxDurationMs: 300000 },
    });

    console.log('READY_FOR_SIGKILL:' + jobId);
    setInterval(() => {}, 1000);
  `;

  let commander;
  try {
    const child = spawn(
      process.execPath,
      ['--no-warnings', '--input-type=module', '-e', childCode],
      {
        cwd: process.cwd(),
        env: { ...process.env, DRILL_DIR: dir },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    const jobId = await new Promise((resolveReady, rejectReady) => {
      let buf = '';
      const timer = setTimeout(() => rejectReady(new Error('Drill worker startup timeout')), 15_000);
      child.stdout.on('data', (chunk) => {
        buf += chunk.toString();
        const m = buf.match(/READY_FOR_SIGKILL:([^\r\n]+)/);
        if (m?.[1]) {
          clearTimeout(timer);
          resolveReady(m[1].trim());
        }
      });
      child.stderr.on('data', (chunk) => {
        buf += chunk.toString();
      });
      child.on('exit', (code) => {
        clearTimeout(timer);
        rejectReady(new Error(`Worker exited unexpectedly with ${code}: ${buf}`));
      });
    });

    // Execute real hard SIGKILL (kill -9)
    child.kill('SIGKILL');
    await new Promise((r) => child.once('exit', r));

    commander = await ShiftCommander.create({
      shiftId: 'shift-sigkill-drill',
      dbPath,
      snapshotDir,
      sessionStorePath,
      mailboxPath,
      memoryDbPath,
      dreamReceiptsPath,
      vexDir: join(dir, 'vex'),
      forgeDir: join(dir, 'forge'),
      jsonlPath: join(dir, 'shift.jsonl'),
      textLogPath: join(dir, 'shift.log'),
      maxRunUsd: 10,
    });

    const recovery = await commander.recoverCrashedWorker();
    const jobAfter = commander.db.getJob(jobId);
    const shiftAfter = commander.db.getShiftRun('shift-sigkill-drill');

    const passed =
      Boolean(jobAfter) &&
      jobAfter.stage === 'STAGE_2_REPRO_RED' &&
      jobAfter.stage_1_runs === 1 &&
      commander.fsm.isStageCompleted(jobAfter, 'STAGE_1_MAPPED') &&
      recovery.sweptStaleSessions >= 1 &&
      recovery.reclaimedLeases >= 1 &&
      (shiftAfter?.recovered_count ?? 0) >= 1 &&
      !existsSync(join(dir, '.worktrees'));

    console.log(
      JSON.stringify(
        {
          verdict: passed ? 'PASS' : 'FAIL',
          killedPid: child.pid,
          jobId,
          stageAfterRecovery: jobAfter?.stage,
          stage1Runs: jobAfter?.stage_1_runs,
          tirionSessionId: jobAfter?.tirion_session_id,
          sweptStaleSessions: recovery.sweptStaleSessions,
          reclaimedLeases: recovery.reclaimedLeases,
          recoveredCount: shiftAfter?.recovered_count,
        },
        null,
        2,
      ),
    );

    if (!passed) process.exitCode = 1;
  } finally {
    commander?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

runDrill().catch((err) => {
  console.error(err);
  process.exit(1);
});
