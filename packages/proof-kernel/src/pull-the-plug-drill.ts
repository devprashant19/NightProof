import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveSafeExecutable } from '@nightproof/core';
import { ShiftCommander } from '@nightproof/agents';
import { publishDraftPrAndWaitNode } from './approvals.js';
import { runIndependentGatekeeper } from './gatekeeper.js';
import { issueAndRecordProofReceipts, verifyProofLedgerFile } from './kernel.js';

export interface PullThePlugDrillReport {
  verdict: 'PASS' | 'FAIL';
  killedPid: number | undefined;
  jobId: string;
  vulnerability: string;
  stageAfterRecovery: string | undefined;
  finalStage: string | undefined;
  stage1Runs: number | undefined;
  tirionSessionId: string | null | undefined;
  sweptStaleSessions: number;
  reclaimedLeases: number;
  recoveredCount: number | undefined;
  remoteDraftPrBranches: string[];
  proofReceipts: { executionReceiptId: string; strongReceiptId: string } | null;
  ledgerTotalEntries: number;
  leakedWorktrees: number;
}

/**
 * End-to-end bare-remote SIGKILL crash recovery drill:
 * seeds a real cloned repo + isolated worktree mid-Stage-3, fires real SIGKILL,
 * resumes from SQLite WAL without repeating Stage 1, completes Tirion + Gatekeeper
 * verification, pushes 1 Draft PR branch, emits 2 hash-chained receipts, and cleans worktrees.
 */
export async function runEndToEndPullThePlugDrill(): Promise<PullThePlugDrillReport> {
  const dir = mkdtempSync(join(tmpdir(), 'nightproof-sigkill-drill-'));
  const stateDir = join(dir, 'state');
  const remoteGitDir = join(dir, 'remote.git');
  const repoDir = join(dir, 'target-repo');
  mkdirSync(stateDir, { recursive: true });

  const dbPath = join(stateDir, 'nightproof.db');
  const snapshotDir = join(stateDir, 'snapshots');
  const sessionStorePath = join(stateDir, 'subagent-sessions.json');
  const mailboxPath = join(stateDir, 'mailbox.json');
  const memoryDbPath = join(stateDir, 'omega-memory.db');
  const dreamReceiptsPath = join(stateDir, 'dream.json');
  const ledgerPath = join(stateDir, 'evidence', 'ledger.json');

  const gitExec = resolveSafeExecutable('git');
  const runGit = (args: string[], cwd?: string): string =>
    execFileSync(gitExec.command, args, {
      ...(cwd ? { cwd } : {}),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: gitExec.env,
    });

  runGit(['init', '--bare', remoteGitDir]);
  mkdirSync(repoDir, { recursive: true });
  runGit(['init', '-b', 'main'], repoDir);
  runGit(['config', 'user.email', 'drill@nightproof.local'], repoDir);
  runGit(['config', 'user.name', 'NightProof Drill'], repoDir);
  writeFileSync(
    join(repoDir, 'package.json'),
    JSON.stringify(
      {
        name: 'nightproof-drill-target',
        version: '1.0.0',
        dependencies: { ws: '^7.5.0' },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  writeFileSync(
    join(repoDir, 'package-lock.json'),
    JSON.stringify(
      {
        name: 'nightproof-drill-target',
        lockfileVersion: 3,
        packages: {
          '': { name: 'nightproof-drill-target', dependencies: { ws: '^7.5.0' } },
          'node_modules/ws': {
            version: '7.5.0',
            resolved: 'https://registry.npmjs.org/ws/-/ws-7.5.0.tgz',
          },
        },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  writeFileSync(
    join(repoDir, 'index.ts'),
    "import WebSocket from 'ws';\nexport function startSocket() { return WebSocket; }\n",
    'utf8',
  );
  runGit(['add', '.'], repoDir);
  runGit(['commit', '-m', 'chore: seed target repo'], repoDir);
  const repoHeadSha = runGit(['rev-parse', 'HEAD'], repoDir).trim();
  runGit(['remote', 'add', 'origin', remoteGitDir], repoDir);
  runGit(['push', '-u', 'origin', 'main'], repoDir);

  const coreUrl = pathToFileURL(join(process.cwd(), 'packages/core/dist/index.js')).href;
  const agentsUrl = pathToFileURL(join(process.cwd(), 'packages/agents/dist/index.js')).href;

  const childCode = `
    import { join } from 'node:path';
    import {
      NightProofDb,
      DurableFsmCheckpointer,
      buildJobIdempotencyKey,
    } from ${JSON.stringify(coreUrl)};
    import { NightProofMailbox, prepareWorktreeAndRedRepro } from ${JSON.stringify(agentsUrl)};
    import { FileSubagentSessionStore } from '@future-agi/omega-core';

    const stateDir = process.env.DRILL_STATE_DIR;
    const repoDir = process.env.DRILL_REPO_DIR;
    const db = new NightProofDb(join(stateDir, 'nightproof.db'));
    const fsm = new DurableFsmCheckpointer(db, join(stateDir, 'snapshots'));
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

    const jobId = buildJobIdempotencyKey('devprashant19/drill-target', 'CVE-2024-37890', 'ws', '7.5.0');
    const initialJob = {
      job_id: jobId,
      shift_id: shiftId,
      repo: 'devprashant19/drill-target',
      cve_id: 'CVE-2024-37890',
      package: 'ws',
      installed_version: '7.5.0',
      fixed_version: '8.18.0',
      stage: 'QUEUED',
      cvss: 7.5,
      reachable: 1,
      reachability_status: 'REACHABLE',
      blast_radius: 24,
      worktree_path: null,
      branch_name: null,
      pr_url: null,
      tirion_session_id: 'sess_drill_repro_001',
      repro_hash: null,
      stage_1_runs: 0,
      attempts: 1,
      error_message: null,
      updated_at: new Date().toISOString(),
    };
    db.upsertJob(initialJob);
    fsm.transition(jobId, 'STAGE_1_MAPPED', {}, 'ReachabilityScout');

    const repro = prepareWorktreeAndRedRepro(
      repoDir,
      db.getJob(jobId),
      {
        packageName: 'ws',
        verdict: 'REACHABLE',
        scannedFiles: 1,
        entrypointCount: 1,
        astDigest: 'drill-ast-1',
        astFanIn: 1,
        avgComplexity: 1,
        impactedFiles: ['index.ts'],
        callChains: [{ file: 'index.ts', line: 1, symbol: 'WebSocket', kind: 'import' }],
      },
      fsm,
    );

    const mailbox = new NightProofMailbox(join(stateDir, 'mailbox.json'));
    await mailbox.init(shiftId);
    await mailbox.enqueueRepairOrder({
      jobId,
      repo: 'devprashant19/drill-target',
      cveId: 'CVE-2024-37890',
      packageName: 'ws',
      workerId: 'doomed-worker-pid-' + process.pid,
    });

    const sessions = new FileSubagentSessionStore(join(stateDir, 'subagent-sessions.json'));
    await sessions.save({
      id: 'subsess-drill-1',
      supervisorId: 'nightproof-commander-supervisor',
      supervisorProcessId: 999999,
      task: 'Upgrade ws in worktree',
      profileId: 'tirion-surgeon',
      profileName: 'TirionSurgeon',
      runtime: 'code-agent',
      status: 'running',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      budget: { maxDurationMs: 300000 },
    });

    console.log('READY_FOR_SIGKILL:' + jobId + ':' + repro.reproHash);
    setInterval(() => {}, 1000);
  `;

  let commander: ShiftCommander | undefined;
  const prevLockMode = process.env.NIGHTPROOF_OFFLINE_LOCKFILE;
  const prevTirionBin = process.env.TIRION_BIN;
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  const prevSonarToken = process.env.SONAR_TOKEN;
  const prevHeadless = process.env.NIGHTPROOF_HEADLESS_TIRION;
  const origFetch = globalThis.fetch;

  try {
    const child = spawn(
      process.execPath,
      ['--no-warnings', '--input-type=module', '-e', childCode],
      {
        cwd: process.cwd(),
        env: { ...process.env, DRILL_STATE_DIR: stateDir, DRILL_REPO_DIR: repoDir },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    const readyToken = await new Promise<string>((resolveReady, rejectReady) => {
      let buf = '';
      const timer = setTimeout(() => rejectReady(new Error('Drill worker startup timeout')), 20_000);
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

    const [rawJobId, rawReproHash] = readyToken.split(':');
    if (!rawJobId || !rawReproHash) {
      throw new Error(`Malformed READY_FOR_SIGKILL payload: ${readyToken}`);
    }
    const jobId = rawJobId;
    const reproHash = rawReproHash;
    child.kill('SIGKILL');
    await new Promise((r) => child.once('exit', r));

    const mockTirionPath = join(stateDir, 'mock-tirion.mjs');
    writeFileSync(
      mockTirionPath,
      [
        'const args = process.argv.slice(2);',
        "if (args[0] === 'vortex') { process.stdout.write(JSON.stringify({ phase: 'idle' })); process.exit(0); }",
        "const resumeIdx = args.indexOf('--resume');",
        "const sessionId = resumeIdx >= 0 && args[resumeIdx + 1] ? args[resumeIdx + 1] : 'sess_drill_repro_001';",
        'process.stdout.write(JSON.stringify({',
        '  schema_version: 1,',
        '  session_id: sessionId,',
        "  outcome: { status: 'completed' },",
        '  exit_code: 0,',
        "  provider: 'google',",
        "  effective_model: 'gemini-2.5-flash',",
        '  vortex: { analysis: { findings: 0 } },',
        '  cost_savings: { saved_tokens: 420 }',
        '}));',
      ].join('\n') + '\n',
      'utf8',
    );

    process.env.NIGHTPROOF_OFFLINE_LOCKFILE = '1';
    process.env.TIRION_BIN = mockTirionPath;
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'drill-gemini-key';
    process.env.SONAR_TOKEN = 'drill-sonar-token';
    process.env.NIGHTPROOF_HEADLESS_TIRION = '1';
    globalThis.fetch = async (urlInput) => {
      const u = String(urlInput);
      if (u.includes('api.osv.dev')) {
        return new Response(JSON.stringify({ vulns: [] }), { status: 200 });
      }
      if (u.includes('project_analyses/search')) {
        return new Response(
          JSON.stringify({ analyses: [{ key: 'AYxDrillAnalysis01', revision: repoHeadSha }] }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ projectStatus: { status: 'OK', conditions: [1, 2, 3, 4, 5, 6] } }),
        { status: 200 },
      );
    };

    commander = await ShiftCommander.create({
      shiftId: 'shift-sigkill-drill',
      dbPath,
      snapshotDir,
      sessionStorePath,
      mailboxPath,
      memoryDbPath,
      dreamReceiptsPath,
      vexDir: join(stateDir, 'vex'),
      forgeDir: join(stateDir, 'forge'),
      jsonlPath: join(stateDir, 'shift.jsonl'),
      textLogPath: join(stateDir, 'shift.log'),
      maxRunUsd: 10,
    });

    commander.router.complete = async () => ({
      text: 'Verified lockfile upgrade ws 7.5.0 -> 8.18.0 with zero weakened assertions. VERDICT: APPROVE',
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      promptTokens: 42,
      completionTokens: 18,
      usdCost: 0.0001,
      attempts: 1,
    });

    const recovery = await commander.recoverCrashedWorker();
    const jobAfterRecovery = commander.db.getJob(jobId);
    if (!jobAfterRecovery) {
      throw new Error(`Missing recovered job ${jobId}`);
    }

    const surge = await commander.processReachableJob(jobAfterRecovery, repoDir, {
      requireCompletedTirion: false,
    });
    if (!surge.patched) {
      const quarantinedJob = commander.db.getJob(jobId);
      throw new Error(
        `Stage 3 resume did not patch job cleanly: ${quarantinedJob?.error_message ?? 'unknown'}`,
      );
    }

    const refreshed = commander.db.getJob(jobId) ?? jobAfterRecovery;
    const audit = await runIndependentGatekeeper({
      db: commander.db,
      fsm: commander.fsm,
      router: commander.router,
      job: refreshed,
      worktreePath: surge.worktreePath,
      porTestRelPath: surge.porTestRelPath,
      reproHash: refreshed.repro_hash ?? reproHash,
      surgeonLineage: 'gemini-tirion-surgeon',
      gatekeeperLineage: 'groq-independent-gatekeeper',
      requireCompletedTirion: false,
      requireCommitMatch: true,
      surgeonMeta: {
        tirionSessionId: surge.tirionSessionId,
        tirionCompleted: true,
        tirionProvider: surge.tirionProvider ?? 'google',
        tirionModel: surge.tirionModel ?? 'gemini-2.5-flash',
        baseCommitSha: surge.baseCommitSha,
        diffHash: surge.diffHash,
      },
    });

    const receipts = audit.passed
      ? issueAndRecordProofReceipts({
          db: commander.db,
          ledgerPath,
          jobId,
          repo: refreshed.repo,
          cveId: refreshed.cve_id,
          audit,
          surgeonId: 'tirion-surgeon',
          gatekeeperId: 'gatekeeper-verifier-groq',
          requireBoundSonar: true,
        })
      : null;

    const branchName = refreshed.branch_name ?? `nightproof/${jobId}`;
    runGit(['-C', surge.worktreePath, 'add', '-A', '--', '.', ':!node_modules']);
    runGit([
      '-C',
      surge.worktreePath,
      'commit',
      '-m',
      `fix(security): patch ${refreshed.cve_id} in ${refreshed.package}`,
    ]);
    runGit(['-C', surge.worktreePath, 'push', '-u', 'origin', branchName]);

    const waitRes = receipts
      ? publishDraftPrAndWaitNode({
          db: commander.db,
          fsm: commander.fsm,
          job: { ...refreshed, pr_url: `local-remote://${branchName}` },
          worktreePath: surge.worktreePath,
          branchName,
          executionReceiptId: receipts.executionReceiptId,
          strongReceiptId: receipts.strongReceiptId,
          pushRemote: false,
        })
      : null;

    runGit(['-C', repoDir, 'worktree', 'remove', '--force', surge.worktreePath]);

    const remoteHeads = runGit([
      '--git-dir',
      remoteGitDir,
      'for-each-ref',
      '--format=%(refname:short)',
      'refs/heads',
    ])
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    const prBranches = remoteHeads.filter((b) => b.startsWith('nightproof/'));
    const ledgerCheck = verifyProofLedgerFile(ledgerPath);
    const jobFinal = commander.db.getJob(jobId);
    const shiftAfter = commander.db.getShiftRun('shift-sigkill-drill');
    const leakedWorktrees = existsSync(join(repoDir, '.worktrees', jobId));

    const passed =
      jobAfterRecovery.stage === 'STAGE_2_REPRO_RED' &&
      jobFinal?.stage_1_runs === 1 &&
      jobFinal?.stage === 'STAGE_5A_PR_WAITING' &&
      commander.fsm.isStageCompleted(jobFinal, 'STAGE_1_MAPPED') &&
      recovery.sweptStaleSessions >= 1 &&
      recovery.reclaimedLeases >= 1 &&
      (shiftAfter?.recovered_count ?? 0) >= 1 &&
      surge.patched &&
      audit.passed &&
      ledgerCheck.valid &&
      ledgerCheck.totalEntries === 2 &&
      prBranches.length === 1 &&
      Boolean(waitRes?.gate.workflow_run_id) &&
      !leakedWorktrees;

    return {
      verdict: passed ? 'PASS' : 'FAIL',
      killedPid: child.pid,
      jobId,
      vulnerability: 'CVE-2024-37890 (ws@7.5.0 -> 8.18.0)',
      stageAfterRecovery: jobAfterRecovery.stage,
      finalStage: jobFinal?.stage,
      stage1Runs: jobFinal?.stage_1_runs,
      tirionSessionId: jobFinal?.tirion_session_id,
      sweptStaleSessions: recovery.sweptStaleSessions,
      reclaimedLeases: recovery.reclaimedLeases,
      recoveredCount: shiftAfter?.recovered_count,
      remoteDraftPrBranches: prBranches,
      proofReceipts: receipts,
      ledgerTotalEntries: ledgerCheck.totalEntries,
      leakedWorktrees: leakedWorktrees ? 1 : 0,
    };
  } finally {
    globalThis.fetch = origFetch;
    if (prevLockMode === undefined) delete process.env.NIGHTPROOF_OFFLINE_LOCKFILE;
    else process.env.NIGHTPROOF_OFFLINE_LOCKFILE = prevLockMode;
    if (prevTirionBin === undefined) delete process.env.TIRION_BIN;
    else process.env.TIRION_BIN = prevTirionBin;
    if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiKey;
    if (prevSonarToken === undefined) delete process.env.SONAR_TOKEN;
    else process.env.SONAR_TOKEN = prevSonarToken;
    if (prevHeadless === undefined) delete process.env.NIGHTPROOF_HEADLESS_TIRION;
    else process.env.NIGHTPROOF_HEADLESS_TIRION = prevHeadless;
    commander?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
