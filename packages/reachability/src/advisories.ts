import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface InstalledDependency {
  name: string;
  version: string;
  isDirect: boolean;
}

export interface NormalizedAdvisory {
  cveId: string;
  osvId: string;
  aliases: string[];
  packageName: string;
  installedVersion: string;
  fixedVersion: string | null;
  cvssScore: number;
  cvssVector: string | null;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  summary: string;
  references: string[];
  source: 'osv.dev' | 'ghsa' | 'sonar';
}

interface LockfileV2Package {
  version?: string;
  dev?: boolean;
}

interface LockfileV1Dep {
  version?: string;
  dependencies?: Record<string, LockfileV1Dep>;
}

export interface SemverTuple {
  major: number;
  minor: number;
  patch: number;
  raw: string;
}

function parseSemverTuple(raw: string): SemverTuple | null {
  const cleaned = raw.trim().replace(/^[^\d]*/, '');
  if (!cleaned) return null;
  const parts = cleaned.split('-')[0]?.split('+')[0]?.split('.') ?? [];
  if (parts.length === 0 || !parts[0]) return null;
  const major = Number(parts[0]);
  const minor = parts[1] !== undefined ? Number(parts[1]) : 0;
  const patch = parts[2] !== undefined ? Number(parts[2]) : 0;
  if (!Number.isInteger(major) || !Number.isInteger(minor) || !Number.isInteger(patch)) {
    return null;
  }
  return { major, minor, patch, raw };
}

function compareSemverTuples(a: SemverTuple, b: SemverTuple): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

/**
 * Select the minimal safe fixed version >= installedVersion (never downgrading across branches).
 * Prefers the smallest fix within the same major version when one exists.
 */
export function selectBestFixedVersion(
  installedVersion: string,
  candidates: ReadonlyArray<string>,
): string | null {
  const installed = parseSemverTuple(installedVersion);
  const parsed = candidates
    .map((c) => parseSemverTuple(c))
    .filter((t): t is SemverTuple => t !== null);

  if (parsed.length === 0) return null;
  if (!installed) {
    parsed.sort(compareSemverTuples);
    return parsed[0]?.raw ?? null;
  }

  const upgrades = parsed.filter((c) => compareSemverTuples(c, installed) > 0);
  if (upgrades.length === 0) return null;

  upgrades.sort(compareSemverTuples);
  const sameMajor = upgrades.filter((c) => c.major === installed.major);
  return (sameMajor[0] ?? upgrades[0])?.raw ?? null;
}

/**
 * Parse package.json and package-lock.json to extract exact installed npm dependency versions.
 */
export function parseNpmDependencies(repoDir: string): InstalledDependency[] {
  const pkgJsonPath = join(repoDir, 'package.json');
  const lockPath = join(repoDir, 'package-lock.json');

  const directSet = new Set<string>();
  if (existsSync(pkgJsonPath)) {
    const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    for (const name of Object.keys(pkg.dependencies ?? {})) directSet.add(name);
    for (const name of Object.keys(pkg.devDependencies ?? {})) directSet.add(name);
  }

  const dedup = new Map<string, InstalledDependency>();
  if (existsSync(lockPath)) {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as {
      packages?: Record<string, LockfileV2Package>;
      dependencies?: Record<string, LockfileV1Dep>;
    };

    if (lock.packages) {
      for (const [key, entry] of Object.entries(lock.packages)) {
        if (!key || !key.includes('node_modules/') || !entry.version) continue;
        const name = key.split('node_modules/').pop();
        if (!name) continue;
        dedup.set(`${name}@${entry.version}`, {
          name,
          version: entry.version,
          isDirect: directSet.has(name),
        });
      }
    } else if (lock.dependencies) {
      const walkV1 = (deps: Record<string, LockfileV1Dep>): void => {
        for (const [name, entry] of Object.entries(deps)) {
          if (entry.version) {
            dedup.set(`${name}@${entry.version}`, {
              name,
              version: entry.version,
              isDirect: directSet.has(name),
            });
          }
          if (entry.dependencies) walkV1(entry.dependencies);
        }
      };
      walkV1(lock.dependencies);
    }
  }

  return [...dedup.values()];
}

function parseCvssBaseScore(vector: string | undefined): number {
  if (!vector) return 5.5;
  // Estimate standard severity tier when numeric score is absent in OSV vector
  const highImpact =
    (vector.includes('C:H') ? 1 : 0) +
    (vector.includes('I:H') ? 1 : 0) +
    (vector.includes('A:H') ? 1 : 0);
  const net = vector.includes('AV:N') ? 1.5 : 0;
  const noAuth = vector.includes('PR:N') ? 1.0 : 0;
  return Number(Math.min(9.8, 4.3 + highImpact * 1.1 + net + noAuth).toFixed(1));
}

function toSeverity(score: number): 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' {
  if (score >= 9.0) return 'CRITICAL';
  if (score >= 7.0) return 'HIGH';
  if (score >= 4.0) return 'MEDIUM';
  return 'LOW';
}

interface OsvBatchResponse {
  results: Array<{ vulns?: Array<{ id: string; modified?: string }> }>;
}

interface OsvVulnDetail {
  id: string;
  aliases?: string[];
  summary?: string;
  details?: string;
  severity?: Array<{ type: string; score: string }>;
  database_specific?: { severity?: string; cvss_score?: number };
  affected?: Array<{
    package?: { name?: string; ecosystem?: string };
    ranges?: Array<{ events?: Array<{ introduced?: string; fixed?: string }> }>;
  }>;
  references?: Array<{ url: string }>;
}

/**
 * Query live OSV.dev Batch API and hydrate full advisory metadata for npm dependencies.
 */
export async function queryLiveOsvAdvisories(
  deps: InstalledDependency[],
  maxDeps = 500,
): Promise<NormalizedAdvisory[]> {
  const slice = deps.slice(0, maxDeps);
  if (slice.length === 0) return [];

  const batchRes = await fetch('https://api.osv.dev/v1/querybatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      queries: slice.map((d) => ({
        package: { name: d.name, ecosystem: 'npm' },
        version: d.version,
      })),
    }),
  });
  if (!batchRes.ok) {
    throw new Error(`OSV.dev querybatch HTTP ${batchRes.status}`);
  }
  const batchData = (await batchRes.json()) as OsvBatchResponse;

  const hits: Array<{ dep: InstalledDependency; vulnId: string }> = [];
  const uniqueVulnIds = new Set<string>();
  batchData.results.forEach((result, idx) => {
    const dep = slice[idx];
    if (!dep || !result.vulns) return;
    for (const v of result.vulns) {
      hits.push({ dep, vulnId: v.id });
      uniqueVulnIds.add(v.id);
    }
  });

  const detailMap = new Map<string, OsvVulnDetail>();
  const ids = [...uniqueVulnIds].slice(0, 60);
  await Promise.all(
    ids.map(async (id) => {
      try {
        const res = await fetch(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`);
        if (res.ok) {
          detailMap.set(id, (await res.json()) as OsvVulnDetail);
        }
      } catch {
        // Ignore transient single-advisory timeout; batch match remains tracked
      }
    }),
  );

  const advisories: NormalizedAdvisory[] = [];
  const seen = new Set<string>();

  for (const { dep, vulnId } of hits) {
    const detail = detailMap.get(vulnId);
    const aliases = detail?.aliases ?? [];
    const cveAlias = aliases.find((a) => a.startsWith('CVE-')) ?? vulnId;
    const key = `${cveAlias}|${dep.name}|${dep.version}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const fixedCandidates: string[] = [];
    for (const aff of detail?.affected ?? []) {
      if (aff.package?.name && aff.package.name !== dep.name) continue;
      for (const range of aff.ranges ?? []) {
        for (const ev of range.events ?? []) {
          if (ev.fixed) fixedCandidates.push(ev.fixed);
        }
      }
    }
    const fixedVersion = selectBestFixedVersion(dep.version, fixedCandidates);

    const cvssVec = detail?.severity?.find((s) => s.type.startsWith('CVSS'))?.score ?? null;
    const explicitScore = detail?.database_specific?.cvss_score;
    const dbSev = detail?.database_specific?.severity?.toUpperCase();
    let cvssScore =
      explicitScore ??
      (cvssVec ? parseCvssBaseScore(cvssVec) : dbSev === 'CRITICAL' ? 9.4 : dbSev === 'HIGH' ? 7.8 : dbSev === 'LOW' ? 3.2 : 5.5);
    cvssScore = Number(cvssScore.toFixed(1));

    advisories.push({
      cveId: cveAlias,
      osvId: vulnId,
      aliases,
      packageName: dep.name,
      installedVersion: dep.version,
      fixedVersion,
      cvssScore,
      cvssVector: cvssVec,
      severity: toSeverity(cvssScore),
      summary: detail?.summary ?? detail?.details?.slice(0, 180) ?? `Advisory ${vulnId} on ${dep.name}`,
      references: (detail?.references ?? []).map((r) => r.url).slice(0, 5),
      source: 'osv.dev',
    });
  }

  return advisories.sort((a, b) => b.cvssScore - a.cvssScore);
}

/**
 * Enrich an advisory with live GitHub Security Advisory (GHSA) data when available.
 */
export async function fetchGhsaAdvisoryMeta(ghsaId: string): Promise<{
  cvssScore?: number;
  summary?: string;
  severity?: string;
} | null> {
  if (!ghsaId.startsWith('GHSA-')) return null;
  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'NightProof/1.0',
    };
    const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`https://api.github.com/advisories/${encodeURIComponent(ghsaId)}`, {
      headers,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      cvss?: { score?: number };
      summary?: string;
      severity?: string;
    };
    return {
      cvssScore: data.cvss?.score,
      summary: data.summary,
      severity: data.severity?.toUpperCase(),
    };
  } catch {
    return null;
  }
}
