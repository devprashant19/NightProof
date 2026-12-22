import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  assertCapability,
  buildSanitizedChildEnv,
  resolveSafeExecutable,
  resolveSafeNpm,
  sha256Hex,
  type CveJobRow,
  type DurableFsmCheckpointer,
  type NightProofDb,
  type ResilientModelRouter,
} from '@nightproof/core';
import { verifyWorktreeIntegrity } from '@nightproof/agents';
import { inspectPatchForCheatPatterns } from './cheat-guards.js';

export class ProducerLineageConflictError extends Error {
  constructor(surgeonLineage: string, gatekeeperLineage: string) {
    super(
      `producer-lineage-conflict: Gatekeeper lineage (${gatekeeperLineage}) must be independent from Surgeon (${surgeonLineage})`,
    );
    this.name = 'ProducerLineageConflictError';
  }
}

export interface GatekeeperAuditResult {
  passed: boolean;
  porExitCode: number;
  repoTestsExitCode: number;
  behavioralStatus?: 'PRESERVED' | 'REGRESSED';
  sonarGateStatus: 'OK' | 'ERROR' | 'NONE';
  sonarProjectKey?: string;
  sonarAnalysisId?: string | null;
  sonarCommitSha?: string | null;
  worktreeHeadSha?: string;
  diffHash?: string;
  tirionSessionId?: string | null;
  tirionCompleted?: boolean;
  tirionProvider?: string | null;
  tirionModel?: string | null;
  independentReviewVerdict: 'APPROVE' | 'REJECT' | 'UNRESOLVED';
  changedFiles: string[];
  reason: string;
}

export function verifyBehavioralBaseline(
  parentRepoDir: string,
  worktreePath: string,
): { status: 'PRESERVED' | 'REGRESSED'; detail: string } {
  const parentPkgPath = join(parentRepoDir, 'package.json');
  const wtPkgPath = join(worktreePath, 'package.json');
  if (!existsSync(parentPkgPath) || !existsSync(wtPkgPath)) {
    return { status: 'PRESERVED', detail: 'No package manifest baseline differential' };
  }
  try {
    const parentPkg = JSON.parse(readFileSync(parentPkgPath, 'utf8')) as {
      main?: unknown;
      module?: unknown;
      types?: unknown;
      exports?: unknown;
      bin?: unknown;
    };
    const wtPkg = JSON.parse(readFileSync(wtPkgPath, 'utf8')) as {
      main?: unknown;
      module?: unknown;
      types?: unknown;
      exports?: unknown;
      bin?: unknown;
    };
    for (const field of ['main', 'module', 'types', 'exports', 'bin'] as const) {
      if (parentPkg[field] !== undefined && JSON.stringify(parentPkg[field]) !== JSON.stringify(wtPkg[field])) {
        return {
          status: 'REGRESSED',
          detail: `Package export/entrypoint contract changed unexpectedly on field "${field}"`,
        };
      }
    }
    return { status: 'PRESERVED', detail: 'Public package entrypoint & export contract preserved' };
  } catch (err) {
    return { status: 'REGRESSED', detail: `Behavioral baseline parse failed: ${(err as Error).message}` };
  }
}

export interface SonarGateFetchResult {
  status: 'OK' | 'ERROR' | 'NONE';
  details: string;
  projectKey: string;
  analysisId: string | null;
  commitSha: string | null;
}

export function resolveTargetSonarProjectKey(
  repoSlug: string,
  explicitKey?: string,
  env: Record<string, string | undefined> = process.env,
): string {
  if (explicitKey?.trim()) return explicitKey.trim();
  const mapRaw = env.SONAR_TARGET_PROJECTS_JSON;
  if (mapRaw) {
    try {
      const parsed = JSON.parse(mapRaw) as Record<string, string>;
      if (parsed[repoSlug]?.trim()) return parsed[repoSlug].trim();
    } catch {
      // Ignore malformed JSON override and derive deterministic owner_repo key
    }
  }
  const normalized = repoSlug.trim().replace('/', '_').replace(/[^a-zA-Z0-9._:-]/g, '_');
  return normalized || (env.SONAR_PROJECT_KEY ?? 'devprashant19_NightProof');
}

export function parseIndependentReviewVerdict(
  reviewText: string,
): 'APPROVE' | 'REJECT' | 'UNRESOLVED' {
  const normalized = reviewText.replace(/\*/g, '');
  if (/\bVERDICT:\s*REJECT\b/i.test(normalized)) return 'REJECT';
  if (/\bVERDICT:\s*APPROVE\b/i.test(normalized)) return 'APPROVE';
  return 'UNRESOLVED';
}

const sonarCache = new Map<string, { at: number; value: SonarGateFetchResult }>();
const SONAR_CACHE_TTL_MS = 30_000;

/**
 * Query live SonarCloud Quality Gate + latest analysis metadata (analysisId & revision SHA)
 * for a bound project/branch/PR with explicit fail-closed status handling.
 */
export async function fetchSonarQualityGateStatus(
  projectKey: string,
  options?: {
    allowPublicFallback?: boolean;
    pullRequest?: string;
    branch?: string;
    expectedCommitSha?: string;
    pollAttempts?: number;
    pollIntervalMs?: number;
    skipCache?: boolean;
  },
): Promise<SonarGateFetchResult> {
  const token = process.env.SONAR_TOKEN;
  if (!token && !options?.allowPublicFallback) {
    return {
      status: 'NONE',
      details: 'SONAR_TOKEN not set',
      projectKey,
      analysisId: null,
      commitSha: null,
    };
  }
  const scopeTag = options?.pullRequest
    ? `pr=${options.pullRequest}`
    : options?.branch
      ? `branch=${options.branch}`
      : 'default';
  const cacheKey = `${projectKey}:${scopeTag}:${token ? 'auth' : 'public'}:${options?.expectedCommitSha ?? ''}`;
  const cached = options?.skipCache ? undefined : sonarCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SONAR_CACHE_TTL_MS) {
    return cached.value;
  }

  const maxAttempts = Math.max(1, options?.pollAttempts ?? 1);
  const pollDelay = Math.max(0, options?.pollIntervalMs ?? 1500);
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Basic ${Buffer.from(`${token}:`).toString('base64')}`;
  }

  let latestResult: SonarGateFetchResult | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const qgUrl = new URL('https://sonarcloud.io/api/qualitygates/project_status');
      qgUrl.searchParams.set('projectKey', projectKey);
      if (options?.pullRequest) qgUrl.searchParams.set('pullRequest', options.pullRequest);
      else if (options?.branch) qgUrl.searchParams.set('branch', options.branch);

      const res = await fetch(qgUrl.toString(), {
        headers,
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) {
        latestResult = {
          status: 'NONE',
          details: `SonarCloud HTTP ${res.status}`,
          projectKey,
          analysisId: null,
          commitSha: null,
        };
      } else {
        const json = (await res.json()) as {
          projectStatus?: { status?: 'OK' | 'ERROR' | 'NONE'; conditions?: unknown[] };
        };
        let st: 'OK' | 'ERROR' | 'NONE' = json.projectStatus?.status ?? 'NONE';

        let analysisId: string | null = null;
        let commitSha: string | null = null;
        try {
          const analysesUrl = new URL('https://sonarcloud.io/api/project_analyses/search');
          analysesUrl.searchParams.set('project', projectKey);
          analysesUrl.searchParams.set('ps', '3');
          if (options?.branch) analysesUrl.searchParams.set('branch', options.branch);
          const aRes = await fetch(analysesUrl.toString(), {
            headers,
            signal: AbortSignal.timeout(3000),
          });
          if (aRes.ok) {
            const aJson = (await aRes.json()) as {
              analyses?: Array<{ key?: string; revision?: string }>;
            };
            const matched = options?.expectedCommitSha
              ? aJson.analyses?.find(
                  (a) => a.revision?.toLowerCase() === options.expectedCommitSha?.toLowerCase(),
                )
              : undefined;
            const latest = matched ?? aJson.analyses?.[0];
            analysisId = latest?.key ?? null;
            commitSha = latest?.revision ?? null;
          }
        } catch {
          // Analysis search remains null when offline or mocked
        }

        let mismatchDetail = '';
        if (options?.expectedCommitSha && st === 'OK') {
          if (!analysisId || !commitSha) {
            st = 'NONE';
            mismatchDetail = ' missing_sonar_analysis_metadata';
          } else if (commitSha.toLowerCase() !== options.expectedCommitSha.toLowerCase()) {
            st = 'NONE';
            mismatchDetail = ` analysis_commit_mismatch(${commitSha.slice(0, 8)}!=${options.expectedCommitSha.slice(0, 8)})`;
          }
        }

        latestResult = {
          status: st,
          details: `SonarCloud gate=${st} project=${projectKey} conditions=${json.projectStatus?.conditions?.length ?? 0}${analysisId ? ` analysis=${analysisId}` : ''}${mismatchDetail}`,
          projectKey,
          analysisId,
          commitSha,
        };
        if (st === 'OK' || st === 'ERROR') {
          sonarCache.set(cacheKey, { at: Date.now(), value: latestResult });
          return latestResult;
        }
      }
    } catch (err) {
      latestResult = cached?.value ?? {
        status: 'NONE',
        details: (err as Error).message,
        projectKey,
        analysisId: null,
        commitSha: null,
      };
    }

    if (attempt < maxAttempts && pollDelay > 0) {
      await new Promise((r) => setTimeout(r, pollDelay));
    }
  }

  return (
    latestResult ?? {
      status: 'NONE',
      details: 'SonarCloud status unresolved',
      projectKey,
      analysisId: null,
      commitSha: null,
    }
  );
}

/**
 * Run SonarScanner CLI inside target worktree against bound SonarCloud project & commit revision.
 */
export function runWorktreeSonarScan(params: {
  worktreePath: string;
  projectKey: string;
  organization?: string;
  commitSha: string;
}): { ok: boolean; detail: string } {
  const token = process.env.SONAR_TOKEN;
  if (!token) {
    return { ok: false, detail: 'SONAR_TOKEN not set for target scan' };
  }
  const npmExec = resolveSafeNpm();
  const org = params.organization ?? process.env.SONAR_ORG ?? 'devprashant19';
  const scanRes = spawnSync(
    npmExec.command,
    [
      ...npmExec.prefixArgs,
      'exec',
      '--yes',
      '--package=@sonar/scan',
      '--',
      'sonar-scanner-npm',
      '-Dsonar.host.url=https://sonarcloud.io',
      `-Dsonar.organization=${org}`,
      `-Dsonar.projectKey=${params.projectKey}`,
      '-Dsonar.sources=.',
      '-Dsonar.exclusions=**/node_modules/**,**/dist/**,**/coverage/**,**/.worktrees/**,nightproof.por.*.mjs,.nightproof-brief.md',
      `-Dsonar.projectBaseDir=${params.worktreePath}`,
      `-Dsonar.working.directory=${join(tmpdir(), 'nightproof-sonarwork', params.projectKey.replace(/[^a-zA-Z0-9._-]/g, '_'))}`,
      `-Dsonar.scm.revision=${params.commitSha}`,
      `-Dsonar.projectVersion=${params.commitSha.slice(0, 8)}`,
    ],
    {
      cwd: params.worktreePath,
      encoding: 'utf8',
      timeout: 180_000,
      env: buildSanitizedChildEnv(npmExec.env, { SONAR_TOKEN: token }),
    },
  );
  return {
    ok: scanRes.status === 0,
    detail:
      scanRes.status === 0
        ? `SonarScanner completed for ${params.projectKey}@${params.commitSha.slice(0, 8)}`
        : `SonarScanner failed (${scanRes.status}): ${(scanRes.stderr ?? scanRes.stdout ?? '').slice(0, 200)}`,
  };
}

/**
 * Agent 4 (GatekeeperVerifier): independent-lineage adversarial reviewer organ.
 * Rejects self-grading (producer-lineage-conflict) and verifies PoR assertion lock,
 * real test execution, SonarQube Quality Gate status, and independent LLM diff review.
 */
export async function runIndependentGatekeeper(params: {
  db: NightProofDb;
  fsm: DurableFsmCheckpointer;
  router: ResilientModelRouter;
  job: CveJobRow;
  worktreePath: string;
  porTestRelPath: string;
  reproHash: string;
  surgeonLineage: string;
  gatekeeperLineage: string;
  sonarProjectKey?: string;
  requireCommitMatch?: boolean;
  sonarPollAttempts?: number;
  scanWorktreeWithSonar?: boolean;
  requireCompletedTirion?: boolean;
  surgeonMeta?: {
    tirionSessionId?: string | null;
    tirionCompleted?: boolean;
    tirionProvider?: string | null;
    tirionModel?: string | null;
    baseCommitSha?: string;
    diffHash?: string;
  };
}): Promise<GatekeeperAuditResult> {
  assertCapability('GatekeeperVerifier', 'test:execute');
  assertCapability('GatekeeperVerifier', 'sonar:gate');
  assertCapability('GatekeeperVerifier', 'tirion:review');

  if (params.surgeonLineage === params.gatekeeperLineage) {
    throw new ProducerLineageConflictError(params.surgeonLineage, params.gatekeeperLineage);
  }

  const integrity = verifyWorktreeIntegrity(
    params.worktreePath,
    params.porTestRelPath,
    params.reproHash,
  );
  if (!integrity.ok) {
    return {
      passed: false,
      porExitCode: 1,
      repoTestsExitCode: 1,
      sonarGateStatus: 'ERROR',
      independentReviewVerdict: 'REJECT',
      changedFiles: integrity.changedFiles,
      reason: integrity.reason,
    };
  }

  const gitExec = resolveSafeExecutable('git');
  const fullDiffRes = spawnSync(gitExec.command, ['-C', params.worktreePath, 'diff', 'HEAD'], {
    encoding: 'utf8',
    env: gitExec.env,
  });
  const deletedRes = spawnSync(
    gitExec.command,
    ['-C', params.worktreePath, 'diff', '--name-only', '--diff-filter=D'],
    { encoding: 'utf8', env: gitExec.env },
  );
  const cheatScan = inspectPatchForCheatPatterns({
    unifiedDiff: fullDiffRes.stdout ?? '',
    deletedFiles: (deletedRes.stdout ?? '').split(/\r?\n/).filter(Boolean),
    porIntegrityOk: true,
  });
  if (!cheatScan.clean) {
    return {
      passed: false,
      porExitCode: 1,
      repoTestsExitCode: 1,
      sonarGateStatus: 'ERROR',
      independentReviewVerdict: 'REJECT',
      changedFiles: integrity.changedFiles,
      reason: `cheat-guard-refused (${cheatScan.refusalCode}): ${cheatScan.violations[0]?.detail ?? ''}`,
    };
  }

  // Execute locked PoR test in worktree
  const porRun = spawnSync(process.execPath, [join(params.worktreePath, params.porTestRelPath)], {
    cwd: params.worktreePath,
    encoding: 'utf8',
    timeout: 15_000,
  });
  const porExitCode = porRun.status ?? 1;

  // Execute target repo TypeScript check & test suite if node_modules exists in worktree or parent repo
  let repoTestsExitCode = 0;
  let buildTestErrorDetail = '';
  const pkgJsonPath = join(params.worktreePath, 'package.json');
  const parentRepoDir = dirname(dirname(params.worktreePath));
  const localModules = join(params.worktreePath, 'node_modules');
  const parentModules = join(parentRepoDir, 'node_modules');
  const resolvedModulesDir = existsSync(localModules)
    ? localModules
    : existsSync(parentModules)
      ? parentModules
      : null;

  if (existsSync(pkgJsonPath) && resolvedModulesDir) {
    const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8')) as {
      scripts?: Record<string, string>;
    };
    const childEnv = buildSanitizedChildEnv(process.env, { NODE_PATH: resolvedModulesDir });
    const tscScript = join(resolvedModulesDir, 'typescript', 'bin', 'tsc');
    const typesDir = join(resolvedModulesDir, '@types');
    const typeRootArgs = existsSync(typesDir) ? ['--typeRoots', typesDir] : [];
    if (existsSync(join(params.worktreePath, 'tsconfig.json')) && existsSync(tscScript)) {
      const tscRun = spawnSync(
        process.execPath,
        [tscScript, '--noEmit', '--skipLibCheck', ...typeRootArgs, '-p', join(params.worktreePath, 'tsconfig.json')],
        {
          cwd: params.worktreePath,
          encoding: 'utf8',
          timeout: 60_000,
          env: childEnv,
        },
      );
      if ((tscRun.status ?? 1) !== 0) {
        const baselineTscOk =
          existsSync(join(parentRepoDir, 'tsconfig.json')) &&
          (spawnSync(
            process.execPath,
            [tscScript, '--noEmit', '--skipLibCheck', ...typeRootArgs, '-p', join(parentRepoDir, 'tsconfig.json')],
            { cwd: parentRepoDir, encoding: 'utf8', timeout: 60_000, env: childEnv },
          ).status ?? 1) === 0;
        if (baselineTscOk || !existsSync(join(parentRepoDir, 'tsconfig.json'))) {
          repoTestsExitCode = tscRun.status ?? 1;
          buildTestErrorDetail = `tsc --noEmit failed: ${(tscRun.stdout ?? tscRun.stderr ?? '').slice(0, 240)}`;
        }
      }
    }
    if (repoTestsExitCode === 0 && pkg.scripts?.test && !pkg.scripts.test.includes('no test specified')) {
      const npmExec = resolveSafeNpm();
      const testRun = spawnSync(
        npmExec.command,
        [...npmExec.prefixArgs, 'test', '--', '--passWithNoTests'],
        {
          cwd: params.worktreePath,
          encoding: 'utf8',
          timeout: 60_000,
          env: buildSanitizedChildEnv(npmExec.env, { NODE_PATH: resolvedModulesDir }),
        },
      );
      if ((testRun.status ?? 1) !== 0) {
        const baselineTestOk =
          !existsSync(join(parentRepoDir, 'package.json')) ||
          (spawnSync(
            npmExec.command,
            [...npmExec.prefixArgs, 'test', '--', '--passWithNoTests'],
            {
              cwd: parentRepoDir,
              encoding: 'utf8',
              timeout: 60_000,
              env: buildSanitizedChildEnv(npmExec.env, { NODE_PATH: resolvedModulesDir }),
            },
          ).status ?? 1) === 0;
        if (baselineTestOk) {
          repoTestsExitCode = testRun.status ?? 1;
          buildTestErrorDetail = `npm test failed: ${(testRun.stderr ?? testRun.stdout ?? '').slice(0, 240)}`;
        }
      }
    }
  }

  // Behavioral regression baseline verification on public exports / entrypoints
  const behavioral = verifyBehavioralBaseline(parentRepoDir, params.worktreePath);

  // Query live SonarQube Cloud Quality Gate bound to target repository / branch / commit
  const worktreeHeadRes = spawnSync(gitExec.command, ['-C', params.worktreePath, 'rev-parse', 'HEAD'], {
    encoding: 'utf8',
    env: gitExec.env,
  });
  const worktreeHeadSha = worktreeHeadRes.status === 0 ? worktreeHeadRes.stdout.trim() : undefined;
  const diffHash = sha256Hex(fullDiffRes.stdout ?? '');

  const sonarKey = resolveTargetSonarProjectKey(params.job.repo, params.sonarProjectKey);
  let didRunScan = false;
  if (
    (params.scanWorktreeWithSonar || process.env.NIGHTPROOF_RUN_SONAR_SCANNER === '1') &&
    worktreeHeadSha &&
    porExitCode === 0 &&
    repoTestsExitCode === 0
  ) {
    didRunScan = runWorktreeSonarScan({
      worktreePath: params.worktreePath,
      projectKey: sonarKey,
      commitSha: worktreeHeadSha,
    }).ok;
  }

  const requireCommitMatch =
    params.requireCommitMatch ??
    (!process.env.VITEST && process.env.NIGHTPROOF_ALLOW_UNBOUND_SONAR !== '1');
  const prMatch = params.job.pr_url?.match(/\/pull\/(\d+)/);
  const sonar = await fetchSonarQualityGateStatus(sonarKey, {
    pullRequest: prMatch?.[1],
    branch:
      !prMatch && process.env.NIGHTPROOF_SONAR_BRANCH_ANALYSIS === '1'
        ? (params.job.branch_name ?? undefined)
        : undefined,
    expectedCommitSha: requireCommitMatch ? worktreeHeadSha : undefined,
    pollAttempts: params.sonarPollAttempts ?? (process.env.VITEST ? 1 : didRunScan ? 6 : 3),
    pollIntervalMs: process.env.VITEST ? 0 : didRunScan ? 3000 : 2000,
    skipCache: didRunScan,
  });

  // Independent-lineage LLM code review (uses Groq/OpenRouter chain vs Surgeon Gemini)
  const manifestAndCodeDiff = spawnSync(
    gitExec.command,
    ['-C', params.worktreePath, 'diff', 'HEAD', '--', 'package.json', 'src'],
    { encoding: 'utf8', env: gitExec.env },
  );
  const lockDiff = spawnSync(
    gitExec.command,
    ['-C', params.worktreePath, 'diff', 'HEAD', '--', 'package-lock.json'],
    { encoding: 'utf8', env: gitExec.env },
  );
  const combinedDiff = [
    (manifestAndCodeDiff.stdout ?? '').slice(0, 1800),
    (lockDiff.stdout ?? '').slice(0, 700),
  ]
    .filter(Boolean)
    .join('\n');
  const review = await params.router.complete({
    role: 'GatekeeperVerifier',
    jobId: params.job.job_id,
    systemPrompt:
      'You are an independent-lineage Gatekeeper reviewer. Verify the CVE patch diff addresses the vulnerability without weakening tests or altering public package exports. Always conclude your final line with plain text VERDICT: APPROVE or VERDICT: REJECT.',
    userPrompt: [
      `CVE: ${params.job.cve_id}`,
      `Package: ${params.job.package}@${params.job.installed_version} -> ${params.job.fixed_version ?? 'latest'}`,
      `PoR exit=${porExitCode}, Repo tsc/tests exit=${repoTestsExitCode}, Behavioral=${behavioral.status}, Sonar=${sonar.status} (analysis=${sonar.analysisId ?? 'none'})`,
      `Changed files: ${integrity.changedFiles.join(', ')}`,
      `Diff:\n${combinedDiff}`,
    ].join('\n'),
    maxTokens: 1200,
  });

  const independentReviewVerdict = parseIndependentReviewVerdict(review.text);
  const tirionSessionId = params.surgeonMeta?.tirionSessionId ?? params.job.tirion_session_id ?? null;
  const tirionCompleted =
    params.surgeonMeta?.tirionCompleted ??
    (!process.env.VITEST && process.env.NIGHTPROOF_ALLOW_MOCK_TIRION !== '1' ? false : true);
  const requireCompletedTirion =
    params.requireCompletedTirion ??
    (!process.env.VITEST && process.env.NIGHTPROOF_ALLOW_MOCK_TIRION !== '1');

  const sonarAllows = sonar.status === 'OK';
  const tirionAllows = !requireCompletedTirion || (tirionCompleted && Boolean(tirionSessionId));
  const passed =
    porExitCode === 0 &&
    repoTestsExitCode === 0 &&
    behavioral.status === 'PRESERVED' &&
    sonarAllows &&
    tirionAllows &&
    independentReviewVerdict === 'APPROVE';

  if (passed) {
    params.fsm.transition(
      params.job.job_id,
      'STAGE_4_GATE_VERIFIED',
      {},
      'GatekeeperVerifier',
    );
  }

  return {
    passed,
    porExitCode,
    repoTestsExitCode,
    behavioralStatus: behavioral.status,
    sonarGateStatus: sonar.status,
    sonarProjectKey: sonar.projectKey,
    sonarAnalysisId: sonar.analysisId,
    sonarCommitSha: sonar.commitSha,
    worktreeHeadSha,
    diffHash: params.surgeonMeta?.diffHash ?? diffHash,
    tirionSessionId,
    tirionCompleted,
    tirionProvider: params.surgeonMeta?.tirionProvider ?? null,
    tirionModel: params.surgeonMeta?.tirionModel ?? null,
    independentReviewVerdict,
    changedFiles: integrity.changedFiles,
    reason: passed
      ? `PoR exit 0, repo tests exit 0, behavioral=${behavioral.status}, ${sonar.details}, independent review APPROVE`
      : `Gate failed: porExit=${porExitCode}, repoExit=${repoTestsExitCode}${buildTestErrorDetail ? ` (${buildTestErrorDetail})` : ''}, behavioral=${behavioral.status} (${behavioral.detail}), ${sonar.details}, tirionCompleted=${tirionCompleted}, review=${independentReviewVerdict}`,
  };
}
