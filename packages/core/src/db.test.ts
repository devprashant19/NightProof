import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GENESIS_HASH, NightProofDb } from './db.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProofDb Hash Chain & Crash Counters', () => {
  it('chains audit_events prev_hash to entry_hash and tracks crash recoveries', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-db-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'chain.db'));
    try {
      db.upsertShiftRun({
        shift_id: 's-db',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 5,
        token_savings_pct: 0,
      });

      const e1 = db.appendAuditEvent({
        event_id: 'evt-1',
        shift_id: 's-db',
        kind: 'INIT',
        actor: 'commander',
        payload: { ok: true },
      });
      const e2 = db.appendAuditEvent({
        event_id: 'evt-2',
        shift_id: 's-db',
        kind: 'STEP',
        actor: 'scout',
        payload: { step: 2 },
      });

      expect(e1.prev_hash).toBe(GENESIS_HASH);
      expect(e2.prev_hash).toBe(e1.entry_hash);

      db.recordShiftCrashRecovery('s-db');
      const run = db.getShiftRun('s-db');
      expect(run?.crash_count).toBe(1);
      expect(run?.recovered_count).toBe(1);
    } finally {
      db.close();
    }
  });
});
