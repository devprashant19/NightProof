import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  NightProofDb,
  NightProofMlEngine,
  buildOtelSpanReport,
  resolveSafeExecutable,
  type BreakagePrediction,
  type CveJobRow,
  type EvalReportShape,
  type NightProofOtelReport,
  type PriorityPrediction,
  type ShiftLogEntry,
} from '@nightproof/core';
import {
  simulateMultiNodeTenantCluster,
  validateOmegaSpecs,
  type MultiNodeScaleReport,
  type OmegaSpecAuditResult,
} from '@nightproof/agents';
import {
  fetchSonarQualityGateStatus,
  verifyProofLedgerFile,
  type LedgerVerificationResult,
} from '@nightproof/proof-kernel';
import { buildNightWatchHandover } from '@nightproof/handover';

export interface DatasetManifestEntry {
  id: string;
  source: string;
  filename: string;
  bytes: number;
  sha256: string;
  packageCount?: number;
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
  priority: PriorityPrediction;
  breakage: BreakagePrediction;
}

export type DataStateKind = 'LIVE' | 'RECORDED' | 'SIMULATED' | 'DEGRADED' | 'UNAVAILABLE';

export interface BackendContractMetadata {
  dataState: DataStateKind;
  deployedRevision: string | null;
  evidenceRevision: string | null;
  sourceTimestamp: string | null;
  lastSuccessfulRefresh: string;
  runId: string | null;
  environment: 'production' | 'fixture' | 'local-runtime';
  verifiedGateStatus: 'OK' | 'ERROR' | 'NONE' | 'UNKNOWN';
  proofReceipts: {
    valid: boolean;
    totalEntries: number;
    latestReceiptId: string | null;
  };
  failureInfo: {
    code: string;
    message: string;
  } | null;
}

const deployedRevCache = new Map<string, string | null>();

export function resolveDeployedRevision(rootDir: string): string | null {
  const envRev =
    process.env.NIGHTPROOF_GIT_SHA ??
    process.env.VERCEL_GIT_COMMIT_SHA ??
    process.env.GITHUB_SHA;
  if (envRev?.trim()) return envRev.trim().slice(0, 12);
  if (deployedRevCache.has(rootDir)) {
    return deployedRevCache.get(rootDir) ?? null;
  }
  let resolved: string | null = null;
  try {
    const gitExec = resolveSafeExecutable('git');
    const res = spawnSync(gitExec.command, ['-C', rootDir, 'rev-parse', '--short=12', 'HEAD'], {
      encoding: 'utf8',
      timeout: 3000,
      env: gitExec.env,
    });
    if (res.status === 0 && res.stdout.trim()) {
      resolved = res.stdout.trim();
    }
  } catch {
    resolved = null;
  }
  deployedRevCache.set(rootDir, resolved);
  return resolved;
}

export function buildBackendContractMetadata(params: {
  rootDir: string;
  runsDir: string;
  db: NightProofDb;
  sonarGate?: { status: 'OK' | 'ERROR' | 'NONE'; details?: string };
  ledger?: LedgerVerificationResult;
  simulated?: boolean;
}): BackendContractMetadata {
  const ledger = params.ledger ?? verifyProofLedgerFile(join(params.runsDir, 'evidence', 'ledger.json'));
  const provenance = readJsonSafe<{ gitCommit?: string; generatedAt?: string } | null>(
    join(params.runsDir, 'provenance.json'),
    null,
  );
  const ledgerJson = readJsonSafe<{ entries?: Array<{ receiptId?: string; createdAt?: string }> } | null>(
    join(params.runsDir, 'evidence', 'ledger.json'),
    null,
  );
  const latestEntry = ledgerJson?.entries?.[ledgerJson.entries.length - 1];
  const handover = buildNightWatchHandover(params.db);
  const shiftLog = readLatestShiftLogEntries(params.runsDir, 5);
  const latestLogTs = shiftLog.entries[shiftLog.entries.length - 1]?.ts ?? null;
  const hasShift = Boolean(handover.shift?.shift_id) || params.db.listJobs().length > 0;
  const gateStatus = params.sonarGate?.status ?? 'UNKNOWN';

  let dataState: DataStateKind;
  if (params.simulated) {
    dataState = 'SIMULATED';
  } else if (!hasShift && ledger.totalEntries === 0 && shiftLog.totalEvents === 0) {
    dataState = 'UNAVAILABLE';
  } else if (!hasShift && (ledger.totalEntries > 0 || shiftLog.totalEvents > 0)) {
    dataState = 'RECORDED';
  } else if (!ledger.valid || gateStatus === 'ERROR' || gateStatus === 'NONE') {
    dataState = 'DEGRADED';
  } else {
    dataState = 'LIVE';
  }

  let failureInfo: BackendContractMetadata['failureInfo'] = null;
  if (!ledger.valid && (ledger.totalEntries > 0 || hasShift)) {
    failureInfo = {
      code: ledger.totalEntries > 0 ? 'LEDGER_VERIFICATION_FAILED' : 'LEDGER_UNINITIALIZED',
      message: ledger.reason,
    };
  } else if (gateStatus === 'ERROR' || gateStatus === 'NONE') {
    failureInfo = {
      code: gateStatus === 'ERROR' ? 'SONAR_GATE_ERROR' : 'SONAR_GATE_UNVERIFIED',
      message: params.sonarGate?.details ?? `Sonar gate=${gateStatus}`,
    };
  }

  const environment: BackendContractMetadata['environment'] = process.env.VITEST
    ? 'fixture'
    : params.runsDir.includes('/var/lib/nightproof') || process.env.NODE_ENV === 'production'
      ? 'production'
      : 'local-runtime';

  return {
    dataState,
    deployedRevision: resolveDeployedRevision(params.rootDir),
    evidenceRevision: provenance?.gitCommit ?? null,
    sourceTimestamp:
      latestLogTs ??
      latestEntry?.createdAt ??
      handover.shift?.started_at ??
      provenance?.generatedAt ??
      null,
    lastSuccessfulRefresh: new Date().toISOString(),
    runId: handover.shift?.shift_id ?? shiftLog.file,
    environment,
    verifiedGateStatus: gateStatus,
    proofReceipts: {
      valid: ledger.valid,
      totalEntries: ledger.totalEntries,
      latestReceiptId: latestEntry?.receiptId ?? null,
    },
    failureInfo,
  };
}

export interface MlTelemetryPayload {
  available: boolean;
  manifestGeneratedAt: string | null;
  datasetsManifest: DatasetManifestEntry[];
  evalReport: EvalReportShape | null;
  jobPredictions: JobMlPredictionRow[];
}

export interface DraftPrWatchEntry {
  jobId: string;
  cveId: string;
  repo: string;
  prUrl: string;
  tirionSessionId: string | null;
  stage: string;
  gateStatus: string;
  watchCommand: string;
}

export interface TelemetrySpansPayload {
  otel: NightProofOtelReport;
  cluster: Omit<MultiNodeScaleReport, 'dbPath'>;
  clusterDataState: DataStateKind;
  ciWatch: DraftPrWatchEntry[];
  automations: string[];
  latestShiftLogFile: string | null;
  totalShiftEvents: number;
  logSpanHours: number;
  contract: BackendContractMetadata;
}

interface RealSignalsCorpus {
  epss?: Record<string, { epss?: number; percentile?: number }>;
  osv?: Record<
    string,
    {
      osvId?: string;
      rangeCount?: number;
      affectedPkgCount?: number;
      cweCount?: number;
      refCount?: number;
      hasFixRef?: number;
      summaryLen?: number;
      aliases?: string[];
    }
  >;
  packages?: Record<
    string,
    {
      latestVersion?: string | null;
      scorecardOverall?: number | null;
      dependentCount?: number | null;
    }
  >;
}

function parseTimestampMs(rawLine: string | undefined): number | null {
  if (!rawLine) return null;
  try {
    const parsed = JSON.parse(rawLine) as { ts?: string; timestamp?: string };
    const rawTs = parsed.ts ?? parsed.timestamp;
    if (!rawTs) return null;
    const ms = Date.parse(rawTs);
    return Number.isFinite(ms) ? ms : null;
  } catch {
    return null;
  }
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function parseCveAgeYears(cveId: string): number {
  const match = /CVE-(\d{4})-/i.exec(cveId);
  if (!match) return 1;
  const year = Number(match[1]);
  const currentYear = new Date().getUTCFullYear();
  return Math.max(0, Math.min(20, currentYear - year));
}

function parseMajorVersion(ver: string | null): number {
  if (!ver) return 1;
  const clean = ver.replace(/^[^\d]*/, '');
  const major = Number(clean.split('.')[0]);
  return Number.isFinite(major) ? Math.max(0, Math.min(50, major)) : 1;
}

export function readLatestShiftLogEntries(runsDir: string, maxLines = 120): {
  file: string | null;
  totalEvents: number;
  logSpanHours: number;
  entries: ShiftLogEntry[];
} {
  if (!existsSync(runsDir)) {
    return { file: null, totalEvents: 0, logSpanHours: 0, entries: [] };
  }
  const files = readdirSync(runsDir)
    .filter((f) => f.startsWith('night-shift-') && f.endsWith('.jsonl'))
    .sort((a, b) => a.localeCompare(b));
  if (files.length === 0) {
    return { file: null, totalEvents: 0, logSpanHours: 0, entries: [] };
  }

  let totalEvents = 0;
  let totalSpanHours = 0;
  const allLines: string[] = [];

  for (const fileName of files) {
    const lines = readFileSync(join(runsDir, fileName), 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);
    totalEvents += lines.length;
    const firstMs = parseTimestampMs(lines[0]);
    const lastMs = parseTimestampMs(lines[lines.length - 1]);
    if (firstMs !== null && lastMs !== null && lastMs >= firstMs) {
      totalSpanHours += (lastMs - firstMs) / 3_600_000;
    }
    allLines.push(...lines);
  }

  const newest = files[files.length - 1]!;
  const logSpanHours = Number(totalSpanHours.toFixed(2));
  const tail = allLines.slice(-maxLines);
  const entries: ShiftLogEntry[] = [];
  for (const line of tail) {
    try {
      entries.push(JSON.parse(line) as ShiftLogEntry);
    } catch {
      // Skip malformed partial lines written during abrupt termination drills
    }
  }
  return { file: newest, totalEvents, logSpanHours, entries };
}

function computeMeanScorecard(signals: RealSignalsCorpus): number {
  const vals = Object.values(signals.packages ?? {})
    .map((p) => p.scorecardOverall)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (vals.length === 0) return 0;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
}

/**
 * Score top processed/queued advisories deterministically with the trained LightGBM ONNX
 * models and real EPSS, OSV, and deps.dev signals extracted from ml/real_signals.json.
 */
export async function computeMlTelemetry(rootDir: string, db: NightProofDb): Promise<MlTelemetryPayload> {
  const mlDir = join(rootDir, 'ml');
  const rawManifest = readJsonSafe<{ generatedAt?: string; datasets?: DatasetManifestEntry[] } | DatasetManifestEntry[] | null>(
    join(mlDir, 'datasets_manifest.json'),
    null,
  );
  const datasetsManifest = Array.isArray(rawManifest)
    ? rawManifest
    : Array.isArray(rawManifest?.datasets)
      ? rawManifest.datasets
      : [];
  const manifestGeneratedAt =
    !Array.isArray(rawManifest) && typeof rawManifest?.generatedAt === 'string'
      ? rawManifest.generatedAt
      : null;
  const evalReport = readJsonSafe<EvalReportShape | null>(join(mlDir, 'eval_report.json'), null);
  const realSignals = readJsonSafe<RealSignalsCorpus>(join(mlDir, 'real_signals.json'), {});
  const corpusMeanScorecard = computeMeanScorecard(realSignals);

  const hasModels =
    existsSync(join(mlDir, 'exploitability_priority.onnx')) &&
    existsSync(join(mlDir, 'migration_breakage.onnx')) &&
    evalReport !== null;

  if (!hasModels) {
    return { available: false, manifestGeneratedAt, datasetsManifest, evalReport, jobPredictions: [] };
  }

  const engine = await NightProofMlEngine.load(mlDir);
  try {
    const jobs: CveJobRow[] = db.listJobs().slice(0, 15);
    const jobPredictions: JobMlPredictionRow[] = [];
    for (const job of jobs) {
      const osvMeta = realSignals.osv?.[job.cve_id];
      const aliasCve = osvMeta?.aliases?.find((a) => a.startsWith('CVE-'));
      const epssMeta = realSignals.epss?.[job.cve_id] ?? (aliasCve ? realSignals.epss?.[aliasCve] : undefined);
      const pkgMeta = realSignals.packages?.[job.package];
      const openssfScore =
        typeof pkgMeta?.scorecardOverall === 'number' ? pkgMeta.scorecardOverall : corpusMeanScorecard;
      const dependentCount =
        typeof pkgMeta?.dependentCount === 'number' && pkgMeta.dependentCount >= 0
          ? pkgMeta.dependentCount
          : Math.max(0, Math.round(job.blast_radius));

      const priority = await engine.predictPriority({
        epssProb: typeof epssMeta?.epss === 'number' ? epssMeta.epss : 0,
        epssPercentile: typeof epssMeta?.percentile === 'number' ? epssMeta.percentile : 0,
        cveAgeYears: parseCveAgeYears(aliasCve ?? job.cve_id),
        cvssBase: job.cvss,
        hasOsvAdvisory: osvMeta ? 1 : 0,
        cweCount: osvMeta?.cweCount ?? 0,
        openssfScore,
        dependentLogCount: Math.log1p(dependentCount),
      });
      const breakage = await engine.predictBreakage({
        severityScore: job.cvss,
        introMajor: parseMajorVersion(job.installed_version),
        rangeCount: osvMeta?.rangeCount ?? 0,
        affectedPkgCount: osvMeta?.affectedPkgCount ?? 0,
        cweCount: osvMeta?.cweCount ?? 0,
        refLogCount: Math.log1p(osvMeta?.refCount ?? 0),
        hasFixRef: osvMeta?.hasFixRef ?? (job.fixed_version ? 1 : 0),
        isNpm: 1,
        summaryLogLen: Math.log1p(osvMeta?.summaryLen ?? 0),
      });
      jobPredictions.push({
        jobId: job.job_id,
        cveId: job.cve_id,
        repo: job.repo,
        package: job.package,
        installedVersion: job.installed_version,
        fixedVersion: job.fixed_version,
        cvss: job.cvss,
        reachable: job.reachable === 1,
        priority,
        breakage,
      });
    }
    return { available: true, manifestGeneratedAt, datasetsManifest, evalReport, jobPredictions };
  } finally {
    await engine.close();
  }
}

/**
 * Build OpenTelemetry OTLP spans + Cookbook 73 multi-node SQLite WAL lease contention
 * metrics + Draft PR CI watcher targets for the /telemetry view.
 */
export async function computeOtelAndScaleTelemetry(
  rootDir: string,
  runsDir: string,
  db: NightProofDb,
): Promise<TelemetrySpansPayload> {
  mkdirSync(runsDir, { recursive: true });
  const shiftLog = readLatestShiftLogEntries(runsDir, 120);
  const otel = buildOtelSpanReport(shiftLog.entries);

  const jobs = db.listJobs();
  const gatesByJob = new Map(db.listApprovalGates().map((g) => [g.job_id, g]));
  const distinctRepos = [...new Set(jobs.map((j) => j.repo))].slice(0, 6);

  const persistedCluster = readJsonSafe<Omit<MultiNodeScaleReport, 'dbPath'> | null>(
    join(runsDir, 'tenant-cluster.json'),
    null,
  );
  let cluster: Omit<MultiNodeScaleReport, 'dbPath'>;
  if (persistedCluster && persistedCluster.totalTenants === distinctRepos.length) {
    cluster = persistedCluster;
  } else {
    const clusterRaw = await simulateMultiNodeTenantCluster(
      distinctRepos,
      ['node-1', 'node-2', 'node-3'],
      join(runsDir, 'tenant-leases.db'),
    );
    const { dbPath: _omitDbPath, ...computed } = clusterRaw;
    cluster = computed;
  }

  const ciWatch: DraftPrWatchEntry[] = jobs
    .filter((j) => Boolean(j.pr_url))
    .map((j) => {
      const gate = gatesByJob.get(j.job_id);
      return {
        jobId: j.job_id,
        cveId: j.cve_id,
        repo: j.repo,
        prUrl: j.pr_url!,
        tirionSessionId: j.tirion_session_id,
        stage: j.stage,
        gateStatus: gate?.status ?? 'waiting',
        watchCommand: `tirion pr watch ${j.pr_url} --once --json`,
      };
    });

  const automationsDir = join(rootDir, '.tirion', 'automations');
  const automations = existsSync(automationsDir)
    ? readdirSync(automationsDir).filter((f) => f.endsWith('.toml'))
    : [];

  return {
    otel: { ...otel, spans: otel.spans.slice(0, 40) },
    cluster,
    clusterDataState: persistedCluster && persistedCluster.totalTenants === distinctRepos.length ? 'RECORDED' : 'SIMULATED',
    ciWatch,
    automations,
    latestShiftLogFile: shiftLog.file,
    totalShiftEvents: shiftLog.totalEvents,
    logSpanHours: shiftLog.logSpanHours,
    contract: buildBackendContractMetadata({ rootDir, runsDir, db }),
  };
}

export interface JudgeVerifyPayload {
  ok: boolean;
  checkedAt: string;
  contract: BackendContractMetadata;
  ledger: LedgerVerificationResult;
  sonarGate: Awaited<ReturnType<typeof fetchSonarQualityGateStatus>>;
  shift: ReturnType<typeof buildNightWatchHandover>['shift'];
  funnel: ReturnType<typeof buildNightWatchHandover>['funnel'];
  receiptCount: number;
  omegaSpecs: OmegaSpecAuditResult;
  mlMetrics: {
    priorityRocAuc: number;
    priorityPrAuc: number;
    priorityBrier: number;
    priorityEce: number;
    breakageRocAuc: number;
    breakagePrAuc: number;
    totalPriorityRecords: number;
    totalBreakageRecords: number;
  } | null;
  telemetry: {
    spanCount: number;
    stageLatencies: NightProofOtelReport['stageLatencies'];
    totalShiftEvents: number;
    logSpanHours: number;
  };
  verificationLayers: string[];
}

export async function buildJudgeVerifyPayload(
  rootDir: string,
  runsDir: string,
  db: NightProofDb,
): Promise<JudgeVerifyPayload> {
  const ledgerPath = join(runsDir, 'evidence', 'ledger.json');
  const ledger = verifyProofLedgerFile(ledgerPath);
  const handover = buildNightWatchHandover(db);
  const sonarGate = await fetchSonarQualityGateStatus(
    process.env.SONAR_PROJECT_KEY ?? 'devprashant19_NightProof',
    { allowPublicFallback: true },
  );
  const omegaSpecs = validateOmegaSpecs(rootDir);
  const evalReport = readJsonSafe<EvalReportShape | null>(join(rootDir, 'ml', 'eval_report.json'), null);
  const shiftLog = readLatestShiftLogEntries(runsDir, 120);
  const otel = buildOtelSpanReport(shiftLog.entries);

  return {
    ok: ledger.valid,
    checkedAt: new Date().toISOString(),
    contract: buildBackendContractMetadata({ rootDir, runsDir, db, sonarGate, ledger }),
    ledger,
    sonarGate,
    shift: handover.shift,
    funnel: handover.funnel,
    receiptCount: handover.receiptCount,
    omegaSpecs,
    mlMetrics: evalReport
      ? {
          priorityRocAuc: evalReport.priorityModel.metrics.rocAuc,
          priorityPrAuc: evalReport.priorityModel.metrics.prAuc,
          priorityBrier: evalReport.priorityModel.metrics.brierScore,
          priorityEce: evalReport.priorityModel.metrics.ece,
          breakageRocAuc: evalReport.breakageModel.metrics.rocAuc,
          breakagePrAuc: evalReport.breakageModel.metrics.prAuc,
          totalPriorityRecords: evalReport.priorityModel.totalRecords,
          totalBreakageRecords: evalReport.breakageModel.totalRecords,
        }
      : null,
    telemetry: {
      spanCount: otel.spanCount,
      stageLatencies: otel.stageLatencies,
      totalShiftEvents: shiftLog.totalEvents,
      logSpanHours: shiftLog.logSpanHours,
    },
    verificationLayers: [
      'npm run test:unit',
      'npm run test:integration',
      'npm run test:omega',
      'npm run test:tirion',
      'npm run test:pull-the-plug',
      'npm run test:proof-kernel',
      'npm run test:redteam',
      'npm run test:multinode',
    ],
  };
}
