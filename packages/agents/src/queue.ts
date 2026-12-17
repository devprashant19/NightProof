import type { CveJobRow } from '@nightproof/core';

export interface FairQueueConfig {
  maxAttemptsPerJob: number;
  baseBackoffMs: number;
}

export interface ScheduledBatch {
  active: CveJobRow[];
  deadLettered: CveJobRow[];
}

/**
 * Multi-worker durable priority queue scoring jobs by CVSS * Reachability,
 * applying weighted round-robin per repository fairness, exponential backoff,
 * and Dead-Letter Queue (DLQ) segregation.
 */
export class FairCveQueue {
  private readonly cfg: FairQueueConfig;

  constructor(cfg: Partial<FairQueueConfig> = {}) {
    this.cfg = {
      maxAttemptsPerJob: cfg.maxAttemptsPerJob ?? 3,
      baseBackoffMs: cfg.baseBackoffMs ?? 1500,
    };
  }

  scorePriority(job: CveJobRow): number {
    const reachWeight =
      job.reachability_status === 'REACHABLE'
        ? 2.0
        : job.reachability_status === 'INDETERMINATE_ESCALATE'
          ? 1.5
          : 0.25;
    return Number((job.cvss * reachWeight + Math.min(job.blast_radius, 50) * 0.05).toFixed(2));
  }

  computeBackoffMs(attempts: number): number {
    const exp = Math.min(attempts, 5);
    return this.cfg.baseBackoffMs * Math.pow(2, exp);
  }

  /**
   * Interleave pending reachable/ambiguous jobs across repositories so one noisy
   * repository cannot starve others.
   */
  scheduleFairly(jobs: CveJobRow[]): ScheduledBatch {
    const deadLettered: CveJobRow[] = [];
    const byRepo = new Map<string, CveJobRow[]>();

    for (const job of jobs) {
      if (job.stage === 'STAGE_5A_PR_WAITING' || job.stage === 'STAGE_5B_QUARANTINED') {
        continue;
      }
      if (job.reachability_status === 'UNREACHABLE') {
        continue;
      }
      if (job.attempts >= this.cfg.maxAttemptsPerJob) {
        deadLettered.push(job);
        continue;
      }
      const list = byRepo.get(job.repo) ?? [];
      list.push(job);
      byRepo.set(job.repo, list);
    }

    for (const list of byRepo.values()) {
      list.sort((a, b) => this.scorePriority(b) - this.scorePriority(a));
    }

    const active: CveJobRow[] = [];
    const queues = [...byRepo.values()];
    let remaining = true;
    while (remaining) {
      remaining = false;
      for (const q of queues) {
        const next = q.shift();
        if (next) {
          active.push(next);
          remaining = true;
        }
      }
    }

    return { active, deadLettered };
  }
}
