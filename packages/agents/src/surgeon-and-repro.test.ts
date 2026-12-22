import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DurableFsmCheckpointer,
  NightProofDb,
  SharedSpendLedger,
  type CveJobRow,
  type ResilientModelRouter,
} from '@nightproof/core';
import type { AstReachabilityReport } from '@nightproof/reachability';
import { prepareWorktreeAndRedRepro } from './repro-architect.js';
import {
  checkVortexHealth,
  executeHeadlessTirionSession,
  resolveTirionBinary,
  resolveTirionProviderConfig,
  runTirionSurgeon,
} from './tirion-surgeon.js';

const tempDirs: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function initTempGitRepo(): string {
  const repoDir = mkdtempSync(join(tmpdir(), 'nightproof-repro-repo-'));
  tempDirs.push(repoDir);

  writeFileSync(
    join(repoDir, 'package.json'),
    JSON.stringify(
      {
        name: 'nightproof-sample-target',
        version: '1.0.0',
        dependencies: { ws: '^7.5.0' },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  writeFileSync(
    join(repoDir, 'package-lock.json'),
    JSON.stringify(
      {
        name: 'nightproof-sample-target',
        lockfileVersion: 3,
        packages: {
          '': { name: 'nightproof-sample-target', dependencies: { ws: '^7.5.0' } },
          'node_modules/ws': { version: '7.5.0' },
        },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  writeFileSync(join(repoDir, 'index.ts'), "import WebSocket from 'ws';\nexport { WebSocket };\n", 'utf8');

  execFileSync('git', ['init'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.email', 'test@nightproof.local'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.name', 'NightProof Test'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['add', '.'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['commit', '-m', 'chore: baseline vulnerable fixture'], { cwd: repoDir, stdio: 'pipe' });

  return repoDir;
}

describe('ReproArchitect & TirionSurgeon Pipeline', () => {
  it('prepares isolated git worktree, proves red baseline, and completes TirionSurgeon upgrade', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'nightproof-surgeon-state-'));
    tempDirs.push(stateDir);
    const repoDir = initTempGitRepo();

    const db = new NightProofDb(join(stateDir, 'nightproof.db'));
    try {
      const shiftId = 's-surgeon-test';
      db.upsertShiftRun({
        shift_id: shiftId,
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 5,
        token_savings_pct: 0,
      });

      const initialJob: CveJobRow = {
        job_id: 'job-cve-ws-test-1',
        shift_id: shiftId,
        repo: 'devprashant19/express-typescript-starter',
        cve_id: 'CVE-2026-99001',
        package: 'ws',
        installed_version: '7.5.0',
        fixed_version: '8.18.0',
        stage: 'STAGE_1_MAPPED',
        cvss: 8.6,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 2,
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: 1,
        attempts: 0,
        error_message: null,
        updated_at: new Date().toISOString(),
      };
      db.upsertJob(initialJob);

      const fsm = new DurableFsmCheckpointer(db, join(stateDir, 'snapshots'));
      const spendLedger = new SharedSpendLedger(db, shiftId, 5.0);

      const astReport: AstReachabilityReport = {
        packageName: 'ws',
        verdict: 'REACHABLE',
        scannedFiles: 1,
        entrypointCount: 1,
        impactedFiles: 1,
        astFanIn: 1,
        avgComplexity: 1,
        astDigest: 'a'.repeat(64),
        callChains: [{ file: 'index.ts', line: 1, symbol: 'WebSocket', kind: 'import' }],
        indeterminateReason: null,
      };

      const repro = prepareWorktreeAndRedRepro(repoDir, initialJob, astReport, fsm);
      expect(repro.redExitCode).not.toBe(0);
      expect(repro.reproHash).toMatch(/^[0-9a-f]{64}$/);
      expect(repro.porTestRelPath).toBe('nightproof.por.job-cve-ws-test-1.mjs');
      expect(db.getJob(initialJob.job_id)?.stage).toBe('STAGE_2_REPRO_RED');

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ vulns: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const mockRouter: ResilientModelRouter = {
        complete: async () => ({
          content: '- Upgraded ws 7.5.0 -> 8.18.0\n- Checked constructor compatibility',
          provider: 'gemini',
          model: 'gemini-2.5-pro',
          promptTokens: 0,
          completionTokens: 0,
        }),
      } as unknown as ResilientModelRouter;

      const stage2Job = db.getJob(initialJob.job_id)!;
      const surgeonResult = await runTirionSurgeon({
        db,
        fsm,
        spendLedger,
        router: mockRouter,
        job: stage2Job,
        worktreePath: repro.worktreePath,
        porTestRelPath: repro.porTestRelPath,
        reproHash: repro.reproHash,
        sessionStorePath: join(stateDir, 'subagents.json'),
        supervisorId: 'sup-test',
        resumeSessionId: 'tirion-resume-001',
      });

      expect(surgeonResult.succeeded).toBe(true);
      expect(surgeonResult.porGreenExitCode).toBe(0);
      expect(surgeonResult.tirionSessionId).toBe('tirion-resume-001');
      expect(surgeonResult.baseCommitSha).toMatch(/^[0-9a-f]{7,40}$/);
      expect(surgeonResult.diffHash).toMatch(/^[0-9a-f]{64}$/);
      expect(surgeonResult.verificationOutcome).toBe('PASSED');
      expect(surgeonResult.vortexPhases.map((p) => p.phase)).toEqual(['guide', 'verify']);

      const upgradedPkg = JSON.parse(readFileSync(join(repro.worktreePath, 'package.json'), 'utf8')) as {
        dependencies: Record<string, string>;
      };
      const upgradedLock = JSON.parse(
        readFileSync(join(repro.worktreePath, 'package-lock.json'), 'utf8'),
      ) as {
        packages: Record<string, { version: string }>;
      };
      expect(upgradedPkg.dependencies.ws).toBe('^8.18.0');
      expect(upgradedLock.packages['node_modules/ws']?.version).toBe('8.18.0');

      const finalJob = db.getJob(initialJob.job_id)!;
      expect(finalJob.stage).toBe('STAGE_3_TIRION_PATCHED');
      expect(finalJob.tirion_session_id).toBe('tirion-resume-001');
      expect(db.listVortexAudits(initialJob.job_id).length).toBeGreaterThanOrEqual(2);

      // Fail-closed: strict production requireCompletedTirion blocks when headless Tirion did not complete
      const strictMissing = await runTirionSurgeon({
        db,
        fsm,
        spendLedger,
        router: mockRouter,
        job: stage2Job,
        worktreePath: repro.worktreePath,
        porTestRelPath: repro.porTestRelPath,
        reproHash: repro.reproHash,
        sessionStorePath: join(stateDir, 'subagents.json'),
        supervisorId: 'sup-test',
        requireCompletedTirion: true,
      });
      expect(strictMissing.succeeded).toBe(false);
      expect(strictMissing.tirionCompleted).toBe(false);
      expect(strictMissing.verificationOutcome).toBe('FAILED');
      expect(strictMissing.reason).toContain('completed headless Tirion session required');
    } finally {
      db.close();
    }
  });

  it('rejects TirionSurgeon invocation when shared dollar budget would be exceeded and checks binary helpers', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'nightproof-budget-state-'));
    tempDirs.push(stateDir);
    const db = new NightProofDb(join(stateDir, 'budget.db'));

    try {
      const shiftId = 's-budget-exceeded';
      db.upsertShiftRun({
        shift_id: shiftId,
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 0.01,
        token_savings_pct: 0,
      });

      const job: CveJobRow = {
        job_id: 'job-budget-1',
        shift_id: shiftId,
        repo: 'devprashant19/fastify-typescript',
        cve_id: 'CVE-2026-99002',
        package: 'ws',
        installed_version: '7.5.0',
        fixed_version: '8.18.0',
        stage: 'STAGE_2_REPRO_RED',
        cvss: 7.5,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 1,
        worktree_path: stateDir,
        branch_name: 'nightproof/job-budget-1',
        pr_url: null,
        tirion_session_id: null,
        repro_hash: 'b'.repeat(64),
        stage_1_runs: 1,
        attempts: 0,
        error_message: null,
        updated_at: new Date().toISOString(),
      };
      db.upsertJob(job);

      const fsm = new DurableFsmCheckpointer(db, join(stateDir, 'snapshots'));
      const spendLedger = new SharedSpendLedger(db, shiftId, 0.01);
      const mockRouter = { complete: async () => ({}) } as unknown as ResilientModelRouter;

      await expect(
        runTirionSurgeon({
          db,
          fsm,
          spendLedger,
          router: mockRouter,
          job,
          worktreePath: stateDir,
          porTestRelPath: 'nightproof.por.job-budget-1.mjs',
          reproHash: 'b'.repeat(64),
          sessionStorePath: join(stateDir, 'subagents.json'),
          supervisorId: 'sup-budget',
        }),
      ).rejects.toThrow();

      const bin = resolveTirionBinary();
      expect(bin === null || typeof bin === 'string').toBe(true);
      const vortex = checkVortexHealth();
      expect(typeof vortex.ok).toBe('boolean');
      expect(typeof vortex.output).toBe('string');

      const prevEnv = {
        GEMINI_API_KEY: process.env.GEMINI_API_KEY,
        GROQ_API_KEY: process.env.GROQ_API_KEY,
        OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
      };
      try {
        delete process.env.GEMINI_API_KEY;
        delete process.env.GROQ_API_KEY;
        delete process.env.OPENROUTER_API_KEY;
        expect(resolveTirionProviderConfig()).toBeNull();
        process.env.OPENROUTER_API_KEY = 'or-test';
        expect(resolveTirionProviderConfig()?.profile).toBe('openrouter');
        process.env.GROQ_API_KEY = 'gq-test';
        expect(resolveTirionProviderConfig()?.profile).toBe('groq');
        process.env.GEMINI_API_KEY = 'gm-test';
        expect(resolveTirionProviderConfig()?.profile).toBe('google');
      } finally {
        for (const [k, v] of Object.entries(prevEnv)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }

      const mockSupervisor = {
        start: vi.fn().mockResolvedValue({ id: 'sub-run-1' }),
        wait: vi
          .fn()
          .mockResolvedValueOnce({
            id: 'sub-run-1',
            result: {
              stdout: [
                'tirion: session sess-headless-1',
                'tool: read_slice package.json',
                JSON.stringify({
                  session_id: 'sess-headless-1',
                  outcome: { status: 'completed' },
                  exit_code: 0,
                  provider: 'google',
                  effective_model: 'gemini-2.5-flash',
                  vortex: { analysis: { findings: 2 } },
                  cost_savings: { saved_tokens: 910 },
                }),
                'tirion: completed in 4s',
              ].join('\n'),
            },
          })
          .mockResolvedValueOnce({
            id: 'sub-run-1',
            result: { stdout: 'non-json-fallback' },
          }),
      };

      const headlessOk = await executeHeadlessTirionSession({
        tirionBin: 'mock-tirion.mjs',
        providerConfig: { profile: 'google', model: 'gemini-2.5-flash', envKey: 'GEMINI_API_KEY', envVal: 'test' },
        supervisor: mockSupervisor as unknown as Parameters<typeof executeHeadlessTirionSession>[0]['supervisor'],
        worktreePath: stateDir,
        briefPath: join(stateDir, 'brief.md'),
        porTestRelPath: 'nightproof.por.test.mjs',
        job,
        resumeSessionId: 'sess_prev_real_1',
        fallbackSessionId: 'sess-fallback',
        defaultSavedTokens: 420,
      });
      expect(headlessOk.sessionId).toBe('sess-headless-1');
      expect(headlessOk.completed).toBe(true);
      expect(headlessOk.provider).toBe('google');
      expect(headlessOk.model).toBe('gemini-2.5-flash');
      expect(headlessOk.vortexFindings).toBe(2);
      expect(headlessOk.savedTokens).toBe(910);

      const headlessFallback = await executeHeadlessTirionSession({
        tirionBin: 'tirion',
        providerConfig: { profile: 'groq', model: 'llama-3.3-70b-versatile', envKey: 'GROQ_API_KEY', envVal: 'test' },
        supervisor: mockSupervisor as unknown as Parameters<typeof executeHeadlessTirionSession>[0]['supervisor'],
        worktreePath: stateDir,
        briefPath: join(stateDir, 'brief.md'),
        porTestRelPath: 'nightproof.por.test.mjs',
        job,
        fallbackSessionId: 'sess-fallback',
        defaultSavedTokens: 420,
      });
      expect(headlessFallback.sessionId).toBe('sess-fallback');
      expect(headlessFallback.savedTokens).toBe(420);

      const resumeSupervisor = {
        start: vi.fn().mockResolvedValueOnce({ id: 'sub-step-1' }).mockResolvedValueOnce({ id: 'sub-step-2' }),
        wait: vi
          .fn()
          .mockResolvedValueOnce({
            id: 'sub-step-1',
            result: {
              stdout: JSON.stringify({
                session_id: 'sess_step_limit_1',
                outcome: { status: 'incomplete' },
                incomplete: { reason: 'step_limit' },
                exit_code: 1,
                provider: 'google',
              }),
            },
          })
          .mockResolvedValueOnce({
            id: 'sub-step-2',
            result: {
              stdout: JSON.stringify({
                session_id: 'sess_step_limit_1',
                outcome: { status: 'completed' },
                exit_code: 0,
                provider: 'google',
                effective_model: 'gemini-2.5-flash',
                cost_savings: { saved_tokens: 777 },
              }),
            },
          }),
      };
      const resumed = await executeHeadlessTirionSession({
        tirionBin: 'mock-tirion.mjs',
        providerConfig: { profile: 'google', model: 'gemini-2.5-flash', envKey: 'GEMINI_API_KEY', envVal: 'test' },
        supervisor: resumeSupervisor as unknown as Parameters<typeof executeHeadlessTirionSession>[0]['supervisor'],
        worktreePath: stateDir,
        briefPath: join(stateDir, 'brief.md'),
        porTestRelPath: 'nightproof.por.test.mjs',
        job,
        fallbackSessionId: 'sess-fallback',
        defaultSavedTokens: 420,
      });
      expect(resumed.completed).toBe(true);
      expect(resumed.sessionId).toBe('sess_step_limit_1');
      expect(resumed.savedTokens).toBe(777);
      expect(resumeSupervisor.start).toHaveBeenCalledTimes(2);
    } finally {
      db.close();
    }
  });
});
