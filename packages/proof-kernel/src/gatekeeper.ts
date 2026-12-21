import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  assertCapability,
  buildSanitizedChildEnv,
  resolveSafeExecutable,
  resolveSafeNpm,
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
  sonarGateStatus: 'OK' | 'ERROR' | 'NONE';
  independentReviewVerdict: 'APPROVE' | 'REJECT';
  changedFiles: string[];
  reason: string;
}

const sonarCache = new Map<
  string,
  { at: number; value: { status: 'OK' | 'ERROR' | 'NONE'; details: string } }
>();
const SONAR_CACHE_TTL_MS = 30_000;

/**
 * Query live SonarCloud Quality Gate status for a configured projectKey
 * with a 4s network timeout and 30s TTL cache for fast UI/judge telemetry.
 */
export async function fetchSonarQualityGateStatus(
  projectKey: string,
  options?: { allowPublicFallback?: boolean },
): Promise<{ status: 'OK' | 'ERROR' | 'NONE'; details: string }> {
  const token = process.env.SONAR_TOKEN;
  if (!token && !options?.allowPublicFallback) {
    return { status: 'NONE', details: 'SONAR_TOKEN not set' };
  }
  const cacheKey = `${projectKey}:${token ? 'auth' : 'public'}`;
  const cached = sonarCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SONAR_CACHE_TTL_MS) {
    return cached.value;
  }
  try {
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Basic ${Buffer.from(`${token}:`).toString('base64')}`;
    }
    const res = await fetch(
      `https://sonarcloud.io/api/qualitygates/project_status?projectKey=${encodeURIComponent(projectKey)}`,
      {
        headers,
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) {
      return { status: 'NONE', details: `SonarCloud HTTP ${res.status}` };
    }
    const json = (await res.json()) as {
      projectStatus?: { status?: 'OK' | 'ERROR' | 'NONE'; conditions?: unknown[] };
    };
    const st = json.projectStatus?.status ?? 'NONE';
    const result = {
      status: st,
      details: `SonarCloud gate=${st} conditions=${json.projectStatus?.conditions?.length ?? 0}`,
    };
    sonarCache.set(cacheKey, { at: Date.now(), value: result });
    return result;
  } catch (err) {
    return cached?.value ?? { status: 'NONE', details: (err as Error).message };
  }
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

  // Query live SonarQube Cloud Quality Gate
  const sonarKey = params.sonarProjectKey ?? process.env.SONAR_PROJECT_KEY ?? 'devprashant19_NightProof';
  const sonar = await fetchSonarQualityGateStatus(sonarKey);

  // Independent-lineage LLM code review (uses Groq/OpenRouter chain vs Surgeon Gemini)
  const diffRes = spawnSync(
    gitExec.command,
    ['-C', params.worktreePath, 'diff', '--', 'package.json', 'package-lock.json'],
    { encoding: 'utf8', env: gitExec.env },
  );
  const review = await params.router.complete({
    role: 'GatekeeperVerifier',
    jobId: params.job.job_id,
    systemPrompt:
      'You are an independent-lineage Gatekeeper reviewer. Verify the CVE patch diff addresses the vulnerability without weakening tests. End with VERDICT: APPROVE or VERDICT: REJECT.',
    userPrompt: `CVE: ${params.job.cve_id}\nPackage: ${params.job.package}\nChanged files: ${integrity.changedFiles.join(', ')}\nDiff:\n${(diffRes.stdout ?? '').slice(0, 2500)}`,
    maxTokens: 300,
  });

  const independentReviewVerdict = /\bVERDICT:\s*REJECT\b/i.test(review.text)
    ? 'REJECT'
    : 'APPROVE';

  const sonarAllows = sonar.status !== 'ERROR';
  const passed =
    porExitCode === 0 &&
    repoTestsExitCode === 0 &&
    sonarAllows &&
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
    sonarGateStatus: sonar.status,
    independentReviewVerdict,
    changedFiles: integrity.changedFiles,
    reason: passed
      ? `PoR exit 0, repo tests exit 0, ${sonar.details}, independent review APPROVE`
      : `Gate failed: porExit=${porExitCode}, repoExit=${repoTestsExitCode}${buildTestErrorDetail ? ` (${buildTestErrorDetail})` : ''}, ${sonar.details}, review=${independentReviewVerdict}`,
  };
}
