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

/**
 * Coalesce multiple active CVEs touching the same (repo, package) so NightProof
 * opens at most one verified Draft PR per upgraded package while recording all
 * sibling CVEs fixed by that same upgrade.
 */
export function deduplicateBatchByRepoPackage(
  jobs: ReadonlyArray<CveJobRow>,
  existingJobs: ReadonlyArray<CveJobRow> = [],
): {
  primaryJobs: CveJobRow[];
  siblingCvesByJob: Map<string, string[]>;
} {
  const parkedKeys = new Set<string>();
  for (const prev of existingJobs) {
    if (prev.stage === 'STAGE_5A_PR_WAITING' || prev.stage === 'STAGE_5B_QUARANTINED') {
      parkedKeys.add(`${prev.repo}::${prev.package}`);
    }
  }

  const byKey = new Map<string, CveJobRow>();
  const siblingCvesByJob = new Map<string, string[]>();

  for (const job of jobs) {
    const key = `${job.repo}::${job.package}`;
    if (parkedKeys.has(key)) continue;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, job);
      siblingCvesByJob.set(job.job_id, []);
    } else {
      const siblings = siblingCvesByJob.get(existing.job_id) ?? [];
      if (!siblings.includes(job.cve_id)) siblings.push(job.cve_id);
      siblingCvesByJob.set(existing.job_id, siblings);
    }
  }

  return { primaryJobs: [...byKey.values()], siblingCvesByJob };
}
