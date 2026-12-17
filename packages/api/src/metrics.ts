import type { NightProofDb } from '@nightproof/core';

export interface MetricsSummary {
  totalJobs: number;
  unreachableCount: number;
  reachableCount: number;
  noiseReductionPct: number;
  draftPrCount: number;
  quarantinedCount: number;
  avgCvssReachable: number;
  avgCvssUnreachable: number;
  bySeverity: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  byRepo: Array<{
    repo: string;
    total: number;
    silenced: number;
    reachable: number;
    patched: number;
  }>;
  vortexAuditCount: number;
  receiptCount: number;
}

/**
 * Compute quantitative ROI, noise-reduction, and severity metrics from SQLite WAL.
 */
export function computeMetricsSummary(db: NightProofDb): MetricsSummary {
  const jobs = db.listJobs();
  const unreachable = jobs.filter((j) => j.reachability_status === 'UNREACHABLE');
  const reachable = jobs.filter((j) => j.reachability_status !== 'UNREACHABLE');
  const draftPrs = jobs.filter((j) => j.stage === 'STAGE_5A_PR_WAITING');
  const quarantined = jobs.filter((j) => j.stage === 'STAGE_5B_QUARANTINED');

  const avg = (arr: typeof jobs): number =>
    arr.length === 0
      ? 0
      : Number((arr.reduce((s, j) => s + j.cvss, 0) / arr.length).toFixed(2));

  const bySeverity = {
    critical: jobs.filter((j) => j.cvss >= 9.0).length,
    high: jobs.filter((j) => j.cvss >= 7.0 && j.cvss < 9.0).length,
    medium: jobs.filter((j) => j.cvss >= 4.0 && j.cvss < 7.0).length,
    low: jobs.filter((j) => j.cvss < 4.0).length,
  };

  const repoMap = new Map<
    string,
    { repo: string; total: number; silenced: number; reachable: number; patched: number }
  >();
  for (const j of jobs) {
    const cur = repoMap.get(j.repo) ?? {
      repo: j.repo,
      total: 0,
      silenced: 0,
      reachable: 0,
      patched: 0,
    };
    cur.total += 1;
    if (j.reachability_status === 'UNREACHABLE') cur.silenced += 1;
    else cur.reachable += 1;
    if (j.stage === 'STAGE_5A_PR_WAITING') cur.patched += 1;
    repoMap.set(j.repo, cur);
  }

  return {
    totalJobs: jobs.length,
    unreachableCount: unreachable.length,
    reachableCount: reachable.length,
    noiseReductionPct:
      jobs.length === 0 ? 0 : Number(((unreachable.length / jobs.length) * 100).toFixed(1)),
    draftPrCount: draftPrs.length,
    quarantinedCount: quarantined.length,
    avgCvssReachable: avg(reachable),
    avgCvssUnreachable: avg(unreachable),
    bySeverity,
    byRepo: [...repoMap.values()].sort((a, b) => a.repo.localeCompare(b.repo)),
    vortexAuditCount: db.listVortexAudits().length,
    receiptCount: db.listProofReceipts().length,
  };
}
