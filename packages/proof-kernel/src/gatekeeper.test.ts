import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DurableFsmCheckpointer,
  NightProofDb,
  ResilientModelRouter,
  SharedSpendLedger,
  sha256Hex,
} from '@nightproof/core';
import { extractAssertionLines } from '@nightproof/agents';
import {
  ProducerLineageConflictError,
  fetchSonarQualityGateStatus,
  parseIndependentReviewVerdict,
  resolveTargetSonarProjectKey,
  runIndependentGatekeeper,
  verifyBehavioralBaseline,
} from './gatekeeper.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('GatekeeperVerifier', () => {
  it('enforces independent producer lineage, integrity checks, and SonarCloud token fallback', async () => {
    const prevToken = process.env.SONAR_TOKEN;
    delete process.env.SONAR_TOKEN;
    const missing = await fetchSonarQualityGateStatus('devprashant19_NightProof');
    expect(missing.status).toBe('NONE');
    if (prevToken) process.env.SONAR_TOKEN = prevToken;

    const err = new ProducerLineageConflictError('same-model', 'same-model');
    expect(err.name).toBe('ProducerLineageConflictError');
    expect(err.message).toContain('producer-lineage-conflict');

    const dir = mkdtempSync(join(tmpdir(), 'nightproof-gk-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'gk.db'));
    const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));
    const ledger = new SharedSpendLedger(db, 's-gk', 2);
    const router = new ResilientModelRouter(ledger, 's-gk');

    const baseJob = {
      job_id: 'job-gk-1',
      shift_id: 's-gk',
      repo: 'devprashant19/demo',
      cve_id: 'CVE-2025-9999',
      package: 'lodash',
      installed_version: '4.17.20',
      fixed_version: '4.17.21',
      cvss: 8.1,
      reachable: 1,
      reachability_status: 'REACHABLE' as const,
      blast_radius: 12,
      stage: 'STAGE_3_TIRION_PATCHED' as const,
      worktree_path: dir,
      branch_name: 'nightproof/job-gk-1',
      pr_url: null,
      tirion_session_id: 'sess-1',
      repro_hash: 'expected-sha',
      stage_1_runs: 1,
      attempts: 1,
      error_message: null,
      updated_at: new Date().toISOString(),
    };

    try {
      await expect(
        runIndependentGatekeeper({
          db,
          fsm,
          router,
          job: baseJob,
          worktreePath: dir,
          porTestRelPath: 'nonexistent.test.ts',
          reproHash: 'expected-sha',
          surgeonLineage: 'gemini-tirion',
          gatekeeperLineage: 'gemini-tirion',
        }),
      ).rejects.toThrow(ProducerLineageConflictError);

      writeFileSync(join(dir, 'por.test.ts'), 'expect(1).toBe(1);\n', 'utf8');
      const failedIntegrity = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job: baseJob,
        worktreePath: dir,
        porTestRelPath: 'por.test.ts',
        reproHash: 'expected-sha',
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
      });
      expect(failedIntegrity.passed).toBe(false);

      // Verify SonarCloud TTL cache and timeout fallback cleanly
      process.env.SONAR_TOKEN = 'test-sonar-token';
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ projectStatus: { status: 'OK', conditions: [1, 2] } }),
      });
      vi.stubGlobal('fetch', fetchMock);
      const first = await fetchSonarQualityGateStatus('sonar-cache-test-key');
      const second = await fetchSonarQualityGateStatus('sonar-cache-test-key');
      expect(first.status).toBe('OK');
      expect(second.status).toBe('OK');
      expect(fetchMock).toHaveBeenCalledTimes(2);

      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
      const fallback = await fetchSonarQualityGateStatus('sonar-err-key');
      expect(fallback.status).toBe('NONE');

      // Verify allowPublicFallback queries SonarCloud cleanly even when SONAR_TOKEN is absent
      delete process.env.SONAR_TOKEN;
      const publicMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ projectStatus: { status: 'OK', conditions: [1, 2, 3] } }),
      });
      vi.stubGlobal('fetch', publicMock);
      const pubRes = await fetchSonarQualityGateStatus('public-key', { allowPublicFallback: true });
      expect(pubRes.status).toBe('OK');
      expect(pubRes.details).toContain('conditions=3');

      vi.unstubAllGlobals();
      if (prevToken) process.env.SONAR_TOKEN = prevToken;
      else delete process.env.SONAR_TOKEN;
    } finally {
      db.close();
    }
  });

  it('passes STAGE_4_GATE_VERIFIED when PoR passes, Sonar gate is OK, and independent reviewer approves, and rejects REJECT verdict', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-gk-pass-'));
    tempDirs.push(dir);
    const worktreeDir = join(dir, 'wt');
    execFileSync('git', ['init', worktreeDir], { stdio: 'pipe' });
    execFileSync('git', ['-C', worktreeDir, 'config', 'user.email', 'test@nightproof.local'], { stdio: 'pipe' });
    execFileSync('git', ['-C', worktreeDir, 'config', 'user.name', 'NightProof Test'], { stdio: 'pipe' });
    writeFileSync(join(worktreeDir, 'package.json'), '{"name":"demo","dependencies":{"ws":"^7.5.0"}}\n', 'utf8');
    writeFileSync(join(worktreeDir, 'package-lock.json'), '{"packages":{"node_modules/ws":{"version":"7.5.0"}}}\n', 'utf8');
    execFileSync('git', ['-C', worktreeDir, 'add', '.'], { stdio: 'pipe' });
    execFileSync('git', ['-C', worktreeDir, 'commit', '-m', 'chore: baseline'], { stdio: 'pipe' });

    // Apply upgraded package + PoR green script with matching assertion hash
    writeFileSync(join(worktreeDir, 'package.json'), '{"name":"demo","dependencies":{"ws":"^8.18.0"}}\n', 'utf8');
    writeFileSync(join(worktreeDir, 'package-lock.json'), '{"packages":{"node_modules/ws":{"version":"8.18.0"}}}\n', 'utf8');
    const porRel = 'nightproof.por.job-gk-pass.mjs';
    const porCode = "import assert from 'node:assert/strict';\nassert.equal(1 + 1, 2);\n";
    writeFileSync(join(worktreeDir, porRel), porCode, 'utf8');
    const reproHash = sha256Hex(extractAssertionLines(porCode));

    const db = new NightProofDb(join(dir, 'gk-pass.db'));
    const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));
    db.upsertShiftRun({
      shift_id: 's-gk-pass',
      started_at: new Date().toISOString(),
      status: 'running',
      crash_count: 0,
      recovered_count: 0,
      total_usd: 0,
      max_run_usd: 5,
      token_savings_pct: 0,
    });
    const job = {
      job_id: 'job-gk-pass',
      shift_id: 's-gk-pass',
      repo: 'devprashant19/demo',
      cve_id: 'CVE-2026-7777',
      package: 'ws',
      installed_version: '7.5.0',
      fixed_version: '8.18.0',
      cvss: 8.4,
      reachable: 1,
      reachability_status: 'REACHABLE' as const,
      blast_radius: 10,
      stage: 'STAGE_3_TIRION_PATCHED' as const,
      worktree_path: worktreeDir,
      branch_name: 'nightproof/job-gk-pass',
      pr_url: null,
      tirion_session_id: 'sess-pass',
      repro_hash: reproHash,
      stage_1_runs: 1,
      attempts: 1,
      error_message: null,
      updated_at: new Date().toISOString(),
    };
    db.upsertJob(job);

    const ledger = new SharedSpendLedger(db, 's-gk-pass', 5);
    const router = new ResilientModelRouter(ledger, 's-gk-pass');
    const prevToken = process.env.SONAR_TOKEN;
    process.env.SONAR_TOKEN = 'test-sonar-token';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ projectStatus: { status: 'OK', conditions: [1, 2, 3, 4, 5, 6] } }),
      }),
    );

    try {
      const completeSpy = vi.spyOn(router, 'complete').mockResolvedValueOnce({
        text: 'Upgrade verified cleanly. VERDICT: REJECT',
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        promptTokens: 0,
        completionTokens: 0,
        usdCost: 0,
        attempts: 1,
      });

      const rejected = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-pass-test',
      });
      expect(rejected.passed).toBe(false);
      expect(rejected.independentReviewVerdict).toBe('REJECT');

      completeSpy.mockResolvedValue({
        text: 'Lockfile upgrade and PoR verified. VERDICT: APPROVE',
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        promptTokens: 0,
        completionTokens: 0,
        usdCost: 0,
        attempts: 1,
      });

      const approved = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-pass-test',
      });
      expect(approved.passed).toBe(true);
      expect(approved.sonarGateStatus).toBe('OK');
      expect(approved.independentReviewVerdict).toBe('APPROVE');
      expect(db.getJob('job-gk-pass')?.stage).toBe('STAGE_4_GATE_VERIFIED');

      // Cheat-guard refusal inside runIndependentGatekeeper when a tracked test file adds .skip
      writeFileSync(join(worktreeDir, 'smoke.test.mjs'), 'import assert from "node:assert"; assert.ok(1);\n', 'utf8');
      execFileSync('git', ['-C', worktreeDir, 'add', 'smoke.test.mjs'], { stdio: 'pipe' });
      execFileSync('git', ['-C', worktreeDir, 'commit', '-m', 'chore: add tracked test'], { stdio: 'pipe' });
      writeFileSync(join(worktreeDir, 'smoke.test.mjs'), 'it.skip("bypassed", () => {});\n', 'utf8');
      const cheatRefused = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-pass-test',
      });
      expect(cheatRefused.passed).toBe(false);
      expect(cheatRefused.reason).toContain('cheat-guard-refused');

      // Reset smoke.test.mjs and verify Gatekeeper catches failing tsc & failing npm test cleanly
      execFileSync('git', ['-C', worktreeDir, 'checkout', '--', 'smoke.test.mjs'], { stdio: 'pipe' });
      mkdirSync(join(worktreeDir, 'node_modules', 'typescript', 'bin'), { recursive: true });
      writeFileSync(join(worktreeDir, 'tsconfig.json'), '{"compilerOptions":{"strict":true}}\n', 'utf8');
      writeFileSync(join(worktreeDir, 'node_modules', 'typescript', 'bin', 'tsc'), 'process.exit(2);\n', 'utf8');
      const tscFail = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-pass-test',
      });
      expect(tscFail.passed).toBe(false);
      expect(tscFail.reason).toContain('tsc --noEmit failed');

      writeFileSync(join(worktreeDir, 'node_modules', 'typescript', 'bin', 'tsc'), 'process.exit(0);\n', 'utf8');
      writeFileSync(
        join(worktreeDir, 'package.json'),
        '{"name":"demo","scripts":{"test":"node -e \\"process.exit(1)\\""},"dependencies":{"ws":"^8.18.0"}}\n',
        'utf8',
      );
      const testFail = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-pass-test',
      });
      expect(testFail.passed).toBe(false);
      expect(testFail.reason).toContain('npm test failed');

      // When parentRepoDir also has failing baseline tests, pre-existing test setup gap does not trigger false block
      const nestedRoot = mkdtempSync(join(tmpdir(), 'nightproof-parent-base-'));
      tempDirs.push(nestedRoot);
      const wtDir = join(nestedRoot, '.worktrees', 'job-b');
      mkdirSync(join(wtDir, 'node_modules', 'typescript', 'bin'), { recursive: true });
      mkdirSync(join(wtDir, 'node_modules', '@types'), { recursive: true });
      writeFileSync(join(nestedRoot, 'package.json'), '{"name":"root","scripts":{"test":"node -e \\"process.exit(1)\\""}}', 'utf8');
      writeFileSync(join(nestedRoot, 'tsconfig.json'), '{"compilerOptions":{"strict":true}}', 'utf8');
      execFileSync('git', ['init', wtDir], { stdio: 'pipe' });
      execFileSync('git', ['-C', wtDir, 'config', 'user.email', 'test@nightproof.local'], { stdio: 'pipe' });
      execFileSync('git', ['-C', wtDir, 'config', 'user.name', 'NightProof Test'], { stdio: 'pipe' });
      writeFileSync(join(wtDir, 'package.json'), '{"name":"root","scripts":{"test":"node -e \\"process.exit(1)\\""}}', 'utf8');
      writeFileSync(join(wtDir, 'package-lock.json'), '{"packages":{"node_modules/ws":{"version":"7.5.0"}}}', 'utf8');
      writeFileSync(join(wtDir, 'tsconfig.json'), '{"compilerOptions":{"strict":true}}', 'utf8');
      writeFileSync(join(wtDir, 'node_modules', 'typescript', 'bin', 'tsc'), 'process.exit(0);\n', 'utf8');
      writeFileSync(join(wtDir, porRel), porCode, 'utf8');
      execFileSync('git', ['-C', wtDir, 'add', 'package.json', 'package-lock.json', 'tsconfig.json'], { stdio: 'pipe' });
      execFileSync('git', ['-C', wtDir, 'commit', '-m', 'chore: init nested'], { stdio: 'pipe' });
      writeFileSync(join(wtDir, 'package-lock.json'), '{"packages":{"node_modules/ws":{"version":"8.18.0"}}}', 'utf8');

      const baselineBypassed = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job: { ...job, worktree_path: wtDir },
        worktreePath: wtDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-pass-test',
      });
      expect(baselineBypassed.passed).toBe(true);

      // Fail-closed: empty/ambiguous review becomes UNRESOLVED and blocks promotion
      expect(parseIndependentReviewVerdict('')).toBe('UNRESOLVED');
      expect(parseIndependentReviewVerdict('Patch looks okay maybe')).toBe('UNRESOLVED');
      expect(parseIndependentReviewVerdict('Looks clean. VERDICT: APPROVE')).toBe('APPROVE');
      expect(parseIndependentReviewVerdict('VERDICT: REJECT')).toBe('REJECT');

      completeSpy.mockResolvedValueOnce({
        text: '',
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        promptTokens: 0,
        completionTokens: 0,
        usdCost: 0,
        attempts: 1,
      });
      const unresolvedReview = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-pass-test',
      });
      expect(unresolvedReview.passed).toBe(false);
      expect(unresolvedReview.independentReviewVerdict).toBe('UNRESOLVED');

      // Fail-closed: missing/NONE/commit-mismatched SonarCloud gate MUST block promotion
      expect(resolveTargetSonarProjectKey('devprashant19/lyricstify')).toBe('devprashant19_lyricstify');
      expect(
        resolveTargetSonarProjectKey('devprashant19/lyricstify', undefined, {
          SONAR_TARGET_PROJECTS_JSON: '{"devprashant19/lyricstify":"custom_lyric_key"}',
        }),
      ).toBe('custom_lyric_key');

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ projectStatus: { status: 'NONE', conditions: [] } }),
        }),
      );
      const sonarNone = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-none-test',
      });
      expect(sonarNone.passed).toBe(false);
      expect(sonarNone.sonarGateStatus).toBe('NONE');

      // Fail-closed: production requireCompletedTirion blocks mock/incomplete Tirion sessions
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async (u: string | URL) => {
          const urlStr = String(u);
          if (urlStr.includes('project_analyses/search')) {
            return {
              ok: true,
              json: async () => ({ analyses: [{ key: 'AYxAnalysis123', revision: 'deadbeef1234' }] }),
            };
          }
          return {
            ok: true,
            json: async () => ({ projectStatus: { status: 'OK', conditions: [1, 2] } }),
          };
        }),
      );
      const commitMismatch = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-mismatch-key',
        requireCommitMatch: true,
      });
      expect(commitMismatch.passed).toBe(false);
      expect(commitMismatch.sonarGateStatus).toBe('NONE');
      expect(commitMismatch.sonarAnalysisId).toBe('AYxAnalysis123');

      const missingTirion = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job,
        worktreePath: worktreeDir,
        porTestRelPath: porRel,
        reproHash,
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
        sonarProjectKey: 'gk-tirion-req',
        requireCompletedTirion: true,
        surgeonMeta: { tirionCompleted: false, tirionSessionId: 'fallback-only' },
      });
      expect(missingTirion.passed).toBe(false);
      expect(missingTirion.tirionCompleted).toBe(false);

      // Fail-closed: missing analysisId or commitSha when requireCommitMatch=true rejects Sonar OK
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ projectStatus: { status: 'OK', conditions: [1, 2] } }),
        }),
      );
      const missingMeta = await fetchSonarQualityGateStatus('gk-missing-meta', {
        expectedCommitSha: 'abcdef123456',
      });
      expect(missingMeta.status).toBe('NONE');
      expect(missingMeta.details).toContain('missing_sonar_analysis_metadata');

      // Polling retries when first attempt is NONE and passes once analysisId + commitSha match
      let pollCall = 0;
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async (u: string | URL) => {
          const urlStr = String(u);
          if (urlStr.includes('project_analyses/search')) {
            return {
              ok: true,
              json: async () => ({ analyses: [{ key: 'AY_POLL_1', revision: 'deadbeef9999' }] }),
            };
          }
          pollCall += 1;
          return {
            ok: true,
            json: async () => ({
              projectStatus: { status: pollCall === 1 ? 'NONE' : 'OK', conditions: [1] },
            }),
          };
        }),
      );
      const polledOk = await fetchSonarQualityGateStatus('gk-poll-ok', {
        expectedCommitSha: 'deadbeef9999',
        pollAttempts: 2,
        pollIntervalMs: 0,
      });
      expect(polledOk.status).toBe('OK');
      expect(polledOk.analysisId).toBe('AY_POLL_1');

      // Behavioral contract regression check catches stripped main/exports entrypoint
      expect(verifyBehavioralBaseline(nestedRoot, wtDir).status).toBe('PRESERVED');
      writeFileSync(join(nestedRoot, 'package.json'), '{"name":"root","main":"dist/index.js","scripts":{"test":"exit 0"}}', 'utf8');
      writeFileSync(join(wtDir, 'package.json'), '{"name":"root","main":"dist/changed.js","scripts":{"test":"exit 0"}}', 'utf8');
      const regressed = verifyBehavioralBaseline(nestedRoot, wtDir);
      expect(regressed.status).toBe('REGRESSED');
      expect(regressed.detail).toContain('"main"');

      expect(parseIndependentReviewVerdict('**VERDICT:** **APPROVE**')).toBe('APPROVE');
      expect(parseIndependentReviewVerdict('VERDICT: APPROVE\nVERDICT: REJECT')).toBe('REJECT');
      expect(parseIndependentReviewVerdict('')).toBe('UNRESOLVED');

      // HTTP timeout in fetchSonarQualityGateStatus fails closed to NONE without throwing
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('timed out', 'AbortError')));
      const timedOut = await fetchSonarQualityGateStatus('gk-timeout-check', {
        expectedCommitSha: 'deadbeef0001',
        pollAttempts: 1,
      });
      expect(timedOut.status).toBe('NONE');
      expect(timedOut.details).toContain('timed out');
    } finally {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      if (prevToken) process.env.SONAR_TOKEN = prevToken;
      else delete process.env.SONAR_TOKEN;
      db.close();
    }
  });
});

it('uses the scanner task analysis even when another revision is newer', async () => {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url);
    if (url.includes('/ce/task')) return Response.json({
      task: { id: 'scan', status: 'SUCCESS', componentKey: 'fixture', analysisId: 'specific' },
    });
    if (url.includes('project_analyses')) return Response.json({
      analyses: [{ key: 'newer', revision: 'other' }, { key: 'specific', revision: 'proposal' }],
    });
    return Response.json({ projectStatus: { status: 'OK' } });
  });
  try {
    const opts = { allowPublicFallback: true, taskId: 'scan', expectedCommitSha: 'proposal' };
    expect(await fetchSonarQualityGateStatus('fixture', opts)).toMatchObject({
      status: 'OK', analysisId: 'specific', commitSha: 'proposal',
    });
    expect(calls[1]).toContain('project_status?analysisId=specific');
    expect((await fetchSonarQualityGateStatus('fixture', { ...opts, expectedCommitSha: 'other' })).status).toBe('NONE');
    expect((await fetchSonarQualityGateStatus('fixture', { ...opts, taskId: 'missing' })).status).toBe('NONE');
  } finally {
    vi.unstubAllGlobals();
  }
});
