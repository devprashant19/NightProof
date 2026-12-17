import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb, SharedSpendLedger, detectSpendAnomaly } from './index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('detectSpendAnomaly', () => {
  it('flags abnormal spend spikes above moving average and enforces bootstrap ceiling', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-spend-guard-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'spend.db'));
    try {
      db.upsertShiftRun({
        shift_id: 's-guard',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 10,
        token_savings_pct: 0,
      });

      const bootOk = detectSpendAnomaly(db, 's-guard', 0.1);
      expect(bootOk.anomalous).toBe(false);

      const bootSpike = detectSpendAnomaly(db, 's-guard', 0.9);
      expect(bootSpike.anomalous).toBe(true);

      const ledger = new SharedSpendLedger(db, 's-guard', 10);
      ledger.record({
        shiftId: 's-guard',
        agentRole: 'Scout',
        provider: 'google',
        model: 'gemini-2.5-flash',
        promptTokens: 500,
        completionTokens: 100,
        usdCost: 0.1,
      });
      ledger.record({
        shiftId: 's-guard',
        agentRole: 'Surgeon',
        provider: 'google',
        model: 'gemini-2.5-pro',
        promptTokens: 800,
        completionTokens: 200,
        usdCost: 0.2,
      });

      const normal = detectSpendAnomaly(db, 's-guard', 0.2);
      expect(normal.anomalous).toBe(false);

      const spike = detectSpendAnomaly(db, 's-guard', 0.8);
      expect(spike.anomalous).toBe(true);
      expect(spike.reason).toContain('Spend spike');
    } finally {
      db.close();
    }
  });
});
