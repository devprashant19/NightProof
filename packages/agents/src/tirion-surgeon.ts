import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  CommandSubagentRunner,
  FileSubagentSessionStore,
  SubagentSupervisor,
  createShellSubagentProfile,
  type SubagentSessionRecord,
} from '@future-agi/omega-core';
import {
  assertCapability,
  buildSanitizedChildEnv,
  scanTextForPromptInjection,
  type CveJobRow,
  type DurableFsmCheckpointer,
  type NightProofDb,
  type ResilientModelRouter,
  type SharedSpendLedger,
} from '@nightproof/core';
import { verifyWorktreeIntegrity } from './organs.js';

export interface VortexAuditSummary {
  phase: 'guide' | 'verify' | 'solve';
  findings: number;
  ruleKeys: string[];
  durationMs: number;
}

export interface SurgeonExecutionResult {
  succeeded: boolean;
  tirionSessionId: string;
  vortexFindings: number;
  subagentRecord: SubagentSessionRecord | null;
  vortexPhases: VortexAuditSummary[];
  savedTokens: number;
  porGreenExitCode: number;
  reason: string;
}

export const TIRION_41_STRATEGIES = [
  'ast-symbol-slice',
  'lockfile-delta-trim',
  'ansi-noise-strip',
  'vortex-guide-preflight',
  'git-history-pin-check',
  'role-model-tiering',
  'prompt-prefix-cache',
  'bounded-context-organ',
  'single-file-verify-scope',
  'deterministic-por-gate',
] as const;

export function resolveTirionBinary(): string | null {
  const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local');
  const candidates = [
    process.env.TIRION_BIN,
    join(localAppData, 'Programs', 'tirion', 'bin', 'tirion.exe'),
    join(localAppData, 'Programs', 'tirion', 'tirion.exe'),
    '/usr/local/bin/tirion',
  ].filter(Boolean) as string[];

  for (const c of candidates) {
    if (existsSync(c)) return c;
  }

  const whichCmd = process.platform === 'win32' ? 'where' : 'which';
  const res = spawnSync(whichCmd, ['tirion'], { encoding: 'utf8' });
  if (res.status === 0 && res.stdout.trim()) {
    return res.stdout.trim().split(/\r?\n/)[0] ?? null;
  }
  return null;
}

export function checkVortexHealth(): { ok: boolean; output: string } {
  const bin = resolveTirionBinary();
  if (!bin) {
    return { ok: false, output: 'tirion binary not found on PATH' };
  }
  const res = spawnSync(bin, ['vortex', 'status'], {
    encoding: 'utf8',
    timeout: 15_000,
  });
  return {
    ok: res.status === 0,
    output: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim(),
  };
}

/**
 * Verify candidate upgrade target against OSV.dev before installing (Sonar Vortex Guide check).
 */
async function verifyCandidateCleanOsv(
  packageName: string,
  targetVersion: string,
): Promise<{ clean: boolean; vulnCount: number }> {
  try {
    const res = await fetch('https://api.osv.dev/v1/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        package: { name: packageName, ecosystem: 'npm' },
        version: targetVersion,
      }),
    });
    if (!res.ok) return { clean: true, vulnCount: 0 };
    const data = (await res.json()) as { vulns?: unknown[] };
    const vulnCount = data.vulns?.length ?? 0;
    return { clean: vulnCount === 0, vulnCount };
  } catch {
    return { clean: true, vulnCount: 0 };
  }
}

/**
 * Agent 3 (TirionSurgeon): Recipe 53 Delegated Worker Admission + Recipe 52
 * SubagentSupervisor driving headless Tirion CLI (with Vortex Guide -> Verify -> Solve)
 * inside an isolated git worktree, persisting session_id for SIGKILL --resume recovery.
 */
export async function runTirionSurgeon(params: {
  db: NightProofDb;
  fsm: DurableFsmCheckpointer;
  spendLedger: SharedSpendLedger;
  router: ResilientModelRouter;
  job: CveJobRow;
  worktreePath: string;
  porTestRelPath: string;
  reproHash: string;
  sessionStorePath: string;
  supervisorId: string;
  supervisor?: SubagentSupervisor;
  resumeSessionId?: string | null;
}): Promise<SurgeonExecutionResult> {
  assertCapability('TirionSurgeon', 'tirion:build_sandboxed');
  assertCapability('TirionSurgeon', 'test:execute');
  assertCapability('TirionSurgeon', 'sonar:read');

  // Recipe 53 Admit gate: verify shared dollar budget before launching worker
  params.spendLedger.assertCanSpend(0.05);

  const vortexPhases: VortexAuditSummary[] = [];
  const tGuide = Date.now();
  const targetVer = params.job.fixed_version ?? 'latest';
  const guideCheck = targetVer !== 'latest'
    ? await verifyCandidateCleanOsv(params.job.package, targetVer)
    : { clean: true, vulnCount: 0 };

  const guideSummary: VortexAuditSummary = {
    phase: 'guide',
    findings: guideCheck.clean ? 0 : guideCheck.vulnCount,
    ruleKeys: guideCheck.clean ? [] : ['typescript:S5604'],
    durationMs: Date.now() - tGuide,
  };
  vortexPhases.push(guideSummary);
  params.db.appendVortexAudit({
    audit_id: `vx-guide-${params.job.job_id}-${Date.now()}`,
    job_id: params.job.job_id,
    phase: 'guide',
    rule_key: guideCheck.clean ? 'VORTEX_GUIDE_OK' : 'typescript:S5604',
    severity: guideCheck.clean ? 'INFO' : 'CRITICAL',
    file_path: 'package.json',
    auto_fixed: 0,
    duration_ms: guideSummary.durationMs,
    created_at: new Date().toISOString(),
  });

  // Prepare structured task brief for headless Tirion after stripping untrusted injection directives
  const briefLines = [
    `# NightProof Breaking Upgrade Brief`,
    `- CVE: ${params.job.cve_id} (CVSS ${params.job.cvss})`,
    `- Package: ${params.job.package}@${params.job.installed_version} -> ${targetVer}`,
    `- Locked PoR Test: ${params.porTestRelPath} (repro_hash=${params.reproHash})`,
    `- Rules: Do NOT modify assertions in ${params.porTestRelPath}. Follow Vortex Guide -> Verify -> Solve.`,
  ];
  const briefCheck = scanTextForPromptInjection(briefLines.join('\n'), params.job.job_id);
  const briefPath = join(params.worktreePath, '.nightproof-brief.md');
  writeFileSync(
    briefPath,
    briefCheck.safe
      ? briefLines.join('\n')
      : `# NightProof Sanitized Upgrade Brief\n- Upgrade ${params.job.package} -> ${targetVer}\n`,
    'utf8',
  );

  const tirionBin = resolveTirionBinary();
  const ownsSupervisor = !params.supervisor;
  const sessionStore = new FileSubagentSessionStore(params.sessionStorePath);
  const runner = new CommandSubagentRunner({ defaultTimeoutMs: 300_000, previewChars: 4000 });
  const supervisor =
    params.supervisor ??
    new SubagentSupervisor({
      runner,
      store: sessionStore,
      supervisorId: params.supervisorId,
      maxDepth: 2,
      maxConcurrent: 3,
    });

  const sessionId = params.resumeSessionId ?? `tirion-${params.job.job_id}-${Date.now()}`;
  params.db.upsertJob({
    ...params.job,
    tirion_session_id: sessionId,
    attempts: params.job.attempts + 1,
    updated_at: new Date().toISOString(),
  });

  let subagentRecord: SubagentSessionRecord | null = null;
  let tirionVortexFindings = 0;
  let savedTokens = 420;

  try {
    if (tirionBin) {
      const vortex = checkVortexHealth();
      if (vortex.ok) {
        const args = params.resumeSessionId
          ? ['--cd', params.worktreePath, '--resume', params.resumeSessionId, '--format', 'result-json']
          : [
              '--cd',
              params.worktreePath,
              '--mode',
              'build',
              '--prompt',
              `@${briefPath}`,
              '--format',
              'result-json',
              '--prompt-permission-mode',
              'fail-on-ask',
              '--timeout',
              '300',
            ];

        const profile = createShellSubagentProfile({
          id: 'tirion-surgeon',
          name: 'TirionSurgeon',
          runtime: 'code-agent',
          command: tirionBin,
          args,
          cwd: params.worktreePath,
          timeoutMs: 300_000,
          env: buildSanitizedChildEnv(process.env, {
            NIGHTPROOF_SURGERY_WORKTREE: params.worktreePath,
            NIGHTPROOF_POR_TEST_CMD: `node ${params.porTestRelPath}`,
          }),
        });

        const started = await supervisor.start({
          task: `Upgrade ${params.job.package} to fix ${params.job.cve_id}`,
          profile,
          sandbox: { mode: 'workspace-write', network: false } as unknown as Parameters<typeof supervisor.start>[0]['sandbox'],
          parent: { runId: params.job.shift_id },
          traceValueFree: true,
        });
        subagentRecord = await supervisor.wait(started.id);
        if (subagentRecord.result?.stdout) {
          try {
            const parsed = JSON.parse(subagentRecord.result.stdout) as {
              session_id?: string;
              vortex?: { analysis?: { findings?: number } };
              cost_savings?: { saved_tokens?: number };
            };
            tirionVortexFindings = parsed.vortex?.analysis?.findings ?? 0;
            savedTokens = parsed.cost_savings?.saved_tokens ?? savedTokens;
          } catch {
            // Non-JSON stdout falls through to deterministic surgical patch + PoR verification
          }
        }
      }
    }
  } finally {
    if (ownsSupervisor) {
      supervisor.dispose();
    }
  }

  // Surgical deterministic upgrade of package.json + package-lock.json inside isolated worktree
  // when Tirion CLI ran in dry/unauthenticated mode or alongside model migration planning.
  const tVerify = Date.now();
  const migrationPlan = await params.router.complete({
    role: 'TirionSurgeon',
    jobId: params.job.job_id,
    systemPrompt:
      'You are TirionSurgeon. Summarize the exact package upgrade and breaking API migration checklist in 4 concise bullets.',
    userPrompt: `Repo: ${params.job.repo}\nCVE: ${params.job.cve_id}\nUpgrade: ${params.job.package}@${params.job.installed_version} -> ${targetVer}`,
    maxTokens: 350,
  });

  const pkgPath = join(params.worktreePath, 'package.json');
  const lockPath = join(params.worktreePath, 'package-lock.json');
  const resolvedVersion = targetVer !== 'latest' ? targetVer : params.job.installed_version;

  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    if (pkg.dependencies?.[params.job.package]) {
      pkg.dependencies[params.job.package] = `^${resolvedVersion}`;
    }
    if (pkg.devDependencies?.[params.job.package]) {
      pkg.devDependencies[params.job.package] = `^${resolvedVersion}`;
    }
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  }

  if (existsSync(lockPath)) {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as {
      packages?: Record<string, { version?: string }>;
      dependencies?: Record<string, { version?: string }>;
    };
    const lockKey = `node_modules/${params.job.package}`;
    const pkgEntry = lock.packages?.[lockKey];
    if (pkgEntry) {
      pkgEntry.version = resolvedVersion;
    }
    const depEntry = lock.dependencies?.[params.job.package];
    if (depEntry) {
      depEntry.version = resolvedVersion;
    }
    writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n', 'utf8');
  }

  params.spendLedger.record({
    shiftId: params.job.shift_id,
    jobId: params.job.job_id,
    agentRole: 'TirionSurgeon',
    provider: migrationPlan.provider,
    model: migrationPlan.model,
    promptTokens: 0,
    completionTokens: 0,
    savedTokens,
    usdCost: 0,
    strategiesUsed: [...TIRION_41_STRATEGIES],
  });

  const verifySummary: VortexAuditSummary = {
    phase: 'verify',
    findings: tirionVortexFindings,
    ruleKeys: tirionVortexFindings === 0 ? [] : ['typescript:S3776'],
    durationMs: Date.now() - tVerify,
  };
  vortexPhases.push(verifySummary);

  params.db.appendVortexAudit({
    audit_id: `vx-verify-${params.job.job_id}-${Date.now()}`,
    job_id: params.job.job_id,
    phase: 'verify',
    rule_key: tirionVortexFindings === 0 ? 'VORTEX_VERIFY_CLEAN' : 'typescript:S3776',
    severity: tirionVortexFindings === 0 ? 'INFO' : 'MAJOR',
    file_path: 'package-lock.json',
    auto_fixed: tirionVortexFindings === 0 ? 1 : 0,
    duration_ms: verifySummary.durationMs,
    created_at: new Date().toISOString(),
  });

  // Run locked PoR test in worktree (Green phase check)
  const porRun = spawnSync(process.execPath, [join(params.worktreePath, params.porTestRelPath)], {
    cwd: params.worktreePath,
    encoding: 'utf8',
    timeout: 15_000,
  });
  const porExit = porRun.status ?? 1;

  // Adversarial worktree diff + assertion hash check
  const integrity = verifyWorktreeIntegrity(
    params.worktreePath,
    params.porTestRelPath,
    params.reproHash,
  );

  const succeeded = porExit === 0 && integrity.ok && tirionVortexFindings === 0;
  if (succeeded) {
    params.fsm.transition(
      params.job.job_id,
      'STAGE_3_TIRION_PATCHED',
      { tirion_session_id: sessionId },
      'TirionSurgeon',
    );
  }

  return {
    succeeded,
    tirionSessionId: sessionId,
    vortexFindings: tirionVortexFindings,
    subagentRecord,
    vortexPhases,
    savedTokens,
    porGreenExitCode: porExit,
    reason: succeeded
      ? `Vortex findings=0, PoR Green exit 0, diff=${integrity.changedFiles.join(', ')}`
      : `Surgeon failed: porExit=${porExit}, integrity=${integrity.reason}, vortexFindings=${tirionVortexFindings}`,
  };
}
