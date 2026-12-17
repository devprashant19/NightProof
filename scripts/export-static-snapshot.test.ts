import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import { exportStaticSnapshot } from './export-static-snapshot.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('exportStaticSnapshot', () => {
  it('exports telemetry JSON files and 4-panel SVG comic to target snapshot directory', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-snap-test-'));
    tempDirs.push(dir);
    const runsDir = join(dir, 'runs');
    const outDir = join(dir, 'out');
    const db = new NightProofDb(join(runsDir, 'nightproof.db'));
    db.upsertShiftRun({
      shift_id: 's-snap',
      started_at: new Date().toISOString(),
      status: 'completed',
      crash_count: 0,
      recovered_count: 0,
      total_usd: 0.01,
      max_run_usd: 5,
      token_savings_pct: 50,
    });
    db.close();

    await exportStaticSnapshot(dir, runsDir, outDir);

    for (const file of [
      'state.json',
      'metrics.json',
      'benchmark.json',
      'sarif.json',
      'vex-bundle.json',
      'ledger-verify.json',
      'handover.json',
      'reachability.json',
      'surgery.json',
      'ledger.json',
      'memory.json',
      'governance.json',
      'approvals.json',
      'ml.json',
      'telemetry-spans.json',
      'judge-verify.json',
      'handover-comic.svg',
    ]) {
      expect(existsSync(join(outDir, file))).toBe(true);
    }

    const svg = readFileSync(join(outDir, 'handover-comic.svg'), 'utf8');
    expect(svg).toContain('NIGHTPROOF 07:00 AM SHIFT DISPATCH');
  });
});
