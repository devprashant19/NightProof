import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  NightProofDb,
  NightProofMlEngine,
  buildOtelSpanReport,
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
  ciWatch: DraftPrWatchEntry[];
  automations: string[];
  latestShiftLogFile: string | null;
  totalShiftEvents: number;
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
  entries: ShiftLogEntry[];
} {
  if (!existsSync(runsDir)) {
    return { file: null, totalEvents: 0, entries: [] };
  }
  const files = readdirSync(runsDir)
    .filter((f) => f.startsWith('night-shift-') && f.endsWith('.jsonl'))
    .sort((a, b) => b.localeCompare(a));
  if (files.length === 0) {
    return { file: null, totalEvents: 0, entries: [] };
  }
  const newest = files[0]!;
  const lines = readFileSync(join(runsDir, newest), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  const tail = lines.slice(-maxLines);
  const entries: ShiftLogEntry[] = [];
  for (const line of tail) {
    try {
      entries.push(JSON.parse(line) as ShiftLogEntry);
    } catch {
      // Skip malformed partial lines written during abrupt termination drills
    }
  }
  return { file: newest, totalEvents: lines.length, entries };
}

/**
 * Score top processed/queued advisories deterministically with the trained LightGBM ONNX
 * models and pair them with the real dataset manifest & held-out evaluation report.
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
      const epssEst = Math.min(0.95, Math.max(0.02, (job.cvss / 10) * (job.reachable ? 0.55 : 0.12)));
      const priority = await engine.predictPriority({
        epssProb: epssEst,
        epssPercentile: Math.min(0.99, Math.max(0.1, job.cvss / 10)),
        cveAgeYears: parseCveAgeYears(job.cve_id),
        cvssBase: job.cvss,
        hasOsvAdvisory: 1,
        cweCount: job.reachable ? 2 : 1,
        openssfScore: 6.2,
        dependentLogCount: Math.log1p(Math.max(1, job.blast_radius * 120)),
      });
      const breakage = await engine.predictBreakage({
        severityScore: job.cvss,
        introMajor: parseMajorVersion(job.installed_version),
        rangeCount: 2,
        affectedPkgCount: Math.max(1, Math.min(8, job.blast_radius)),
        cweCount: 1,
        refLogCount: Math.log1p(5),
        hasFixRef: job.fixed_version ? 1 : 0,
        isNpm: 1,
        summaryLogLen: Math.log1p(Math.max(60, job.package.length * 14)),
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
  const reposForCluster =
    distinctRepos.length > 0
      ? distinctRepos
      : ['devprashant19/nightproof-target-alpha', 'devprashant19/nightproof-target-beta'];

  const clusterRaw = await simulateMultiNodeTenantCluster(
    reposForCluster,
    ['node-1', 'node-2', 'node-3'],
    join(runsDir, 'tenant-leases.db'),
  );
  const { dbPath: _omitDbPath, ...cluster } = clusterRaw;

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
    ciWatch,
    automations,
    latestShiftLogFile: shiftLog.file,
    totalShiftEvents: shiftLog.totalEvents,
  };
}

export interface JudgeVerifyPayload {
  ok: boolean;
  checkedAt: string;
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
  );
  const omegaSpecs = validateOmegaSpecs(rootDir);
  const evalReport = readJsonSafe<EvalReportShape | null>(join(rootDir, 'ml', 'eval_report.json'), null);
  const shiftLog = readLatestShiftLogEntries(runsDir, 120);
  const otel = buildOtelSpanReport(shiftLog.entries);

  return {
    ok: ledger.valid,
    checkedAt: new Date().toISOString(),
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
