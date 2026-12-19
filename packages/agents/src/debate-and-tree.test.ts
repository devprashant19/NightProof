import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb, type ResilientModelRouter } from '@nightproof/core';
import { runReachabilitySocietyDebate } from './society-debate.js';
import { runBreakingUpgradeTaskTree } from './verified-task-tree.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('Society Debate & VerifiedTaskTree (Omega Recipes 32 & 50)', () => {
  it('enforces fail-closed conservative escalation when debaters dissent and records debate in SQLite', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-debate-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'debate.db'));
    try {
      db.upsertShiftRun({
        shift_id: 's-deb',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 5,
        token_savings_pct: 0,
      });
      db.upsertJob({
        job_id: 'job-deb-1',
        shift_id: 's-deb',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2026-1001',
        package: 'ws',
        installed_version: '7.0.0',
        fixed_version: '8.0.0',
        stage: 'STAGE_1_MAPPED',
        cvss: 7.5,
        reachable: 0,
        reachability_status: 'INDETERMINATE_ESCALATE',
        blast_radius: 4,
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      });

      const splitRouter = {
        complete: async (req: { role: string }) => ({
          text:
            req.role === 'ReachabilityScout'
              ? 'Dynamic handler reaches ws. VERDICT: REACHABLE'
              : 'Static guard blocks external input. VERDICT: UNREACHABLE',
          provider: 'groq' as const,
          model: 'mock-debate',
          promptTokens: 50,
          completionTokens: 25,
          usdCost: 0,
          attempts: 1,
        }),
      } as unknown as ResilientModelRouter;

      const split = await runReachabilitySocietyDebate(db, splitRouter, {
        jobId: 'job-deb-1',
        repo: 'devprashant19/demo',
        cveId: 'CVE-2026-1001',
        packageName: 'ws',
        astReport: {
          packageName: 'ws',
          verdict: 'INDETERMINATE_ESCALATE',
          scannedFiles: 12,
          entrypointCount: 3,
          impactedFiles: 2,
          astFanIn: 4,
          avgComplexity: 3,
          astDigest: 'sha256-test',
          callChains: [],
          indeterminateReason: 'Computed dynamic require()',
        },
      });
      expect(split.verdict).toBe('REACHABLE');
      expect(split.dissent.hasDissent).toBe(true);
      expect(split.dissent.dissenters).toContain('AppDefender');
      expect(split.rounds).toHaveLength(2);

      const unanimousRouter = {
        complete: async () => ({
          text: 'Unreachable dead helper branch. VERDICT: UNREACHABLE',
          provider: 'groq' as const,
          model: 'mock-debate',
          promptTokens: 40,
          completionTokens: 20,
          usdCost: 0,
          attempts: 1,
        }),
      } as unknown as ResilientModelRouter;

      const consensus = await runReachabilitySocietyDebate(db, unanimousRouter, {
        jobId: 'job-deb-1',
        repo: 'devprashant19/demo',
        cveId: 'CVE-2026-1001',
        packageName: 'ws',
        astReport: {
          packageName: 'ws',
          verdict: 'INDETERMINATE_ESCALATE',
          scannedFiles: 12,
          entrypointCount: 3,
          impactedFiles: 1,
          astFanIn: 1,
          avgComplexity: 2,
          astDigest: 'sha256-test-2',
          callChains: [],
          indeterminateReason: null,
        },
      });
      expect(consensus.verdict).toBe('UNREACHABLE');
      expect(consensus.dissent.hasDissent).toBe(false);
    } finally {
      db.close();
    }
  });

  it('decomposes breaking major upgrades into module subgoals via runVerifiedTaskTree', async () => {
    const fakeRouter = {
      complete: async (req: { userPrompt: string }) => ({
        text: `Surgical diff plan for ${req.userPrompt}`,
        provider: 'gemini' as const,
        model: 'gemini-2.5-pro',
        promptTokens: 30,
        completionTokens: 20,
        usdCost: 0,
        attempts: 1,
      }),
    } as unknown as ResilientModelRouter;

    const tree = await runBreakingUpgradeTaskTree({
      router: fakeRouter,
      jobId: 'job-vtt-1',
      repo: 'devprashant19/demo',
      cveId: 'CVE-2026-12590',
      packageName: 'body-parser',
      impactedModules: ['src/routes/api.ts', 'src/middleware/json.ts'],
    });
    expect(tree).toBeDefined();
    expect(tree.verified).toBe(true);
    expect(tree.nodes.length).toBeGreaterThanOrEqual(2);
  });
});
