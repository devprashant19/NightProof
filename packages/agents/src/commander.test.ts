import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ShiftCommander } from './commander.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('ShiftCommander', () => {
  it('initializes shift telemetry cleanly and sweeps stale sessions idempotently', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-cmd-test-'));
    tempDirs.push(dir);

    const commander = await ShiftCommander.create({
      shiftId: 'shift-cmd-1',
      dbPath: join(dir, 'nightproof.db'),
      snapshotDir: join(dir, 'snapshots'),
      sessionStorePath: join(dir, 'subagent-sessions.json'),
      mailboxPath: join(dir, 'mailbox.json'),
      memoryDbPath: join(dir, 'omega-memory.db'),
      dreamReceiptsPath: join(dir, 'dream-receipts.json'),
      vexDir: join(dir, 'vex'),
      forgeDir: join(dir, 'forged-tools'),
      jsonlPath: join(dir, 'shift.jsonl'),
      textLogPath: join(dir, 'shift.log'),
      maxRunUsd: 2.5,
    });

    try {
      const recovery = await commander.recoverCrashedWorker();
      expect(recovery.sweptStaleSessions).toBe(0);
      expect(recovery.reclaimedLeases).toBe(0);

      const shift = commander.db.getShiftRun('shift-cmd-1');
      expect(shift?.status).toBe('running');
      expect(shift?.max_run_usd).toBe(2.5);
    } finally {
      commander.close();
    }
  });
});
