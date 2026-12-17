import { join } from 'node:path';
import { atomicWriteJsonSync, sha256Hex } from './atomic.js';
import type { CveJobRow, JobStage, NightProofDb } from './db.js';

const VALID_TRANSITIONS: Record<JobStage, ReadonlyArray<JobStage>> = {
  QUEUED: ['STAGE_1_MAPPED', 'STAGE_5B_QUARANTINED'],
  STAGE_1_MAPPED: ['STAGE_2_REPRO_RED', 'STAGE_5B_QUARANTINED'],
  STAGE_2_REPRO_RED: ['STAGE_3_TIRION_PATCHED', 'STAGE_5B_QUARANTINED'],
  STAGE_3_TIRION_PATCHED: ['STAGE_4_GATE_VERIFIED', 'STAGE_5B_QUARANTINED'],
  STAGE_4_GATE_VERIFIED: ['STAGE_5A_PR_WAITING', 'STAGE_5B_QUARANTINED'],
  STAGE_5A_PR_WAITING: [],
  STAGE_5B_QUARANTINED: [],
};

const STAGE_ORDER: Record<JobStage, number> = {
  QUEUED: 0,
  STAGE_1_MAPPED: 1,
  STAGE_2_REPRO_RED: 2,
  STAGE_3_TIRION_PATCHED: 3,
  STAGE_4_GATE_VERIFIED: 4,
  STAGE_5A_PR_WAITING: 5,
  STAGE_5B_QUARANTINED: 5,
};

/**
 * Derive a deterministic idempotency key for a (repo, cveId, package, installedVersion) job.
 */
export function buildJobIdempotencyKey(
  repo: string,
  cveId: string,
  pkg: string,
  installedVersion: string,
): string {
  const digest = sha256Hex(`${repo}|${cveId}|${pkg}|${installedVersion}`).slice(0, 16);
  const safeCve = cveId.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase();
  return `job-${safeCve}-${digest}`;
}

export class InvalidStageTransitionError extends Error {
  constructor(jobId: string, from: JobStage, to: JobStage) {
    super(`Invalid FSM transition for ${jobId}: ${from} -> ${to}`);
    this.name = 'InvalidStageTransitionError';
  }
}

/**
 * Durable 6-stage FSM checkpointer backed by SQLite WAL + POSIX atomic JSON snapshots.
 */
export class DurableFsmCheckpointer {
  constructor(
    private readonly db: NightProofDb,
    private readonly snapshotDir: string,
  ) {}

  getStageIndex(stage: JobStage): number {
    return STAGE_ORDER[stage];
  }

  /**
   * Returns true if the job has already reached or surpassed `targetStage`,
   * guaranteeing zero repeated work after SIGKILL recovery.
   */
  isStageCompleted(job: CveJobRow, targetStage: JobStage): boolean {
    return STAGE_ORDER[job.stage] >= STAGE_ORDER[targetStage];
  }

  transition(
    jobId: string,
    toStage: JobStage,
    patch: Partial<Omit<CveJobRow, 'job_id' | 'shift_id' | 'stage'>> = {},
    actor = 'commander',
  ): CveJobRow {
    return this.db.transaction(() => {
      const current = this.db.getJob(jobId);
      if (!current) {
        throw new Error(`Cannot transition missing job ${jobId}`);
      }
      if (current.stage === toStage) {
        return current;
      }
      const allowed = VALID_TRANSITIONS[current.stage];
      if (!allowed.includes(toStage)) {
        throw new InvalidStageTransitionError(jobId, current.stage, toStage);
      }

      const stage1Runs =
        toStage === 'STAGE_1_MAPPED'
          ? current.stage_1_runs + 1
          : current.stage_1_runs;

      const updated: CveJobRow = {
        ...current,
        ...patch,
        stage: toStage,
        stage_1_runs: stage1Runs,
        updated_at: new Date().toISOString(),
      };

      this.db.upsertJob(updated);
      this.db.appendAuditEvent({
        event_id: `evt-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        shift_id: updated.shift_id,
        job_id: updated.job_id,
        kind: 'FSM_TRANSITION',
        actor,
        payload: {
          from: current.stage,
          to: toStage,
          stage_1_runs: updated.stage_1_runs,
          attempts: updated.attempts,
        },
      });

      atomicWriteJsonSync(join(this.snapshotDir, `${updated.job_id}.json`), updated);
      return updated;
    });
  }
}
