import type { NightProofDb } from './db.js';

export interface SpendAnomalyReport {
  anomalous: boolean;
  averageUsd: number;
  thresholdUsd: number;
  proposedUsd: number;
  sampleSize: number;
  reason: string;
}

/**
 * Detect abnormal single-job USD burn spikes relative to the shift's historical
 * moving average to halt runaway LLM retry loops before exhausting budgets.
 */
export function detectSpendAnomaly(
  db: NightProofDb,
  shiftId: string,
  proposedUsd: number,
  options: { multiplier?: number; minimumFloorUsd?: number } = {},
): SpendAnomalyReport {
  const multiplier = options.multiplier ?? 3.0;
  const minimumFloorUsd = options.minimumFloorUsd ?? 0.25;

  const row = db.db
    .prepare(
      'SELECT COUNT(*) AS cnt, COALESCE(AVG(usd_cost), 0) AS avg_usd FROM cost_ledger WHERE shift_id = ?',
    )
    .get(shiftId) as { cnt: number; avg_usd: number };

  const sampleSize = Number(row.cnt ?? 0);
  const averageUsd = Number(Number(row.avg_usd ?? 0).toFixed(6));
  const thresholdUsd = Number(Math.max(minimumFloorUsd, averageUsd * multiplier).toFixed(6));

  if (sampleSize < 2) {
    const exceedsBootstrap = proposedUsd > minimumFloorUsd * 2;
    return {
      anomalous: exceedsBootstrap,
      averageUsd,
      thresholdUsd: Number((minimumFloorUsd * 2).toFixed(6)),
      proposedUsd,
      sampleSize,
      reason: exceedsBootstrap
        ? `Bootstrap spend $${proposedUsd.toFixed(4)} exceeds safety ceiling $${(minimumFloorUsd * 2).toFixed(4)}`
        : 'Within bootstrap spend threshold',
    };
  }

  const anomalous = proposedUsd > thresholdUsd;
  return {
    anomalous,
    averageUsd,
    thresholdUsd,
    proposedUsd,
    sampleSize,
    reason: anomalous
      ? `Spend spike: $${proposedUsd.toFixed(4)} exceeds ${multiplier}x shift mean ($${thresholdUsd.toFixed(4)})`
      : `Within normal spend envelope ($${thresholdUsd.toFixed(4)})`,
  };
}
