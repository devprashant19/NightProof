import type { InstalledDependency, NormalizedAdvisory } from './advisories.js';
import type { AstReachabilityReport } from './ast-tracer.js';

export type DependencyDepth = 'direct' | 'transitive' | 'unknown';
export type PriorityTier = 'P0_IMMEDIATE' | 'P1_URGENT' | 'P2_SCHEDULED' | 'P3_DEFERRED';

export interface SlaRiskProfile {
  cveId: string;
  severity: NormalizedAdvisory['severity'];
  cvssScore: number;
  epssScore: number | null;
  dependencyDepth: DependencyDepth;
  slaHours: number;
  priorityTier: PriorityTier;
  callPathTrace: string;
}

const SLA_HOURS_BY_SEVERITY: Record<NormalizedAdvisory['severity'], number> = {
  CRITICAL: 24,
  HIGH: 72,
  MEDIUM: 168,
  LOW: 720,
};

/**
 * Format compact, traceable AST entrypoint-to-sink path hops for human review.
 */
export function formatCallPathTrace(report: Pick<AstReachabilityReport, 'verdict' | 'callChains' | 'indeterminateReason'>): string {
  if (report.verdict === 'UNREACHABLE') {
    return 'NO_ENTRYPOINT_PATH (mathematically unreachable)';
  }
  if (report.callChains.length > 0) {
    return report.callChains
      .slice(0, 4)
      .map((hop) => `${hop.file}:${hop.line} (${hop.kind}:${hop.symbol})`)
      .join(' -> ');
  }
  return report.indeterminateReason ?? 'INDETERMINATE_DYNAMIC_PATH';
}

/**
 * Determine whether a vulnerable package is declared directly in package.json or is transitive.
 */
export function classifyDependencyDepth(
  packageName: string,
  dependencies: ReadonlyArray<InstalledDependency>,
): DependencyDepth {
  const match = dependencies.find((d) => d.name === packageName);
  if (!match) return 'unknown';
  return match.isDirect ? 'direct' : 'transitive';
}

/**
 * Query FIRST.org public EPSS API for real exploitation probability scores (fail-safe empty map offline).
 */
export async function fetchEpssScores(cveIds: ReadonlyArray<string>): Promise<Map<string, number>> {
  const validCves = [...new Set(cveIds.filter((c) => /^CVE-\d{4}-\d+$/i.test(c)))].slice(0, 30);
  const scores = new Map<string, number>();
  if (validCves.length === 0) return scores;

  try {
    const url = `https://api.first.org/data/v1/epss?cve=${encodeURIComponent(validCves.join(','))}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return scores;
    const body = (await res.json()) as { data?: Array<{ cve?: string; epss?: string }> };
    for (const row of body.data ?? []) {
      if (row.cve && row.epss) {
        const parsed = Number(row.epss);
        if (Number.isFinite(parsed)) {
          scores.set(row.cve.toUpperCase(), Number(parsed.toFixed(5)));
        }
      }
    }
    return scores;
  } catch {
    return scores;
  }
}

/**
 * Compute SLA window and operational priority tier combining CVSS, EPSS, and dependency depth.
 */
export function computeSlaRiskProfile(params: {
  advisory: NormalizedAdvisory;
  dependencies: ReadonlyArray<InstalledDependency>;
  report: Pick<AstReachabilityReport, 'verdict' | 'callChains' | 'indeterminateReason'>;
  epssScore?: number | null;
}): SlaRiskProfile {
  const dependencyDepth = classifyDependencyDepth(params.advisory.packageName, params.dependencies);
  const baseHours = SLA_HOURS_BY_SEVERITY[params.advisory.severity];
  const depthFactor = dependencyDepth === 'direct' ? 0.75 : 1.0;
  const epssBoost = (params.epssScore ?? 0) >= 0.5 ? 0.5 : 1.0;
  const slaHours = Math.max(4, Math.round(baseHours * depthFactor * epssBoost));

  let priorityTier: PriorityTier = 'P3_DEFERRED';
  if (params.report.verdict !== 'UNREACHABLE') {
    if (slaHours <= 24 || params.advisory.cvssScore >= 9.0) {
      priorityTier = 'P0_IMMEDIATE';
    } else if (slaHours <= 72 || dependencyDepth === 'direct') {
      priorityTier = 'P1_URGENT';
    } else {
      priorityTier = 'P2_SCHEDULED';
    }
  }

  return {
    cveId: params.advisory.cveId,
    severity: params.advisory.severity,
    cvssScore: params.advisory.cvssScore,
    epssScore: params.epssScore ?? null,
    dependencyDepth,
    slaHours,
    priorityTier,
    callPathTrace: formatCallPathTrace(params.report),
  };
}
