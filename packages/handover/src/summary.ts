import type {
  ApprovalGateRow,
  CveJobRow,
  NightProofDb,
  ProofReceiptRow,
  ShiftRunRow,
  VortexAuditRow,
} from '@nightproof/core';

export interface NightWatchHandover {
  generatedAt: string;
  shift: ShiftRunRow | null;
  funnel: {
    totalAlerts: number;
    unreachableSilenced: number;
    reachableOrEscalated: number;
    draftPrsReady: number;
    quarantinedCount: number;
  };
  greenPrs: Array<{
    jobId: string;
    repo: string;
    cveId: string;
    packageName: string;
    cvss: number;
    prUrl: string | null;
    branchName: string | null;
    receiptIds: string[];
    approvalStatus: string;
  }>;
  hallOfShame: Array<{
    jobId: string;
    repo: string;
    cveId: string;
    packageName: string;
    reason: string;
    vortexFindings: number;
    updatedAt: string;
  }>;
  vortexBlockedCount: number;
  receiptCount: number;
}

/**
 * Compute the 07:00 AM Night Watch Handover directly from live SQLite WAL state
 * (including Honest Hall of Shame quarantined/blocked items).
 */
export function buildNightWatchHandover(
  db: NightProofDb,
  shiftId?: string,
): NightWatchHandover {
  const shifts = db.listShiftRuns();
  const shift =
    (shiftId
      ? db.getShiftRun(shiftId)
      : shifts.find((s) => db.listJobs(s.shift_id).length > 0) ?? shifts[0]) ?? null;
  const jobs: CveJobRow[] = shiftId ? db.listJobs(shift?.shift_id) : db.listJobs();
  const receipts: ProofReceiptRow[] = db.listProofReceipts();
  const gates: ApprovalGateRow[] = db.listApprovalGates();
  const vortexAudits: VortexAuditRow[] = db.listVortexAudits();

  const receiptsByJob = new Map<string, string[]>();
  for (const r of receipts) {
    const arr = receiptsByJob.get(r.job_id) ?? [];
    arr.push(r.receipt_id);
    receiptsByJob.set(r.job_id, arr);
  }

  const gateByJob = new Map<string, ApprovalGateRow>();
  for (const g of gates) {
    gateByJob.set(g.job_id, g);
  }

  const auditsByJob = new Map<string, VortexAuditRow[]>();
  for (const a of vortexAudits) {
    const arr = auditsByJob.get(a.job_id) ?? [];
    arr.push(a);
    auditsByJob.set(a.job_id, arr);
  }

  const unreachableSilenced = jobs.filter((j) => j.reachability_status === 'UNREACHABLE').length;
  const reachableOrEscalated = jobs.length - unreachableSilenced;
  const prJobs = jobs.filter((j) => j.stage === 'STAGE_5A_PR_WAITING');
  const quarantinedJobs = jobs.filter((j) => j.stage === 'STAGE_5B_QUARANTINED');

  const greenPrs = prJobs.map((j) => ({
    jobId: j.job_id,
    repo: j.repo,
    cveId: j.cve_id,
    packageName: j.package,
    cvss: j.cvss,
    prUrl: j.pr_url,
    branchName: j.branch_name,
    receiptIds: receiptsByJob.get(j.job_id) ?? [],
    approvalStatus: gateByJob.get(j.job_id)?.status ?? 'waiting',
  }));

  const hallOfShame = quarantinedJobs.map((j) => {
    const jobAudits = auditsByJob.get(j.job_id) ?? [];
    const findings = jobAudits.filter((a) => a.severity === 'CRITICAL' || a.severity === 'MAJOR').length;
    return {
      jobId: j.job_id,
      repo: j.repo,
      cveId: j.cve_id,
      packageName: j.package,
      reason: j.error_message ?? 'Quarantined by Gatekeeper/Saga rollback',
      vortexFindings: findings,
      updatedAt: j.updated_at,
    };
  });

  const vortexBlockedCount = vortexAudits.filter(
    (a) => a.severity === 'CRITICAL' || a.severity === 'MAJOR',
  ).length;

  return {
    generatedAt: new Date().toISOString(),
    shift,
    funnel: {
      totalAlerts: jobs.length,
      unreachableSilenced,
      reachableOrEscalated,
      draftPrsReady: prJobs.length,
      quarantinedCount: quarantinedJobs.length,
    },
    greenPrs,
    hallOfShame,
    vortexBlockedCount,
    receiptCount: receipts.length,
  };
}
