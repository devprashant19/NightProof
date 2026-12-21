import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runChaosCli, readChaosArg, runChaosSoak } from './chaos-soak.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('Multi-Kill Chaos Soak Matrix & Negative Control', () => {
  it('survives before/during/after SIGKILL windows with 0 repeated writes and proves negative control detects duplicates', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-chaos-unit-'));
    tempDirs.push(dir);
    const safeCsv = join(dir, 'chaos.csv');
    const controlCsv = join(dir, 'chaos-control.csv');

    const safe = await runChaosSoak({
      kills: 2,
      seed: 12,
      withoutReconcile: false,
      csvPath: safeCsv,
    });
    expect(safe.rows).toHaveLength(2);
    expect(safe.totalRepeated).toBe(0);
    expect(safe.totalLost).toBe(0);
    expect(readFileSync(safeCsv, 'utf8')).toContain('n,seed,target,step,moment,recover_s,repeated,lost');

    const control = await runChaosSoak({
      kills: 2,
      seed: 12,
      withoutReconcile: true,
      csvPath: controlCsv,
    });
    expect(control.totalRepeated).toBeGreaterThanOrEqual(1);
    expect(control.totalLost).toBe(0);

    expect(readChaosArg(['--kills', '10'], '--kills', '20')).toBe('10');
    expect(readChaosArg([], '--seed', '7')).toBe('7');

    await runChaosCli(['node', 'chaos-soak.ts', '--kills', '1', '--seed', '12', '--no-csv']);
    await runChaosCli(['node', 'chaos-soak.ts', '--kills', '1', '--seed', '12', '--without-reconcile', '--no-csv']);
  }, 60_000);
});
