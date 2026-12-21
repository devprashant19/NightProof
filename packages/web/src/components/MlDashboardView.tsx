'use client';

import { shortHash } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { CalibrationCurveChart } from '@/components/charts';
import { CountUp, ScoreRing, Spotlight } from '@/components/fx';

export interface DatasetManifestEntry {
  id: string;
  source: string;
  filename: string;
  bytes: number;
  sha256: string;
  packageCount?: number;
}

export interface FeatureAttribution {
  feature: string;
  weight: number;
  value: number;
}

export interface JobMlPredictionRow {
  jobId: string;
  cveId: string;
  repo: string;
  package: string;
  installedVersion: string;
  fixedVersion: string | null;
  cvss: number;
  reachable: boolean;
  priority: {
    calibratedProb: number;
    priorityScore: number;
    latencyMs: number;
    topDrivers: FeatureAttribution[];
  };
  breakage: {
    breakingProbability: number;
    recommendTaskTree: boolean;
    estimatedLocDelta: number;
    latencyMs: number;
    topDrivers: FeatureAttribution[];
  };
}

export interface EvalReportShape {
  priorityModel: {
    metrics: { rocAuc: number; prAuc: number; brierScore: number; ece: number; onnxParityMaxDiff: number };
    totalRecords: number;
    osvCorpusAdvisories: number;
    cisaKevCatalogSize: number;
    trainRows: number;
    heldOutTestRows: number;
    featureImportances: Record<string, number>;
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
    featureImportances: Record<string, number>;
  };
}

export interface AblationPayload {
  generatedAt: string;
  arms: Array<{
    arm: string;
    advisoriesScanned: number;
    vexSilenced: number;
    noiseReductionPct: number;
    cheatFixturesBlocked: number;
    cheatFixturesTotal: number;
    verifiedDraftPrs: number;
    repeatedWritesUnderKill: number;
    usdSpent: number;
    sonarGate: string;
  }>;
  repos: Array<{
    repo: string;
    depsCount: number;
    advisoriesScanned: number;
    vexSilenced: number;
    noiseReductionPct: number;
    reachableCves: number;
    downgradesPrevented: number;
    cheatBlocks: number;
    armCPass: boolean;
    durationMs: number;
  }>;
}

export interface MlPayload {
  available: boolean;
  manifestGeneratedAt: string | null;
  datasetsManifest: DatasetManifestEntry[];
  evalReport: EvalReportShape | null;
  jobPredictions: JobMlPredictionRow[];
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function MlDashboardView({
  data,
  ablation = null,
  error,
}: {
  data: MlPayload | null;
  ablation?: AblationPayload | null;
  error: string | null;
}) {
  const evalReport = data?.evalReport ?? null;

  return (
    <div>
      <PageHeader
        eyebrow="ONNX Runtime + Calibrated LightGBM"
        title="Big-Data ML Triage & Calibration"
        subtitle="Calibrated ExploitabilityPriorityModel and MigrationBreakagePredictor trained on 387,557 real CVEs (EPSS, OSV.dev, CISA KEV, deps.dev) with strict <=2024 train / 2025-2026 temporal holdout."
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data && !evalReport ? (
        <div className="mt-6">
          <EmptyBanner
            title="ONNX evaluation report not initialized"
            command="python ml/train_priority_model.py && python ml/train_breakage_model.py"
          />
        </div>
      ) : null}

      {data && evalReport ? (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Spotlight className="glass p-5 flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] text-[#7dd3fc]">PRIORITY ROC-AUC (HOLDOUT)</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#34f5a5]">
                  {evalReport.priorityModel.metrics.rocAuc.toFixed(4)}
                </p>
                <p className="mt-1 text-[11px] text-[#6f88a8]">
                  PR-AUC {evalReport.priorityModel.metrics.prAuc.toFixed(4)} ({evalReport.priorityModel.heldOutTestRows.toLocaleString()} CVEs)
                </p>
              </div>
              <ScoreRing
                value={Math.round(evalReport.priorityModel.metrics.rocAuc * 100)}
                size={68}
                stroke={6}
                label="AUC"
                tone="emerald"
              />
            </Spotlight>
            <Spotlight className="glass p-5">
              <p className="font-mono text-[11px] text-[#7dd3fc]">ISOTONIC CALIBRATION (ECE)</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-[#34f5a5]">
                {evalReport.priorityModel.metrics.ece.toFixed(5)}
              </p>
              <p className="mt-1 text-[11px] text-[#6f88a8]">
                Brier {evalReport.priorityModel.metrics.brierScore.toFixed(5)} | ONNX diff{' '}
                {evalReport.priorityModel.metrics.onnxParityMaxDiff.toExponential(1)}
              </p>
            </Spotlight>
            <Spotlight className="glass p-5">
              <p className="font-mono text-[11px] text-[#7dd3fc]">MIGRATION BREAKAGE ROC-AUC</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-[#eef6ff]">
                {evalReport.breakageModel.metrics.rocAuc.toFixed(4)}
              </p>
              <p className="mt-1 text-[11px] text-[#6f88a8]">
                PR-AUC {evalReport.breakageModel.metrics.prAuc.toFixed(4)} | Base rate{' '}
                {(evalReport.breakageModel.heldOutBreakingRate * 100).toFixed(1)}%
              </p>
            </Spotlight>
            <Spotlight className="glass p-5">
              <p className="font-mono text-[11px] text-[#7dd3fc]">EMPIRICAL CORPUS SCALE</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-[#38bdf8]">
                <CountUp value={evalReport.priorityModel.totalRecords} />
              </p>
              <p className="mt-1 text-[11px] text-[#6f88a8]">
                {evalReport.priorityModel.osvCorpusAdvisories.toLocaleString()} OSV |{' '}
                {evalReport.priorityModel.cisaKevCatalogSize.toLocaleString()} CISA KEV
              </p>
            </Spotlight>
          </div>

          <CalibrationCurveChart bins={evalReport.priorityModel.reliabilityCurve} />

          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Versioned Public Security Corpus Manifest
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Deterministic SHA-256 ingestion hashes verified prior to temporal splitting and ONNX export.
                </p>
              </div>
              {data.manifestGeneratedAt ? (
                <span className="font-mono text-[11px] text-slate-400">
                  Snapshot: {data.manifestGeneratedAt}
                </span>
              ) : null}
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                    <th className="py-2 pr-4">Dataset</th>
                    <th className="py-2 pr-4">Artifact</th>
                    <th className="py-2 pr-4">Size</th>
                    <th className="py-2 pr-4">SHA-256 Digest</th>
                    <th className="py-2">Upstream Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {data.datasetsManifest.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 pr-4 font-mono text-emerald-300">{entry.id}</td>
                      <td className="py-2.5 pr-4 font-mono text-slate-200">{entry.filename}</td>
                      <td className="py-2.5 pr-4 font-mono text-slate-300">{formatBytes(entry.bytes)}</td>
                      <td className="py-2.5 pr-4 font-mono text-slate-400">{shortHash(entry.sha256, 16)}</td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-400 truncate max-w-xs">
                        {entry.source}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                10-Bin Probability Calibration Curve (2025-2026 Holdout)
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Compares Isotonic-calibrated predicted risk against actual empirical CISA KEV exploitation per bin.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                      <th className="py-2 pr-3">Bin</th>
                      <th className="py-2 pr-3">Samples</th>
                      <th className="py-2 pr-3">Mean Pred</th>
                      <th className="py-2">Empirical KEV Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {evalReport.priorityModel.reliabilityCurve
                      .filter((b) => b.count > 0)
                      .map((bin) => (
                        <tr key={`${bin.binLow}-${bin.binHigh}`}>
                          <td className="py-2 pr-3 text-slate-300">
                            {bin.binLow.toFixed(1)}-{bin.binHigh.toFixed(1)}
                          </td>
                          <td className="py-2 pr-3 text-slate-400">{bin.count.toLocaleString()}</td>
                          <td className="py-2 pr-3 text-slate-200">{(bin.meanPredicted * 100).toFixed(2)}%</td>
                          <td className="py-2 text-emerald-400">{(bin.empiricalRate * 100).toFixed(2)}%</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                LightGBM Feature Importance Split Gain
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Real trained split contributions across exploitability triage and breaking-upgrade effort routing.
              </p>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
                  <p className="font-mono text-[11px] text-emerald-300 mb-2">EXPLOITABILITY PRIORITY</p>
                  <div className="space-y-1.5">
                    {Object.entries(evalReport.priorityModel.featureImportances).map(([feat, gain]) => (
                      <div key={feat} className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-slate-300">{feat}</span>
                        <span className="text-emerald-400">{gain}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
                  <p className="font-mono text-[11px] text-slate-200 mb-2">MIGRATION BREAKAGE</p>
                  <div className="space-y-1.5">
                    {Object.entries(evalReport.breakageModel.featureImportances).map(([feat, gain]) => (
                      <div key={feat} className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-slate-300">{feat}</span>
                        <span className="text-slate-100">{gain}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Live Per-CVE ONNX Scoring &amp; Top-3 Risk Drivers ({data.jobPredictions.length})
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Executed sub-millisecond in Node.js via onnxruntime-node; high breakage probability routes upgrades to Omega Verified Task Tree.
            </p>
            <div className="mt-4 space-y-3">
              {data.jobPredictions.length === 0 ? (
                <p className="text-xs text-slate-500">No CVE jobs queued yet in SQLite WAL.</p>
              ) : (
                data.jobPredictions.map((row) => (
                  <div key={row.jobId} className="p-4 rounded border border-slate-800 bg-[#090d16]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                        <span className="text-emerald-300 font-semibold">{row.cveId}</span>
                        <span className="text-slate-400">{row.package}@{row.installedVersion}</span>
                        <span className="text-slate-500">{row.repo}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                          PRIORITY {row.priority.priorityScore.toFixed(1)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                          P(breakage) {(row.breakage.breakingProbability * 100).toFixed(1)}%
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                          {row.breakage.recommendTaskTree ? 'ROUTE: TASK-TREE' : 'ROUTE: FAST-FIX'}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {row.priority.topDrivers.map((d) => (
                        <span
                          key={d.feature}
                          className="font-mono text-[11px] px-2 py-0.5 rounded border border-slate-800 bg-[#0c1322] text-slate-300"
                        >
                          {d.feature}={d.value.toFixed(2)} (w={d.weight.toFixed(3)})
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {ablation && (ablation.arms.length > 0 || ablation.repos.length > 0) ? (
            <section className="glass p-5 space-y-5">
              <div>
                <h2 className="text-sm font-semibold text-[#eef6ff]">
                  3-Arm Empirical Ablation &amp; Multi-Repo Held-Out Matrix
                </h2>
                <p className="mt-1 text-xs text-[#a9c0dc]">
                  Measured outcomes across raw audit (Arm-A), unguarded agent (Arm-B), and NightProof Full Crew (Arm-C) paired with per-repo OSV + AST evaluation.
                </p>
              </div>
              {ablation.arms.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3">Arm</th>
                        <th className="py-2 pr-3">VEX Cut</th>
                        <th className="py-2 pr-3">Cheat Blocks</th>
                        <th className="py-2 pr-3">Kill Repeats</th>
                        <th className="py-2 pr-3">USD</th>
                        <th className="py-2">Sonar Gate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {ablation.arms.map((a) => (
                        <tr key={a.arm}>
                          <td className="py-2 pr-3 text-[#7dd3fc]">{a.arm}</td>
                          <td className="py-2 pr-3 text-slate-200">
                            {a.vexSilenced}/{a.advisoriesScanned} ({a.noiseReductionPct}%)
                          </td>
                          <td className="py-2 pr-3 text-slate-200">
                            {a.cheatFixturesBlocked}/{a.cheatFixturesTotal}
                          </td>
                          <td className="py-2 pr-3 text-slate-200">{a.repeatedWritesUnderKill}</td>
                          <td className="py-2 pr-3 text-slate-300">${a.usdSpent.toFixed(4)}</td>
                          <td className="py-2 text-[#34f5a5]">{a.sonarGate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {ablation.repos.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3">Target / Package</th>
                        <th className="py-2 pr-3">Deps</th>
                        <th className="py-2 pr-3">OSV Hits</th>
                        <th className="py-2 pr-3">VEX Silenced</th>
                        <th className="py-2 pr-3">Reachable</th>
                        <th className="py-2">Downgrades Blocked</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {ablation.repos.map((r) => (
                        <tr key={r.repo}>
                          <td className="py-2 pr-3 text-slate-200">{r.repo}</td>
                          <td className="py-2 pr-3 text-slate-400">{r.depsCount}</td>
                          <td className="py-2 pr-3 text-slate-200">{r.advisoriesScanned}</td>
                          <td className="py-2 pr-3 text-[#34f5a5]">
                            {r.vexSilenced} ({r.noiseReductionPct}%)
                          </td>
                          <td className="py-2 pr-3 text-slate-200">{r.reachableCves}</td>
                          <td className="py-2 text-[#7dd3fc]">{r.downgradesPrevented}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
