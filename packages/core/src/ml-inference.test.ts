import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NightProofMlEngine } from './ml-inference.js';

describe('NightProofMlEngine (ONNX Runtime Inference)', () => {
  it('loads real trained LightGBM ONNX models and computes calibrated exploitability + breakage scores', async () => {
    const mlDir = resolve(process.cwd(), 'ml');
    const engine = await NightProofMlEngine.load(mlDir);
    try {
      expect(engine.evalReport.priorityModel.totalRecords).toBeGreaterThan(250_000);
      expect(engine.evalReport.priorityModel.metrics.rocAuc).toBeGreaterThan(0.85);

      const highRisk = await engine.predictPriority({
        epssProb: 0.91,
        epssPercentile: 0.99,
        cveAgeYears: 1,
        cvssBase: 9.8,
        hasOsvAdvisory: 1,
        cweCount: 2,
        openssfScore: 5.5,
        dependentLogCount: 6.2,
      });

      const lowRisk = await engine.predictPriority({
        epssProb: 0.001,
        epssPercentile: 0.08,
        cveAgeYears: 5,
        cvssBase: 3.7,
        hasOsvAdvisory: 0,
        cweCount: 0,
        openssfScore: 7.5,
        dependentLogCount: 1.5,
      });

      expect(highRisk.calibratedProb).toBeGreaterThan(lowRisk.calibratedProb);
      expect(highRisk.topDrivers).toHaveLength(3);
      expect(highRisk.latencyMs).toBeLessThan(1000);

      const brk = await engine.predictBreakage({
        severityScore: 9.5,
        introMajor: 1,
        rangeCount: 3,
        affectedPkgCount: 2,
        cweCount: 2,
        refLogCount: 2.1,
        hasFixRef: 1,
        isNpm: 1,
        summaryLogLen: 5.0,
      });
      expect(brk.breakingProbability).toBeGreaterThanOrEqual(0);
      expect(brk.breakingProbability).toBeLessThanOrEqual(1);
      expect(brk.recommendTaskTree).toBe(true);
      expect(brk.topDrivers).toHaveLength(3);
    } finally {
      await engine.close();
    }
  });
});
