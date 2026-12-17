import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofMemory } from '@nightproof/core';
import { learnFromNightShiftTrace } from './replay.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Gated Trace Learning', () => {
  it('promotes skill drafts only when held-out gate passes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-learn-'));
    tempDirs.push(dir);
    const mem = await NightProofMemory.open(join(dir, 'mem.db'), join(dir, 'dream.json'));
    const skillsDir = join(dir, 'drafts');
    try {
      const blocked = await learnFromNightShiftTrace({
        memory: mem,
        skillsDraftDir: skillsDir,
        repo: 'devprashant19/demo',
        cveId: 'CVE-2024-1111',
        packageName: 'axios',
        failureTrace: 'Attempt 1 failed',
        heldOutCheckPassed: false,
      });
      expect(blocked.promoted).toBe(false);
      expect(blocked.skillCandidatePath).toBeNull();

      const promoted = await learnFromNightShiftTrace({
        memory: mem,
        skillsDraftDir: skillsDir,
        repo: 'devprashant19/demo',
        cveId: 'CVE-2024-1111',
        packageName: 'axios',
        failureTrace: 'Use axios 1.7.7 config defaults',
        heldOutCheckPassed: true,
      });
      expect(promoted.promoted).toBe(true);
      expect(promoted.skillCandidatePath).toBeTruthy();
      expect(existsSync(promoted.skillCandidatePath!)).toBe(true);
      expect(readFileSync(promoted.skillCandidatePath!, 'utf8')).toContain('axios');
    } finally {
      mem.close();
    }
  });
});
