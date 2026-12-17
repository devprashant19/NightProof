import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import { createNightProofApiServer } from './index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProof API Validation & Telemetry Routes', () => {
  it('validates POST payloads with Zod and serves all read/judge/telemetry routes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-srv-test-'));
    tempDirs.push(dir);
    const runsDir = join(dir, 'runs');
    const db = new NightProofDb(join(runsDir, 'nightproof.db'));
    db.close();

    const app = await createNightProofApiServer({
      rootDir: dir,
      runsDir,
      judgeToken: 'test-token',
    });

    try {
      for (const url of [
        '/readyz',
        '/api/provenance.json',
        '/api/judge/verify',
        '/api/state',
        '/api/handover',
        '/api/reachability',
        '/api/surgery',
        '/api/ledger',
        '/api/ledger/verify',
        '/api/sarif',
        '/api/vex/bundle',
        '/api/benchmark',
        '/metrics',
        '/api/memory',
        '/api/governance',
        '/api/approvals',
        '/api/metrics/summary',
        '/api/vortex/rules',
      ]) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode).toBe(200);
      }

      const invalid = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-1/decide',
        headers: { Authorization: 'Bearer test-token' },
        payload: { decision: 'invalid-choice', reason: '' },
      });
      expect(invalid.statusCode).toBe(400);

      const notFound = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-missing/decide',
        headers: { Authorization: 'Bearer test-token' },
        payload: { decision: 'approved', approver: 'judge', reason: 'checked' },
      });
      expect(notFound.statusCode).toBe(404);

      const unauthChaos = await app.inject({
        method: 'POST',
        url: '/api/chaos/pull-the-plug',
      });
      expect(unauthChaos.statusCode).toBe(401);

      const memSearch = await app.inject({
        method: 'POST',
        url: '/api/memory/search',
        payload: { query: 'fastify', limit: 5 },
      });
      expect(memSearch.statusCode).toBe(200);
      expect(JSON.parse(memSearch.body).query).toBe('fastify');

      const badSearch = await app.inject({
        method: 'POST',
        url: '/api/memory/search',
        payload: { query: '' },
      });
      expect(badSearch.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });
});
