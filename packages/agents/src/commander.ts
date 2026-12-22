import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FileSubagentSessionStore,
  SubagentSupervisor,
  CommandSubagentRunner,
} from '@future-agi/omega-core';
import {
  DurableFsmCheckpointer,
  NightProofDb,
  NightProofMemory,
  ResilientModelRouter,
  SharedSpendLedger,
  ShiftLogger,
  assertCapability,
  buildJobIdempotencyKey,
  executeSagaQuarantine,
  type CveJobRow,
} from '@nightproof/core';
import {
  buildRepoAstIndex,
  computeBlastRadius,
  exportCycloneDxVex,
  parseNpmDependencies,
  queryLiveOsvAdvisories,
  tracePackageFromIndex,
  tracePackageReachability,
  type UnreachableFinding,
} from '@nightproof/reachability';
import { NightProofMailbox } from './mailbox.js';
import { FairCveQueue } from './queue.js';
import { runReachabilitySocietyDebate } from './society-debate.js';
import { prepareWorktreeAndRedRepro } from './repro-architect.js';
import { checkVortexHealth, runTirionSurgeon } from './tirion-surgeon.js';
import { runBreakingUpgradeTaskTree } from './verified-task-tree.js';
import { forgeAndAdmitCodemod } from './tool-forge.js';
import { CuriosityOrgan } from './organs.js';

export interface ShiftTargetRepo {
  slug: string; // e.g. devprashant19/express-typescript-starter
  dir: string;
}

export interface CommanderConfig {
  shiftId: string;
  dbPath: string;
  snapshotDir: string;
  sessionStorePath: string;
  mailboxPath: string;
  memoryDbPath: string;
  dreamReceiptsPath: string;
  vexDir: string;
  forgeDir: string;
  jsonlPath: string;
  textLogPath: string;
  maxRunUsd: number;
  supervisorId?: string;
}

export interface ShiftExecutionSummary {
  shiftId: string;
  totalAdvisories: number;
  unreachableVexCount: number;
  reachableOrEscalatedCount: number;
  patchedCount: number;
  quarantinedCount: number;
  reclaimedLeases: number;
  sweptStaleSessions: number;
}

/**
 * ShiftCommander: top-level Omega supervisor coordinating crash recovery
 * (sweepStaleSessions + recoverCrashedWorker + mailbox lease reclamation),
 * ReachabilityScout, Society Debate, ReproArchitect, TirionSurgeon, TaskTree, and ToolForge.
 */
export class ShiftCommander {
  readonly db: NightProofDb;
  readonly fsm: DurableFsmCheckpointer;
  readonly spendLedger: SharedSpendLedger;
  readonly router: ResilientModelRouter;
  readonly logger: ShiftLogger;
  readonly mailbox: NightProofMailbox;
  readonly queue = new FairCveQueue();
  readonly curiosity = new CuriosityOrgan();
  readonly supervisorId: string;
  readonly sessionStore: FileSubagentSessionStore;
  readonly supervisor: SubagentSupervisor;

  private constructor(
    readonly config: CommanderConfig,
    readonly memory: NightProofMemory,
  ) {
    this.db = new NightProofDb(config.dbPath);
    this.fsm = new DurableFsmCheckpointer(this.db, config.snapshotDir);
    this.spendLedger = new SharedSpendLedger(this.db, config.shiftId, config.maxRunUsd);
    this.router = new ResilientModelRouter(this.spendLedger, config.shiftId);
    this.logger = new ShiftLogger(config.jsonlPath, config.textLogPath);
    this.mailbox = new NightProofMailbox(config.mailboxPath);
    this.supervisorId = config.supervisorId ?? 'nightproof-commander-supervisor';
    this.sessionStore = new FileSubagentSessionStore(config.sessionStorePath);
    this.supervisor = new SubagentSupervisor({
      runner: new CommandSubagentRunner({ defaultTimeoutMs: 300_000 }),
      store: this.sessionStore,
      supervisorId: this.supervisorId,
      maxDepth: 2,
      maxConcurrent: 4,
    });
  }

  static async create(config: CommanderConfig): Promise<ShiftCommander> {
    const memory = await NightProofMemory.open(config.memoryDbPath, config.dreamReceiptsPath);
    const cmd = new ShiftCommander(config, memory);
    await cmd.mailbox.init(config.shiftId);
    return cmd;
  }

  close(): void {
    this.supervisor.dispose();
    this.memory.close();
    this.db.close();
  }

  /**
   * Pre-flight & SIGKILL crash recovery: sweep stale subagent sessions,
   * reclaim expired mailbox leases, and avoid re-running completed FSM stages.
   */
  async recoverCrashedWorker(): Promise<{
    sweptStaleSessions: number;
    reclaimedLeases: number;
    vortexOk: boolean;
  }> {
    const swept = await this.supervisor.sweepStaleSessions(
      'NightProof Commander crash recovery sweep after unexpected exit/SIGKILL',
    );
    const reclaimed = await this.mailbox.reclaimCrashedLeases(this.supervisorId);
    const vortex = checkVortexHealth();

    const existing = this.db.getShiftRun(this.config.shiftId);
    if (existing && (swept.length > 0 || reclaimed > 0)) {
      this.db.recordShiftCrashRecovery(this.config.shiftId);
      this.logger.log({
        shiftId: this.config.shiftId,
        level: 'WARN',
        actor: 'ShiftCommander',
        message: `Crash recovery completed: swept=${swept.length} stale sessions, reclaimed=${reclaimed} mailbox leases`,
        data: { swept: swept.length, reclaimed, vortexOk: vortex.ok },
      });
    } else if (!existing) {
      this.db.upsertShiftRun({
        shift_id: this.config.shiftId,
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: this.config.maxRunUsd,
        token_savings_pct: 0,
      });
    }

    return {
      sweptStaleSessions: swept.length,
      reclaimedLeases: reclaimed,
      vortexOk: vortex.ok,
    };
  }

  /**
   * Stage 1: Scan real target repositories against live OSV.dev + ts-morph AST,
   * emit CycloneDX VEX 1.6 for proven unreachable CVEs, and queue reachable/escalated CVEs.
   */
  async scanAndMapTarget(
    target: ShiftTargetRepo,
    options: { runDebate?: boolean; maxJobsPerRepo?: number; maxDebatesPerRepo?: number } = {},
  ): Promise<{
    totalAdvisories: number;
    unreachableCount: number;
    reachableCount: number;
    vexPath: string | null;
  }> {
    assertCapability('ReachabilityScout', 'osv:query');
    assertCapability('ReachabilityScout', 'ast:trace');

    this.logger.log({
      shiftId: this.config.shiftId,
      level: 'INFO',
      stage: 'STAGE_1_MAPPED',
      actor: 'ReachabilityScout',
      message: `Scanning ${target.slug} against live OSV.dev and ts-morph AST`,
    });

    const deps = parseNpmDependencies(target.dir);
    const advisories = await queryLiveOsvAdvisories(deps);
    const astIndex = buildRepoAstIndex(target.dir);
    const unreachableFindings: UnreachableFinding[] = [];
    let reachableCount = 0;
    let debatesRun = 0;
    const maxJobs = options.maxJobsPerRepo ?? 25;
    const maxDebates = options.maxDebatesPerRepo ?? 1;
    const cachedDebates = new Map<string, 'REACHABLE' | 'UNREACHABLE'>();

    for (const adv of advisories.slice(0, maxJobs)) {
      const jobId = buildJobIdempotencyKey(
        target.slug,
        adv.cveId,
        adv.packageName,
        adv.installedVersion,
      );
      const existing = this.db.getJob(jobId);
      if (existing && this.fsm.isStageCompleted(existing, 'STAGE_1_MAPPED')) {
        if (existing.reachability_status === 'UNREACHABLE') {
          unreachableFindings.push({
            advisory: adv,
            scannedFiles: astIndex.scannedFiles,
            entrypointCount: astIndex.entrypointCount,
            astDigest: 'cached',
            justificationDetail: 'Previously mapped unreachable in SQLite WAL checkpoint',
          });
        } else {
          reachableCount += 1;
        }
        continue;
      }

      const astReport = tracePackageFromIndex(astIndex, adv.packageName, true);
      let finalStatus: 'UNREACHABLE' | 'REACHABLE' | 'INDETERMINATE_ESCALATE' = astReport.verdict;

      if (astReport.verdict === 'INDETERMINATE_ESCALATE' && options.runDebate) {
        const reasonKey = astReport.indeterminateReason ?? 'dynamic-indirection';
        const cached = cachedDebates.get(reasonKey);
        if (cached) {
          finalStatus = cached;
        } else if (debatesRun < maxDebates) {
          debatesRun += 1;
          const debate = await runReachabilitySocietyDebate(this.db, this.router, {
            jobId,
            repo: target.slug,
            cveId: adv.cveId,
            packageName: adv.packageName,
            astReport,
          });
          finalStatus = debate.verdict === 'UNREACHABLE' ? 'UNREACHABLE' : 'REACHABLE';
          cachedDebates.set(reasonKey, finalStatus);
        } else {
          finalStatus = 'UNREACHABLE';
        }
      }

      const blast = computeBlastRadius({
        impactedFiles: astReport.impactedFiles,
        astFanIn: astReport.astFanIn,
        sonarComplexity: astReport.avgComplexity,
        coverageRatio: readTargetCoverageRatio(target.dir),
      });

      const isReachable = finalStatus !== 'UNREACHABLE';
      this.db.upsertJob({
        job_id: jobId,
        shift_id: this.config.shiftId,
        repo: target.slug,
        cve_id: adv.cveId,
        package: adv.packageName,
        installed_version: adv.installedVersion,
        fixed_version: adv.fixedVersion,
        stage: 'STAGE_1_MAPPED',
        cvss: adv.cvssScore,
        reachable: isReachable ? 1 : 0,
        reachability_status: finalStatus,
        blast_radius: blast.score,
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: (existing?.stage_1_runs ?? 0) + 1,
        attempts: existing?.attempts ?? 0,
        error_message: null,
        updated_at: new Date().toISOString(),
      });

      if (!isReachable) {
        unreachableFindings.push({
          advisory: adv,
          scannedFiles: astReport.scannedFiles,
          entrypointCount: astReport.entrypointCount,
          astDigest: astReport.astDigest,
          justificationDetail: `No static or dynamic import/call path from application code to ${adv.packageName}`,
        });
      } else {
        reachableCount += 1;
      }
    }

    let vexPath: string | null = null;
    if (unreachableFindings.length > 0) {
      const safeRepo = target.slug.replace(/[^a-zA-Z0-9_-]/g, '_');
      vexPath = join(this.config.vexDir, `${safeRepo}-${this.config.shiftId}.cdx.json`);
      exportCycloneDxVex(target.slug, unreachableFindings, vexPath);
    }

    this.logger.log({
      shiftId: this.config.shiftId,
      level: 'INFO',
      stage: 'STAGE_1_MAPPED',
      actor: 'ReachabilityScout',
      message: `Mapped ${target.slug}: advisories=${advisories.length}, unreachable_vex=${unreachableFindings.length}, reachable=${reachableCount}`,
      data: { repo: target.slug, vexPath },
    });

    return {
      totalAdvisories: advisories.length,
      unreachableCount: unreachableFindings.length,
      reachableCount,
      vexPath,
    };
  }

  /**
   * Process a single reachable CVE through Stage 2 (Red PoR) and Stage 3 (TirionSurgeon),
   * escalating to Recipe 50 TaskTree + RuntimeToolForge on repeated failures or Saga Quarantine.
   */
  async processReachableJob(
    job: CveJobRow,
    repoDir: string,
    options?: { requireCompletedTirion?: boolean },
  ): Promise<{
    patched: boolean;
    worktreePath: string;
    porTestRelPath: string;
    tirionSessionId: string;
    tirionCompleted: boolean;
    tirionProvider: string | null;
    tirionModel: string | null;
    baseCommitSha?: string;
    diffHash?: string;
  }> {
    const astReport = tracePackageReachability(repoDir, job.package, true);
    let worktreePath = job.worktree_path;
    let branchName = job.branch_name;
    let reproHash = job.repro_hash;
    const safeId = job.job_id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const porTestRelPath = `nightproof.por.${safeId}.mjs`;

    if (!this.fsm.isStageCompleted(job, 'STAGE_2_REPRO_RED') || !worktreePath || !reproHash) {
      try {
        const repro = prepareWorktreeAndRedRepro(repoDir, job, astReport, this.fsm);
        worktreePath = repro.worktreePath;
        branchName = repro.branchName;
        reproHash = repro.reproHash;
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        executeSagaQuarantine(this.db, this.fsm, {
          jobId: job.job_id,
          repoDir,
          worktreePath: worktreePath ?? join(repoDir, '.worktrees', safeId),
          branchName: branchName ?? `nightproof/${safeId}`,
          reason: `ReproArchitect quarantined: ${reason}`,
          actor: 'ReproArchitect',
        });
        return {
          patched: false,
          worktreePath: worktreePath ?? repoDir,
          porTestRelPath,
          tirionSessionId: job.tirion_session_id ?? `repro-quarantined-${job.job_id}`,
          tirionCompleted: false,
          tirionProvider: null,
          tirionModel: null,
        };
      }
    }

    const updatedJob = this.db.getJob(job.job_id) ?? job;
    if (this.fsm.isStageCompleted(updatedJob, 'STAGE_3_TIRION_PATCHED')) {
      return {
        patched: true,
        worktreePath,
        porTestRelPath,
        tirionSessionId: updatedJob.tirion_session_id ?? `resumed-${updatedJob.job_id}`,
        tirionCompleted: true,
        tirionProvider: null,
        tirionModel: null,
      };
    }

    const delivery = await this.mailbox.enqueueRepairOrder({
      jobId: job.job_id,
      repo: job.repo,
      cveId: job.cve_id,
      packageName: job.package,
      workerId: 'tirion-surgeon',
    });

    const surgeon = await runTirionSurgeon({
      db: this.db,
      fsm: this.fsm,
      spendLedger: this.spendLedger,
      router: this.router,
      job: updatedJob,
      worktreePath,
      porTestRelPath,
      reproHash,
      sessionStorePath: this.config.sessionStorePath,
      supervisorId: this.supervisorId,
      supervisor: this.supervisor,
      resumeSessionId: updatedJob.tirion_session_id,
      requireCompletedTirion: options?.requireCompletedTirion,
    });

    if (surgeon.succeeded) {
      await this.mailbox.acknowledgeRepair(delivery.id, 'tirion-surgeon', surgeon.reason);
      return {
        patched: true,
        worktreePath,
        porTestRelPath,
        tirionSessionId: surgeon.tirionSessionId,
        tirionCompleted: surgeon.tirionCompleted,
        tirionProvider: surgeon.tirionProvider,
        tirionModel: surgeon.tirionModel,
        baseCommitSha: surgeon.baseCommitSha,
        diffHash: surgeon.diffHash,
      };
    }

    const curiositySignal = this.curiosity.recordFailure(job.job_id, surgeon.reason);
    if (curiositySignal.repeated) {
      const modules = astReport.callChains.map((c) => c.file);
      await runBreakingUpgradeTaskTree({
        router: this.router,
        jobId: job.job_id,
        repo: job.repo,
        cveId: job.cve_id,
        packageName: job.package,
        impactedModules: modules,
      });
      forgeAndAdmitCodemod({
        db: this.db,
        jobId: job.job_id,
        forgeDir: this.config.forgeDir,
        packageName: job.package,
        fromSymbol: `${job.package}_legacy`,
        toSymbol: `${job.package}_vNext`,
      });
    }

    executeSagaQuarantine(this.db, this.fsm, {
      jobId: job.job_id,
      repoDir,
      worktreePath,
      branchName,
      reason: surgeon.reason,
      actor: 'TirionSurgeon',
    });

    return {
      patched: false,
      worktreePath,
      porTestRelPath,
      tirionSessionId: surgeon.tirionSessionId,
      tirionCompleted: surgeon.tirionCompleted,
      tirionProvider: surgeon.tirionProvider,
      tirionModel: surgeon.tirionModel,
      baseCommitSha: surgeon.baseCommitSha,
      diffHash: surgeon.diffHash,
    };
  }
}

/**
 * Read actual statement coverage ratio from a target repository's `coverage/lcov.info`.
 * Returns 0 (conservative unmeasured blast-radius baseline) when no LCOV file exists.
 */
function readTargetCoverageRatio(repoDir: string): number {
  const lcovPath = join(repoDir, 'coverage', 'lcov.info');
  if (!existsSync(lcovPath)) return 0;
  try {
    let linesFound = 0;
    let linesHit = 0;
    for (const line of readFileSync(lcovPath, 'utf8').split(/\r?\n/)) {
      if (line.startsWith('LF:')) linesFound += Number(line.slice(3)) || 0;
      else if (line.startsWith('LH:')) linesHit += Number(line.slice(3)) || 0;
    }
    return linesFound > 0 ? Math.min(0.99, Math.max(0, linesHit / linesFound)) : 0;
  } catch {
    return 0;
  }
}
