import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofMemory } from './memory.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProofMemory Bi-Temporal Recall & Stats', () => {
  it('excludes expired lessons during recallActive and reports active vs expired counts', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-mem-ttl-'));
    tempDirs.push(dir);
    const mem = await NightProofMemory.open(join(dir, 'mem.db'), join(dir, 'dreams.json'));
    try {
      await mem.rememberLesson({
        repo: 'devprashant19/alpha',
        cveId: 'CVE-2026-1',
        content: 'Upgrade fastify safely with schema plugin parity',
        ttlDays: 30,
      });
      await mem.rememberLesson({
        repo: 'devprashant19/beta',
        cveId: 'CVE-2026-2',
        content: 'Old temporary fastify workaround',
        ttlDays: 1,
      });

      const nowStats = await mem.getBiTemporalStats(Date.now());
      expect(nowStats.totalRecords).toBe(2);
      expect(nowStats.expiredRecords).toBe(0);

      const futureMs = Date.now() + 2 * 86_400_000;
      const futureStats = await mem.getBiTemporalStats(futureMs);
      expect(futureStats.activeRecords).toBe(1);
      expect(futureStats.expiredRecords).toBe(1);

      const activeHits = await mem.recallActive('fastify', 5, futureMs);
      expect(activeHits).toHaveLength(1);
      expect(activeHits[0]?.record.content).toContain('schema plugin parity');
    } finally {
      mem.close();
    }
  });
});
