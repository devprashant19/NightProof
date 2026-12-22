import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ShiftCommander } from '../packages/agents/dist/index.js';
import {
  issueAndRecordProofReceipts,
  publishDraftPrAndWaitNode,
  runIndependentGatekeeper,
  verifyProofLedgerFile,
} from '../packages/proof-kernel/dist/index.js';

async function runDrill() {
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

  // Seed a genuine bare remote + cloned TypeScript repo importing vulnerable ws@7.5.0
  execFileSync('git', ['init', '--bare', remoteGitDir], { stdio: 'pipe' });
  mkdirSync(repoDir, { recursive: true });
  execFileSync('git', ['init', '-b', 'main'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.email', 'drill@nightproof.local'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.name', 'NightProof Drill'], { cwd: repoDir, stdio: 'pipe' });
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
  execFileSync('git', ['add', '.'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['commit', '-m', 'chore: seed target repo'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['remote', 'add', 'origin', remoteGitDir], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['push', '-u', 'origin', 'main'], { cwd: repoDir, stdio: 'pipe' });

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

    // Begin Stage 2 -> isolated worktree + locked failing PoR test before starting Stage 3 surgery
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

  let commander;
  const prevLockMode = process.env.NIGHTPROOF_OFFLINE_LOCKFILE;
  const prevTirionBin = process.env.TIRION_BIN;
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  const prevSonarToken = process.env.SONAR_TOKEN;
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

    const readyToken = await new Promise((resolveReady, rejectReady) => {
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

    const [jobId, reproHash] = readyToken.split(':');

    // Execute real hard SIGKILL (kill -9) mid-Stage-3 after Stage 2 worktree + lock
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
    globalThis.fetch = async (urlInput) => {
      const u = String(urlInput);
      if (u.includes('api.osv.dev')) {
        return new Response(JSON.stringify({ vulns: [] }), { status: 200 });
      }
      if (u.includes('project_analyses/search')) {
        return new Response(
          JSON.stringify({ analyses: [{ key: 'AYxDrillAnalysis01', revision: 'drill' }] }),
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

    // Override router.complete so drill stays deterministic offline without hitting external LLMs
    commander.router.complete = async () => ({
      text: 'Verified lockfile upgrade ws 7.5.0 -> 8.18.0 with zero weakened assertions. VERDICT: APPROVE',
      provider: 'groq-drill',
      model: 'llama-3.3-70b-versatile',
      promptTokens: 42,
      completionTokens: 18,
      usdCost: 0.0001,
      attempts: 1,
    });

    const recovery = await commander.recoverCrashedWorker();
    const jobAfterRecovery = commander.db.getJob(jobId);

    // Resume interrupted job without repeating STAGE_1_MAPPED -> complete Stage 3 + Stage 4 + PR push
    const surge = await commander.processReachableJob(jobAfterRecovery, repoDir);
    if (!surge.patched) {
      const quarantinedJob = commander.db.getJob(jobId);
      throw new Error(`Stage 3 resume did not patch job cleanly: ${quarantinedJob?.error_message ?? 'unknown'}`);
    }
    const refreshed = commander.db.getJob(jobId);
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
      surgeonMeta: {
        tirionSessionId: surge.tirionSessionId,
        tirionCompleted: surge.tirionCompleted,
        tirionProvider: surge.tirionProvider,
        tirionModel: surge.tirionModel,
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
        })
      : null;

    const branchName = refreshed.branch_name ?? `nightproof/${jobId}`;
    // Push verified branch to our local bare remote and park Wait Node without external gh call
    execFileSync(
      'git',
      ['-C', surge.worktreePath, 'add', '-A', '--', '.', ':!node_modules'],
      { stdio: 'pipe' },
    );
    execFileSync(
      'git',
      ['-C', surge.worktreePath, 'commit', '-m', `fix(security): patch ${refreshed.cve_id} in ${refreshed.package}`],
      { stdio: 'pipe' },
    );
    execFileSync(
      'git',
      ['-C', surge.worktreePath, 'push', '-u', 'origin', branchName],
      { stdio: 'pipe' },
    );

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

    // Clean up temporary drill worktree so leaked worktrees === 0
    execFileSync('git', ['-C', repoDir, 'worktree', 'remove', '--force', surge.worktreePath], {
      stdio: 'pipe',
    });

    const remoteHeads = execFileSync('git', ['--git-dir', remoteGitDir, 'for-each-ref', '--format=%(refname:short)', 'refs/heads'], {
      encoding: 'utf8',
    })
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    const prBranches = remoteHeads.filter((b) => b.startsWith('nightproof/'));
    const ledgerCheck = verifyProofLedgerFile(ledgerPath);
    const jobFinal = commander.db.getJob(jobId);
    const shiftAfter = commander.db.getShiftRun('shift-sigkill-drill');
    const leakedWorktrees = existsSync(join(repoDir, '.worktrees', jobId));

    const passed =
      Boolean(jobAfterRecovery) &&
      jobAfterRecovery.stage === 'STAGE_2_REPRO_RED' &&
      jobFinal?.stage_1_runs === 1 &&
      jobFinal?.stage === 'STAGE_5A_PR_WAITING' &&
      commander.fsm.isStageCompleted(jobFinal, 'STAGE_1_MAPPED') &&
      recovery.sweptStaleSessions >= 1 &&
      recovery.reclaimedLeases >= 1 &&
      (shiftAfter?.recovered_count ?? 0) >= 1 &&
      Boolean(surge.patched) &&
      Boolean(audit.passed) &&
      ledgerCheck.valid &&
      ledgerCheck.totalEntries === 2 &&
      prBranches.length === 1 &&
      Boolean(waitRes?.gate.workflow_run_id) &&
      !leakedWorktrees;

    console.log(
      JSON.stringify(
        {
          verdict: passed ? 'PASS' : 'FAIL',
          killedPid: child.pid,
          jobId,
          vulnerability: 'CVE-2024-37890 (ws@7.5.0 -> 8.18.0)',
          stageAfterRecovery: jobAfterRecovery?.stage,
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
        },
        null,
        2,
      ),
    );

    if (!passed) process.exitCode = 1;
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
    commander?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

runDrill().catch((err) => {
  console.error(err);
  process.exit(1);
});
