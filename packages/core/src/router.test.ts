import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BudgetExhaustedError,
  NightProofDb,
  ResilientModelRouter,
  SharedSpendLedger,
} from './index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('ResilientModelRouter budget guard', () => {
  it('blocks completion requests when shared spend ledger is exhausted', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-router-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'router.db'));
    try {
      db.upsertShiftRun({
        shift_id: 'shift-r1',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 0.05,
        token_savings_pct: 0,
      });
      const ledger = new SharedSpendLedger(db, 'shift-r1', 0.05);
      ledger.record({
        shiftId: 'shift-r1',
        agentRole: 'TirionSurgeon',
        provider: 'gemini',
        model: 'gemini-2.5-pro',
        promptTokens: 1000,
        completionTokens: 200,
        usdCost: 0.045,
      });

      const router = new ResilientModelRouter(ledger, 'shift-r1');
      await expect(
        router.complete({
          role: 'TirionSurgeon',
          systemPrompt: 'sys',
          userPrompt: 'usr',
        }),
      ).rejects.toThrow(BudgetExhaustedError);
    } finally {
      db.close();
    }
  });
});
