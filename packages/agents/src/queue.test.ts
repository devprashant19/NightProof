import { describe, expect, it } from 'vitest';
import type { CveJobRow } from '@nightproof/core';
import { deduplicateBatchByRepoPackage, FairCveQueue } from './queue.js';

function makeJob(overrides: Partial<CveJobRow>): CveJobRow {
  return {
    job_id: 'j-default',
    shift_id: 's1',
    repo: 'devprashant19/repo-a',
    cve_id: 'CVE-2025-0001',
    package: 'pkg',
    installed_version: '1.0.0',
    fixed_version: '1.0.1',
    cvss: 8.0,
    reachable: 1,
    reachability_status: 'REACHABLE',
    blast_radius: 10,
    stage: 'STAGE_1_MAPPED',
    worktree_path: null,
    branch_name: null,
    pr_url: null,
    tirion_session_id: null,
    repro_hash: null,
    stage_1_runs: 1,
    attempts: 0,
    error_message: null,
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('FairCveQueue', () => {
  it('interleaves repos fairly, caps exponential backoff, and dead-letters exhausted jobs', () => {
    const queue = new FairCveQueue({ maxAttemptsPerJob: 3, baseBackoffMs: 1000 });

    expect(queue.computeBackoffMs(0)).toBe(1000);
    expect(queue.computeBackoffMs(2)).toBe(4000);
    expect(queue.computeBackoffMs(10)).toBe(32000);

    const a1 = makeJob({ job_id: 'a1', repo: 'devprashant19/a', cvss: 9.0 });
    const a2 = makeJob({ job_id: 'a2', repo: 'devprashant19/a', cvss: 5.0 });
    const b1 = makeJob({ job_id: 'b1', repo: 'devprashant19/b', cvss: 7.5 });
    const vex = makeJob({ job_id: 'vex', reachability_status: 'UNREACHABLE', reachable: 0 });
    const dlq = makeJob({ job_id: 'dlq', attempts: 3 });

    const batch = queue.scheduleFairly([a2, b1, a1, vex, dlq]);
    expect(batch.active.map((j) => j.job_id)).toEqual(['a1', 'b1', 'a2']);
    expect(batch.deadLettered.map((j) => j.job_id)).toEqual(['dlq']);

    const c1 = makeJob({ job_id: 'c1', repo: 'devprashant19/a', package: 'axios', cve_id: 'CVE-2026-1' });
    const c2 = makeJob({ job_id: 'c2', repo: 'devprashant19/a', package: 'axios', cve_id: 'CVE-2026-2' });
    const dedup = deduplicateBatchByRepoPackage([c1, c2]);
    expect(dedup.primaryJobs.map((j) => j.job_id)).toEqual(['c1']);
    expect(dedup.siblingCvesByJob.get('c1')).toEqual(['CVE-2026-2']);

    const alreadyParked = makeJob({
      job_id: 'c0',
      repo: 'devprashant19/a',
      package: 'axios',
      stage: 'STAGE_5A_PR_WAITING',
    });
    expect(deduplicateBatchByRepoPackage([c1, c2], [alreadyParked]).primaryJobs).toHaveLength(0);
  });
});
