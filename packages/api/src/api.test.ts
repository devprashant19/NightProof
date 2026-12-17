import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import { createNightProofApiServer } from './index.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'nightproof-api-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProof Fastify API', () => {
  it('serves healthz, llms.txt, SVG comic, and enforces Bearer auth on approvals', async () => {
    const dir = makeTempDir();
    const runsDir = join(dir, 'runs');
    const db = new NightProofDb(join(runsDir, 'nightproof.db'));
    db.upsertApprovalGate({
      workflow_run_id: 'wfr-test-1',
      job_id: 'job-test-1',
      repo: 'devprashant19/demo',
      cve_id: 'CVE-2024-5555',
      pr_url: 'https://github.com/devprashant19/demo/pull/2',
      status: 'waiting',
      approver: null,
      reason: null,
      decided_at: null,
      created_at: new Date().toISOString(),
    });
    db.close();

    const app = await createNightProofApiServer({
      rootDir: dir,
      runsDir,
      judgeToken: 'secret-judge-token',
    });

    try {
      const h = await app.inject({ method: 'GET', url: '/healthz' });
      expect(h.statusCode).toBe(200);

      const llms = await app.inject({ method: 'GET', url: '/llms.txt' });
      expect(llms.statusCode).toBe(200);
      expect(llms.body).toContain('NightProof');

      const svg = await app.inject({ method: 'GET', url: '/api/handover/comic.svg' });
      expect(svg.statusCode).toBe(200);
      expect(svg.body).toContain('<svg');

      const unauth = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-test-1/decide',
        payload: { decision: 'approved', reason: 'test' },
      });
      expect(unauth.statusCode).toBe(401);

      const metrics = await app.inject({ method: 'GET', url: '/api/metrics/summary' });
      expect(metrics.statusCode).toBe(200);
      expect(JSON.parse(metrics.body).totalJobs).toBe(0);

      const rules = await app.inject({ method: 'GET', url: '/api/vortex/rules' });
      expect(rules.statusCode).toBe(200);
      expect(JSON.parse(rules.body).totalAudits).toBe(0);

      const authed = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-test-1/decide',
        headers: { authorization: 'Bearer secret-judge-token' },
        payload: { decision: 'approved', approver: 'judge', reason: 'Verified opr receipts' },
      });
      expect(authed.statusCode).toBe(200);
      expect(JSON.parse(authed.body).gate.status).toBe('approved');
    } finally {
      await app.close();
    }
  });
});
