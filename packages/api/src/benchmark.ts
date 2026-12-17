import type { NightProofDb } from '@nightproof/core';
import { computePrReadinessScore, type LedgerVerificationResult } from '@nightproof/proof-kernel';
import { computeMetricsSummary } from './metrics.js';

export interface BenchmarkScorecard {
  generatedAt: string;
  shiftId: string | null;
  noiseReductionPct: number;
  zeroRepeatRecoveryPct: number;
  costPerVerifiedPrUsd: number;
  avgPrReadinessScore: number;
  gateVerifiedRatePct: number;
  totalAlerts: number;
  silencedVexCount: number;
  verifiedDraftPrs: number;
  receiptCount: number;
  ledgerValid: boolean;
  totalUsd: number;
  tokenSavingsPct: number;
  crashCount: number;
  recoveredCount: number;
}

/**
 * Compute real measured NightProof benchmark KPIs from SQLite WAL state and ledger verification.
 */
export function computeBenchmarkScorecard(
  db: NightProofDb,
  ledger: Pick<LedgerVerificationResult, 'valid'>,
): BenchmarkScorecard {
  const summary = computeMetricsSummary(db);
  const shift = db.listShiftRuns()[0] ?? null;
  const jobs = db.listJobs();
  const receipts = db.listProofReceipts();
  const gates = db.listApprovalGates();

  const reachableJobs = jobs.filter((j) => j.reachability_status !== 'UNREACHABLE');
  const stage1OnceCount = jobs.filter((j) => j.stage_1_runs <= 1).length;
  const zeroRepeatRecoveryPct =
    jobs.length === 0 ? 100 : Number(((stage1OnceCount / jobs.length) * 100).toFixed(1));

  const gateVerifiedRatePct =
    reachableJobs.length === 0
      ? 100
      : Number(((summary.draftPrCount / reachableJobs.length) * 100).toFixed(1));

  const totalUsd = shift?.total_usd ?? 0;
  const costPerVerifiedPrUsd =
    summary.draftPrCount === 0
      ? 0
      : Number((totalUsd / summary.draftPrCount).toFixed(6));

  const waitingOrDoneJobs = jobs.filter((j) => j.stage === 'STAGE_5A_PR_WAITING');
  let readinessSum = 0;
  for (const job of waitingOrDoneJobs) {
    const gate = gates.find((g) => g.job_id === job.job_id);
    readinessSum += computePrReadinessScore(job, receipts, gate).score;
  }
  const avgPrReadinessScore =
    waitingOrDoneJobs.length === 0
      ? 0
      : Number((readinessSum / waitingOrDoneJobs.length).toFixed(1));

  return {
    generatedAt: new Date().toISOString(),
    shiftId: shift?.shift_id ?? null,
    noiseReductionPct: summary.noiseReductionPct,
    zeroRepeatRecoveryPct,
    costPerVerifiedPrUsd,
    avgPrReadinessScore,
    gateVerifiedRatePct,
    totalAlerts: summary.totalJobs,
    silencedVexCount: summary.unreachableCount,
    verifiedDraftPrs: summary.draftPrCount,
    receiptCount: summary.receiptCount,
    ledgerValid: ledger.valid,
    totalUsd,
    tokenSavingsPct: shift?.token_savings_pct ?? 0,
    crashCount: shift?.crash_count ?? 0,
    recoveredCount: shift?.recovered_count ?? 0,
  };
}

/**
 * Render OpenMetrics / Prometheus exposition text for Grafana & GCP Cloud Monitoring.
 */
export function renderPrometheusMetrics(scorecard: BenchmarkScorecard): string {
  const lines = [
    '# HELP nightproof_alerts_total Total CVE advisories scanned across repositories.',
    '# TYPE nightproof_alerts_total gauge',
    `nightproof_alerts_total ${scorecard.totalAlerts}`,
    '# HELP nightproof_vex_silenced_total Total unreachable CVEs silenced via CycloneDX VEX 1.6.',
    '# TYPE nightproof_vex_silenced_total gauge',
    `nightproof_vex_silenced_total ${scorecard.silencedVexCount}`,
    '# HELP nightproof_draft_prs_total Total verified Draft PR wait nodes.',
    '# TYPE nightproof_draft_prs_total gauge',
    `nightproof_draft_prs_total ${scorecard.verifiedDraftPrs}`,
    '# HELP nightproof_receipts_total Total cryptographic opr-* receipts recorded.',
    '# TYPE nightproof_receipts_total gauge',
    `nightproof_receipts_total ${scorecard.receiptCount}`,
    '# HELP nightproof_crashes_total Total SIGKILL crashes observed across overnight shifts.',
    '# TYPE nightproof_crashes_total counter',
    `nightproof_crashes_total ${scorecard.crashCount}`,
    '# HELP nightproof_recoveries_total Total clean worker lease and WAL crash recoveries.',
    '# TYPE nightproof_recoveries_total counter',
    `nightproof_recoveries_total ${scorecard.recoveredCount}`,
    '# HELP nightproof_shift_usd_total Cumulative USD spend on current shift.',
    '# TYPE nightproof_shift_usd_total gauge',
    `nightproof_shift_usd_total ${scorecard.totalUsd}`,
    '# HELP nightproof_token_savings_pct Percentage of prompt tokens pruned via AST VEX & caching.',
    '# TYPE nightproof_token_savings_pct gauge',
    `nightproof_token_savings_pct ${scorecard.tokenSavingsPct}`,
    '# HELP nightproof_zero_repeat_recovery_pct Percentage of jobs completing Stage 1 without repeats.',
    '# TYPE nightproof_zero_repeat_recovery_pct gauge',
    `nightproof_zero_repeat_recovery_pct ${scorecard.zeroRepeatRecoveryPct}`,
    '# HELP nightproof_pr_readiness_score Average Morning PR Readiness Score (0-100).',
    '# TYPE nightproof_pr_readiness_score gauge',
    `nightproof_pr_readiness_score ${scorecard.avgPrReadinessScore}`,
    '# HELP nightproof_ledger_valid Ledger hash-chain integrity check (1=valid, 0=invalid).',
    '# TYPE nightproof_ledger_valid gauge',
    `nightproof_ledger_valid ${scorecard.ledgerValid ? 1 : 0}`,
  ];
  return `${lines.join('\n')}\n`;
}
