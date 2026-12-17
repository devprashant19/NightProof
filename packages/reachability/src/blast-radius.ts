export interface BlastRadiusInput {
  impactedFiles: number;
  astFanIn: number;
  sonarComplexity: number;
  coverageRatio: number; // 0..1
}

export interface BlastRadiusResult {
  score: number;
  impactedFiles: number;
  astFanIn: number;
  sonarComplexity: number;
  coverageRatio: number;
  formula: string;
}

/**
 * Compute deterministic Blast-Radius risk score:
 * Blast-Radius = impacted_files * ast_fan_in * sonar_complexity * (1 - coverage)
 */
export function computeBlastRadius(input: BlastRadiusInput): BlastRadiusResult {
  const clampedCov = Math.max(0, Math.min(0.99, input.coverageRatio));
  const files = Math.max(0, input.impactedFiles);
  const fanIn = Math.max(1, input.astFanIn);
  const complexity = Math.max(1, input.sonarComplexity);
  const score = Number((files * fanIn * complexity * (1 - clampedCov)).toFixed(2));
  return {
    score,
    impactedFiles: files,
    astFanIn: fanIn,
    sonarComplexity: complexity,
    coverageRatio: Number(clampedCov.toFixed(3)),
    formula: `${files} * ${fanIn} * ${complexity} * (1 - ${clampedCov.toFixed(2)}) = ${score}`,
  };
}

export interface UpstreamMigrationGuide {
  packageName: string;
  repositoryUrl: string | null;
  releaseTag: string | null;
  breakingNotes: string[];
}

/**
 * Fetch upstream npm metadata & GitHub release notes / CHANGELOG excerpts
 * to guide breaking major-version migrations.
 */
export async function fetchUpstreamMigrationGuide(
  packageName: string,
  targetVersion?: string | null,
): Promise<UpstreamMigrationGuide> {
  try {
    const npmRes = await fetch(`https://registry.npmjs.org/${encodeURIComponent(packageName)}`);
    if (!npmRes.ok) {
      return { packageName, repositoryUrl: null, releaseTag: null, breakingNotes: [] };
    }
    const meta = (await npmRes.json()) as {
      repository?: { url?: string } | string;
    };
    const rawRepo =
      typeof meta.repository === 'string' ? meta.repository : meta.repository?.url ?? null;
    const match = rawRepo?.match(/github\.com[/:]([^/]+\/[^/.]+)(?:\.git)?/i);
    if (!match?.[1]) {
      return { packageName, repositoryUrl: rawRepo, releaseTag: null, breakingNotes: [] };
    }
    const slug = match[1];
    const relRes = await fetch(`https://api.github.com/repos/${slug}/releases?per_page=5`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'NightProof/1.0',
      },
    });
    if (!relRes.ok) {
      return { packageName, repositoryUrl: `https://github.com/${slug}`, releaseTag: null, breakingNotes: [] };
    }
    const releases = (await relRes.json()) as Array<{
      tag_name: string;
      body?: string;
    }>;
    const matched =
      (targetVersion && releases.find((r) => r.tag_name.includes(targetVersion))) || releases[0];
    const lines = (matched?.body ?? '')
      .split(/\r?\n/)
      .filter((l) => /break|deprecat|migrat|remov|chang/i.test(l))
      .slice(0, 8);

    return {
      packageName,
      repositoryUrl: `https://github.com/${slug}`,
      releaseTag: matched?.tag_name ?? null,
      breakingNotes: lines,
    };
  } catch {
    return { packageName, repositoryUrl: null, releaseTag: null, breakingNotes: [] };
  }
}
