import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BudgetExhaustedError, NightProofDb, SharedSpendLedger } from './index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('SharedSpendLedger', () => {
  it('computes token savings percentage and halts shift when cap exceeded', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-budget-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'budget.db'));
    try {
      db.upsertShiftRun({
        shift_id: 's-budget',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 1.0,
        token_savings_pct: 0,
      });

      const ledger = new SharedSpendLedger(db, 's-budget', 1.0);
      expect(ledger.getSavingsSummary().savingsPct).toBe(0);

      ledger.record({
        shiftId: 's-budget',
        agentRole: 'ReachabilityScout',
        provider: 'google',
        model: 'gemini-2.5-flash',
        promptTokens: 700,
        completionTokens: 100,
        savedTokens: 300,
        usdCost: 0.6,
        strategiesUsed: ['vex-pruning'],
      });

      const summary = ledger.getSavingsSummary();
      expect(summary.totalUsd).toBe(0.6);
      expect(summary.savingsPct).toBe(30);

      expect(() => ledger.assertCanSpend(0.4)).not.toThrow();
      expect(() => ledger.assertCanSpend(0.5)).toThrow(BudgetExhaustedError);
      expect(db.getShiftRun('s-budget')?.status).toBe('halted_budget');
    } finally {
      db.close();
    }
  });
});
