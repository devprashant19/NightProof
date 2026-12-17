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
  it('validates POST payloads with Zod and serves metrics, vortex, and governance routes', async () => {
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
      const invalid = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-1/decide',
        headers: { Authorization: 'Bearer test-token' },
        payload: { decision: 'invalid-choice', reason: '' },
      });
      expect(invalid.statusCode).toBe(400);

      const metrics = await app.inject({ method: 'GET', url: '/api/metrics/summary' });
      expect(metrics.statusCode).toBe(200);
      expect(JSON.parse(metrics.body)).toHaveProperty('byRepo');

      const vortex = await app.inject({ method: 'GET', url: '/api/vortex/rules' });
      expect(vortex.statusCode).toBe(200);
      expect(JSON.parse(vortex.body).totalAudits).toBe(0);

      const gov = await app.inject({ method: 'GET', url: '/api/governance' });
      expect(gov.statusCode).toBe(200);
      expect(JSON.parse(gov.body)).toHaveProperty('capabilities');
    } finally {
      await app.close();
    }
  });
});
