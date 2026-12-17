import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runContinuousShift } from './continuous-shift.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('runContinuousShift', () => {
  it('executes single scheduler cycle cleanly, writes SVG comic, and consolidates dreaming', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-daemon-test-'));
    tempDirs.push(dir);
    const runsDir = join(dir, 'runs');

    await runContinuousShift({
      rootDir: dir,
      runsDir,
      maxCycles: 1,
      intervalMinutes: 1,
      shiftId: 'shift-daemon-test',
      targets: [],
    });

    const comicPath = join(runsDir, 'handover-comic.svg');
    expect(existsSync(comicPath)).toBe(true);
    expect(readFileSync(comicPath, 'utf8')).toContain('NIGHTPROOF 07:00 AM SHIFT DISPATCH');
    expect(existsSync(join(runsDir, 'dream-receipts.json'))).toBe(true);
  });
});
