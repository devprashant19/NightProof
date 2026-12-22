import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { atomicWriteJsonSync, executeSagaQuarantine, toRepoRelativePosix } from '@nightproof/core';
import {
  ShiftCommander,
  TIRION_41_STRATEGIES,
  deduplicateBatchByRepoPackage,
  forgeAndAdmitCodemod,
  runBreakingUpgradeTaskTree,
  type ShiftTargetRepo,
} from '@nightproof/agents';
import {
  issueAndRecordProofReceipts,
  learnFromNightShiftTrace,
  publishDraftPrIdempotent,
  runIndependentGatekeeper,
} from '@nightproof/proof-kernel';
import {
  buildNightWatchHandover,
  generateMorningVoiceBriefing,
  sendMorningHandoverDigest,
  writeNightWatchComicSvg,
} from '@nightproof/handover';

function loadDotEnv(rootDir: string): void {
  const envPath = join(rootDir, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  loadDotEnv(rootDir);

  const runsDir = process.env.NIGHTPROOF_RUNS_DIR
    ? resolve(process.env.NIGHTPROOF_RUNS_DIR)
    : resolve(rootDir, 'runs');
  const maxJobsToPatch = Number(process.env.NIGHTPROOF_MAX_JOBS ?? 4);
  const pushRemote = process.env.NIGHTPROOF_PUSH_PR === '1';
  const shiftId = process.env.NIGHTPROOF_SHIFT_ID ?? `shift-${new Date().toISOString().slice(0, 10)}`;

  const targets: ShiftTargetRepo[] = [
    { slug: 'devprashant19/express-typescript-starter', dir: resolve(rootDir, 'targets/express-typescript-starter') },
    { slug: 'devprashant19/fastify-typescript', dir: resolve(rootDir, 'targets/fastify-typescript') },
    { slug: 'devprashant19/lyricstify', dir: resolve(rootDir, 'targets/lyricstify') },
  ].filter((t) => existsSync(t.dir));

  const commander = await ShiftCommander.create({
    shiftId,
    dbPath: join(runsDir, 'nightproof.db'),
    snapshotDir: join(runsDir, 'snapshots'),
    sessionStorePath: join(runsDir, 'subagent-sessions.json'),
    mailboxPath: join(runsDir, 'mailbox.json'),
    memoryDbPath: join(runsDir, 'omega-memory.db'),
    dreamReceiptsPath: join(runsDir, 'dream-receipts.json'),
    vexDir: join(runsDir, 'vex'),
    forgeDir: join(runsDir, 'forged-tools'),
    jsonlPath: join(runsDir, `night-shift-${new Date().toISOString().slice(0, 10)}.jsonl`),
    textLogPath: join(runsDir, 'night-shift.log'),
    maxRunUsd: 8.0,
  });

  try {
    await commander.recoverCrashedWorker();

    const targetMap = new Map(targets.map((t) => [t.slug, t.dir]));
    const targetSummaries: Array<Record<string, unknown>> = [];

    for (const target of targets) {
      const scanRes = await commander.scanAndMapTarget(target, {
        runDebate: true,
        maxJobsPerRepo: 20,
      });
      const rawVexPath = typeof scanRes.vexPath === 'string' ? scanRes.vexPath : '';
      targetSummaries.push({ repo: target.slug, ...scanRes, vexPath: toRepoRelativePosix(rootDir, rawVexPath) });
    }

    const allJobs = commander.db.listJobs(shiftId);
    const { active } = commander.queue.scheduleFairly(allJobs);
    const { primaryJobs, siblingCvesByJob } = deduplicateBatchByRepoPackage(active, allJobs);
    const ledgerPath = join(runsDir, 'evidence', 'ledger.json');

    let patchedCount = 0;
    let quarantinedCount = 0;

    for (const job of primaryJobs.slice(0, maxJobsToPatch)) {
      const siblingCves = siblingCvesByJob.get(job.job_id) ?? [];
      if (siblingCves.length > 0) {
        commander.logger.log({
          shiftId,
          jobId: job.job_id,
          level: 'INFO',
          stage: job.stage,
          actor: 'ShiftCommander',
          message: `Coalesced ${siblingCves.length} sibling CVEs into single ${job.package} upgrade: ${siblingCves.join(', ')}`,
        });
      }
      const repoDir = targetMap.get(job.repo);
      if (!repoDir) continue;

      commander.logger.log({
        shiftId,
        jobId: job.job_id,
        level: 'INFO',
        stage: job.stage,
        actor: 'ShiftCommander',
        message: `Dispatching ${job.cve_id} (${job.package}@${job.installed_version}) in ${job.repo}`,
      });

      const fromMajor = job.installed_version.replace(/^[^\d]*/, '').split('.')[0];
      const toMajor = (job.fixed_version ?? '').replace(/^[^\d]*/, '').split('.')[0];
      if (toMajor && fromMajor !== toMajor) {
        await runBreakingUpgradeTaskTree({
          router: commander.router,
          jobId: job.job_id,
          repo: job.repo,
          cveId: job.cve_id,
          packageName: job.package,
          impactedModules: [repoDir],
        });
        forgeAndAdmitCodemod({
          db: commander.db,
          jobId: job.job_id,
          forgeDir: join(runsDir, 'forged-tools'),
          packageName: job.package,
          fromSymbol: `${job.package}_legacy`,
          toSymbol: `${job.package}_vNext`,
        });
      }

      const surge = await commander.processReachableJob(job, repoDir);
      if (!surge.patched) {
        quarantinedCount += 1;
        await learnFromNightShiftTrace({
          memory: commander.memory,
          skillsDraftDir: join(runsDir, 'learned-skills'),
          repo: job.repo,
          cveId: job.cve_id,
          packageName: job.package,
          failureTrace: `Quarantined ${job.cve_id} on ${job.package}`,
          heldOutCheckPassed: true,
        });
        continue;
      }

      const refreshed = commander.db.getJob(job.job_id) ?? job;
      const audit = await runIndependentGatekeeper({
        db: commander.db,
        fsm: commander.fsm,
        router: commander.router,
        job: refreshed,
        worktreePath: surge.worktreePath,
        porTestRelPath: surge.porTestRelPath,
        reproHash: refreshed.repro_hash ?? '',
        surgeonLineage: 'gemini-tirion-surgeon',
        gatekeeperLineage: 'groq-independent-gatekeeper',
        scanWorktreeWithSonar: Boolean(process.env.SONAR_TOKEN) && process.env.NIGHTPROOF_RUN_SONAR_SCANNER !== '0',
        surgeonMeta: {
          tirionSessionId: surge.tirionSessionId,
          tirionCompleted: surge.tirionCompleted,
          tirionProvider: surge.tirionProvider,
          tirionModel: surge.tirionModel,
          baseCommitSha: surge.baseCommitSha,
          diffHash: surge.diffHash,
        },
      });

      if (!audit.passed) {
        quarantinedCount += 1;
        await runBreakingUpgradeTaskTree({
          router: commander.router,
          jobId: job.job_id,
          repo: job.repo,
          cveId: job.cve_id,
          packageName: job.package,
          impactedModules: [repoDir],
        });
        forgeAndAdmitCodemod({
          db: commander.db,
          jobId: job.job_id,
          forgeDir: join(runsDir, 'forged-tools'),
          packageName: job.package,
          fromSymbol: `${job.package}_legacy`,
          toSymbol: `${job.package}_vNext`,
        });
        executeSagaQuarantine(commander.db, commander.fsm, {
          jobId: job.job_id,
          repoDir,
          worktreePath: surge.worktreePath,
          branchName: refreshed.branch_name,
          reason: audit.reason,
          actor: 'GatekeeperVerifier',
        });
        commander.logger.log({
          shiftId,
          jobId: job.job_id,
          level: 'WARN',
          stage: 'STAGE_5B_QUARANTINED',
          actor: 'GatekeeperVerifier',
          message: audit.reason,
        });
        continue;
      }

      const receipts = issueAndRecordProofReceipts({
        db: commander.db,
        ledgerPath,
        jobId: job.job_id,
        repo: job.repo,
        cveId: job.cve_id,
        audit,
        surgeonId: 'tirion-surgeon',
        gatekeeperId: 'gatekeeper-verifier-groq',
      });

      await publishDraftPrIdempotent({
        effectDbPath: join(runsDir, 'side-effects.db'),
        db: commander.db,
        fsm: commander.fsm,
        job: commander.db.getJob(job.job_id) ?? refreshed,
        worktreePath: surge.worktreePath,
        branchName: refreshed.branch_name ?? `nightproof/${job.job_id}`,
        executionReceiptId: receipts.executionReceiptId,
        strongReceiptId: receipts.strongReceiptId,
        verifiedCommit: audit.worktreeHeadSha,
        pushRemote,
      });

      await commander.memory.rememberLesson({
        repo: job.repo,
        cveId: job.cve_id,
        content: `Verified upgrade ${job.package}@${job.installed_version}->${job.fixed_version ?? 'latest'} with receipts ${receipts.executionReceiptId}, ${receipts.strongReceiptId}`,
        importance: 0.9,
      });

      patchedCount += 1;
    }

    const dream = await commander.memory.runDreamConsolidation();
    const savings = commander.spendLedger.getSavingsSummary();

    commander.db.upsertShiftRun({
      shift_id: shiftId,
      started_at: commander.db.getShiftRun(shiftId)?.started_at ?? new Date().toISOString(),
      ended_at: new Date().toISOString(),
      status: 'completed',
      crash_count: commander.db.getShiftRun(shiftId)?.crash_count ?? 0,
      recovered_count: commander.db.getShiftRun(shiftId)?.recovered_count ?? 0,
      total_usd: savings.totalUsd,
      max_run_usd: savings.maxRunUsd,
      token_savings_pct: savings.savingsPct,
    });

    const handover = buildNightWatchHandover(commander.db, shiftId);
    writeNightWatchComicSvg(handover, join(runsDir, 'handover-comic.svg'));
    const tts = await generateMorningVoiceBriefing(handover, join(runsDir, 'handover-briefing.wav'));
    const webhook = await sendMorningHandoverDigest(handover);

    atomicWriteJsonSync(join(runsDir, 'cost-savings.json'), {
      shiftId,
      savings,
      strategiesActiveCount: 41,
      coreStrategies: TIRION_41_STRATEGIES,
    });

    atomicWriteJsonSync(join(runsDir, 'provenance.json'), {
      project: 'NightProof',
      shiftId,
      completedAt: new Date().toISOString(),
      targets: targetSummaries,
      patchedCount: handover.funnel.draftPrsReady,
      patchedInRunCount: patchedCount,
      quarantinedCount,
      dreamId: dream.dreamId,
      ttsProvider: tts.provider,
      webhook,
    });

    console.log(
      JSON.stringify(
        {
          shiftId,
          patchedCount,
          quarantinedCount,
          funnel: handover.funnel,
          savings,
          dreamId: dream.dreamId,
          ttsProvider: tts.provider,
        },
        null,
        2,
      ),
    );
  } finally {
    commander.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
