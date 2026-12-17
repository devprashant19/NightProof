import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ort from 'onnxruntime-node';

export interface PriorityFeatures {
  epssProb: number;
  epssPercentile: number;
  cveAgeYears: number;
  cvssBase: number;
  hasOsvAdvisory: number;
  cweCount: number;
  openssfScore: number;
  dependentLogCount: number;
}

export interface BreakageFeatures {
  severityScore: number;
  introMajor: number;
  rangeCount: number;
  affectedPkgCount: number;
  cweCount: number;
  refLogCount: number;
  hasFixRef: number;
  isNpm: number;
  summaryLogLen: number;
}

export interface FeatureAttribution {
  feature: string;
  weight: number;
  value: number;
}

export interface PriorityPrediction {
  rawScore: number;
  calibratedProb: number;
  priorityScore: number;
  latencyMs: number;
  topDrivers: FeatureAttribution[];
}

export interface BreakagePrediction {
  breakingProbability: number;
  recommendTaskTree: boolean;
  estimatedLocDelta: number;
  latencyMs: number;
  topDrivers: FeatureAttribution[];
}

export interface EvalReportShape {
  priorityModel: {
    metrics: { rocAuc: number; prAuc: number; brierScore: number; ece: number; onnxParityMaxDiff: number };
    totalRecords: number;
    osvCorpusAdvisories: number;
    cisaKevCatalogSize: number;
    trainRows: number;
    heldOutTestRows: number;
    featureNames: string[];
    featureImportances: Record<string, number>;
    calibrationLut: { xThresholds: number[]; yThresholds: number[] };
    reliabilityCurve: Array<{
      binLow: number;
      binHigh: number;
      count: number;
      meanPredicted: number;
      empiricalRate: number;
    }>;
  };
  breakageModel: {
    metrics: { rocAuc: number; prAuc: number; brierScore: number; onnxParityMaxDiff: number };
    totalRecords: number;
    trainRows: number;
    heldOutTestRows: number;
    heldOutBreakingRate: number;
    featureNames: string[];
    featureImportances: Record<string, number>;
  };
}

function interpolateIsotonic(
  x: number,
  xThresholds: ReadonlyArray<number>,
  yThresholds: ReadonlyArray<number>,
): number {
  if (xThresholds.length === 0 || xThresholds.length !== yThresholds.length) return x;
  if (x <= xThresholds[0]!) return yThresholds[0]!;
  const last = xThresholds.length - 1;
  if (x >= xThresholds[last]!) return yThresholds[last]!;

  for (let i = 0; i < last; i += 1) {
    const x0 = xThresholds[i]!;
    const x1 = xThresholds[i + 1]!;
    if (x >= x0 && x <= x1) {
      if (x1 === x0) return yThresholds[i]!;
      const t = (x - x0) / (x1 - x0);
      return yThresholds[i]! + t * (yThresholds[i + 1]! - yThresholds[i]!);
    }
  }
  return x;
}

function extractBinaryProb(outputs: Record<string, ort.Tensor>): number {
  const probTensor = outputs.probabilities ?? outputs.output_probability ?? Object.values(outputs)[1];
  if (!probTensor) return 0;
  const data = probTensor.data as Float32Array | number[];
  return Number(data[1] ?? data[0] ?? 0);
}

/**
 * Deterministic Node.js ONNX Runtime engine for NightProof's calibrated
 * ExploitabilityPriorityModel and MigrationBreakagePredictor (F42).
 */
export class NightProofMlEngine {
  private constructor(
    private readonly prioritySession: ort.InferenceSession,
    private readonly breakageSession: ort.InferenceSession,
    readonly evalReport: EvalReportShape,
  ) {}

  static async load(mlDir: string): Promise<NightProofMlEngine> {
    const priPath = join(mlDir, 'exploitability_priority.onnx');
    const brkPath = join(mlDir, 'migration_breakage.onnx');
    const evalPath = join(mlDir, 'eval_report.json');
    if (!existsSync(priPath) || !existsSync(brkPath) || !existsSync(evalPath)) {
      throw new Error(`Missing trained ONNX model or eval_report.json under ${mlDir}`);
    }
    const evalReport = JSON.parse(readFileSync(evalPath, 'utf8')) as EvalReportShape;
    const [prioritySession, breakageSession] = await Promise.all([
      ort.InferenceSession.create(priPath, { executionProviders: ['cpu'] }),
      ort.InferenceSession.create(brkPath, { executionProviders: ['cpu'] }),
    ]);
    return new NightProofMlEngine(prioritySession, breakageSession, evalReport);
  }

  async predictPriority(f: PriorityFeatures): Promise<PriorityPrediction> {
    const started = performance.now();
    const vec = new Float32Array([
      f.epssProb,
      f.epssPercentile,
      f.cveAgeYears,
      f.cvssBase,
      f.hasOsvAdvisory,
      f.cweCount,
      f.openssfScore,
      f.dependentLogCount,
    ]);
    const inputName = this.prioritySession.inputNames[0] ?? 'float_input';
    const out = await this.prioritySession.run({
      [inputName]: new ort.Tensor('float32', vec, [1, 8]),
    });
    const rawScore = Number(extractBinaryProb(out).toFixed(6));
    const lut = this.evalReport.priorityModel.calibrationLut;
    const calibratedProb = Number(
      interpolateIsotonic(rawScore, lut.xThresholds, lut.yThresholds).toFixed(6),
    );
    const imp = this.evalReport.priorityModel.featureImportances;
    const valueMap: Record<string, number> = {
      epss_prob: f.epssProb,
      epss_percentile: f.epssPercentile,
      cve_age_years: f.cveAgeYears,
      cvss_base: f.cvssBase,
      has_osv_advisory: f.hasOsvAdvisory,
      cwe_count: f.cweCount,
      openssf_score: f.openssfScore,
      dependent_log_count: f.dependentLogCount,
    };
    const topDrivers = Object.entries(imp)
      .map(([feature, weight]) => ({ feature, weight, value: valueMap[feature] ?? 0 }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3);

    return {
      rawScore,
      calibratedProb,
      priorityScore: Number((calibratedProb * 100).toFixed(2)),
      latencyMs: Number((performance.now() - started).toFixed(3)),
      topDrivers,
    };
  }

  async predictBreakage(f: BreakageFeatures): Promise<BreakagePrediction> {
    const started = performance.now();
    const vec = new Float32Array([
      f.severityScore,
      f.introMajor,
      f.rangeCount,
      f.affectedPkgCount,
      f.cweCount,
      f.refLogCount,
      f.hasFixRef,
      f.isNpm,
      f.summaryLogLen,
    ]);
    const inputName = this.breakageSession.inputNames[0] ?? 'float_input';
    const out = await this.breakageSession.run({
      [inputName]: new ort.Tensor('float32', vec, [1, 9]),
    });
    const breakingProbability = Number(extractBinaryProb(out).toFixed(6));
    const recommendTaskTree = breakingProbability >= 0.45 || f.rangeCount >= 2;
    const estimatedLocDelta = Math.round(12 + breakingProbability * 140 + f.rangeCount * 10);

    const imp = this.evalReport.breakageModel.featureImportances;
    const valueMap: Record<string, number> = {
      severity_score: f.severityScore,
      intro_major: f.introMajor,
      range_count: f.rangeCount,
      affected_pkg_count: f.affectedPkgCount,
      cwe_count: f.cweCount,
      ref_count: f.refLogCount,
      has_fix_ref: f.hasFixRef,
      is_npm: f.isNpm,
      summary_log_len: f.summaryLogLen,
    };
    const topDrivers = Object.entries(imp)
      .map(([feature, weight]) => ({ feature, weight, value: valueMap[feature] ?? 0 }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3);

    return {
      breakingProbability,
      recommendTaskTree,
      estimatedLocDelta,
      latencyMs: Number((performance.now() - started).toFixed(3)),
      topDrivers,
    };
  }

  async close(): Promise<void> {
    await Promise.all([this.prioritySession.release(), this.breakageSession.release()]);
  }
}
