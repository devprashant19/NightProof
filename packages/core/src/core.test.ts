import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BudgetExhaustedError,
  CapabilityDeniedError,
  DurableFsmCheckpointer,
  NightProofDb,
  NightProofMemory,
  SharedSpendLedger,
  assertCapability,
  buildJobIdempotencyKey,
} from './index.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'nightproof-core-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProof Core Engine', () => {
  it('enforces idempotent 6-stage FSM transitions and stage_1_runs == 1', () => {
    const dir = makeTempDir();
    const db = new NightProofDb(join(dir, 'state.db'));
    try {
      const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));

      const jobId = buildJobIdempotencyKey('devprashant19/demo', 'CVE-2024-1234', 'lodash', '4.17.20');
      db.upsertShiftRun({
        shift_id: 'shift-1',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 5,
        token_savings_pct: 0,
      });
      db.upsertJob({
        job_id: jobId,
        shift_id: 'shift-1',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2024-1234',
        package: 'lodash',
        installed_version: '4.17.20',
        fixed_version: '4.17.21',
        stage: 'QUEUED',
        cvss: 7.5,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 12,
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: 0,
        attempts: 0,
        error_message: null,
        updated_at: new Date().toISOString(),
      });

      const s1 = fsm.transition(jobId, 'STAGE_1_MAPPED');
      expect(s1.stage_1_runs).toBe(1);
      const s2 = fsm.transition(jobId, 'STAGE_2_REPRO_RED');
      expect(s2.stage).toBe('STAGE_2_REPRO_RED');
      expect(fsm.isStageCompleted(s2, 'STAGE_1_MAPPED')).toBe(true);
      expect(() => fsm.transition(jobId, 'STAGE_1_MAPPED')).toThrow();
    } finally {
      db.close();
    }
  });

  it('enforces shared hard dollar spend cap and least-privilege capability firewall', () => {
    const dir = makeTempDir();
    const db = new NightProofDb(join(dir, 'budget.db'));
    db.upsertShiftRun({
      shift_id: 'shift-b',
      started_at: new Date().toISOString(),
      status: 'running',
      crash_count: 0,
      recovered_count: 0,
      total_usd: 0,
      max_run_usd: 1.0,
      token_savings_pct: 0,
    });

    const ledger = new SharedSpendLedger(db, 'shift-b', 1.0);
    ledger.record({
      shiftId: 'shift-b',
      agentRole: 'TirionSurgeon',
      provider: 'gemini',
      model: 'gemini-2.5-pro',
      promptTokens: 2000,
      completionTokens: 500,
      savedTokens: 500,
      usdCost: 0.6,
    });

    expect(ledger.getSavingsSummary().savingsPct).toBe(20);
    expect(() => ledger.assertCanSpend(0.5)).toThrow(BudgetExhaustedError);

    expect(() => assertCapability('GatekeeperVerifier', 'proof:emit')).not.toThrow();
    expect(() => assertCapability('TirionSurgeon', 'git:push_draft_pr')).toThrow(
      CapabilityDeniedError,
    );
    db.close();
  });

  it('blocks secrets via Omega memory write gate, recalls lessons, and runs dreaming', async () => {
    const dir = makeTempDir();
    const mem = await NightProofMemory.open(
      join(dir, 'omega-memory.db'),
      join(dir, 'dream-receipts.json'),
    );
    try {
      const fakePat = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_');
      await expect(
        mem.rememberLesson({
          repo: 'devprashant19/demo',
          cveId: 'CVE-2024-9999',
          content: `Token leak test ${fakePat}`,
        }),
      ).rejects.toThrow();
      expect(mem.blockedLog.length).toBe(1);

      const saved = await mem.rememberLesson({
        repo: 'devprashant19/demo',
        cveId: 'CVE-2024-1234',
        content: 'Upgrading express-validator from v6 to v7 requires importing validationResult from express-validator.',
        importance: 0.9,
      });
      expect(saved.id).toBeTruthy();

      const hits = await mem.recall('express-validator validationResult');
      expect(hits.length).toBeGreaterThan(0);

      const dream = await mem.runDreamConsolidation();
      expect(dream.dreamId).toBeTruthy();
    } finally {
      mem.close();
    }
  });
});
