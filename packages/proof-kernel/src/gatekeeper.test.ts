import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DurableFsmCheckpointer,
  NightProofDb,
  ResilientModelRouter,
  SharedSpendLedger,
} from '@nightproof/core';
import {
  ProducerLineageConflictError,
  fetchSonarQualityGateStatus,
  runIndependentGatekeeper,
} from './gatekeeper.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('GatekeeperVerifier', () => {
  it('enforces independent producer lineage, integrity checks, and SonarCloud token fallback', async () => {
    const prevToken = process.env.SONAR_TOKEN;
    delete process.env.SONAR_TOKEN;
    const missing = await fetchSonarQualityGateStatus('devprashant19_NightProof');
    expect(missing.status).toBe('NONE');
    if (prevToken) process.env.SONAR_TOKEN = prevToken;

    const err = new ProducerLineageConflictError('same-model', 'same-model');
    expect(err.name).toBe('ProducerLineageConflictError');
    expect(err.message).toContain('producer-lineage-conflict');

    const dir = mkdtempSync(join(tmpdir(), 'nightproof-gk-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'gk.db'));
    const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));
    const ledger = new SharedSpendLedger(db, 's-gk', 2);
    const router = new ResilientModelRouter(ledger, 's-gk');

    const baseJob = {
      job_id: 'job-gk-1',
      shift_id: 's-gk',
      repo: 'devprashant19/demo',
      cve_id: 'CVE-2025-9999',
      package: 'lodash',
      installed_version: '4.17.20',
      fixed_version: '4.17.21',
      cvss: 8.1,
      reachable: 1,
      reachability_status: 'REACHABLE' as const,
      blast_radius: 12,
      stage: 'STAGE_3_TIRION_PATCHED' as const,
      worktree_path: dir,
      branch_name: 'nightproof/job-gk-1',
      pr_url: null,
      tirion_session_id: 'sess-1',
      repro_hash: 'expected-sha',
      stage_1_runs: 1,
      attempts: 1,
      error_message: null,
      updated_at: new Date().toISOString(),
    };

    try {
      await expect(
        runIndependentGatekeeper({
          db,
          fsm,
          router,
          job: baseJob,
          worktreePath: dir,
          porTestRelPath: 'nonexistent.test.ts',
          reproHash: 'expected-sha',
          surgeonLineage: 'gemini-tirion',
          gatekeeperLineage: 'gemini-tirion',
        }),
      ).rejects.toThrow(ProducerLineageConflictError);

      writeFileSync(join(dir, 'por.test.ts'), 'expect(1).toBe(1);\n', 'utf8');
      const failedIntegrity = await runIndependentGatekeeper({
        db,
        fsm,
        router,
        job: baseJob,
        worktreePath: dir,
        porTestRelPath: 'por.test.ts',
        reproHash: 'expected-sha',
        surgeonLineage: 'gemini-tirion',
        gatekeeperLineage: 'groq-gatekeeper',
      });
      expect(failedIntegrity.passed).toBe(false);

      // Verify SonarCloud TTL cache and timeout fallback cleanly
      process.env.SONAR_TOKEN = 'test-sonar-token';
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ projectStatus: { status: 'OK', conditions: [1, 2] } }),
      });
      vi.stubGlobal('fetch', fetchMock);
      const first = await fetchSonarQualityGateStatus('sonar-cache-test-key');
      const second = await fetchSonarQualityGateStatus('sonar-cache-test-key');
      expect(first.status).toBe('OK');
      expect(second.status).toBe('OK');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
      const fallback = await fetchSonarQualityGateStatus('sonar-err-key');
      expect(fallback.status).toBe('NONE');

      // Verify allowPublicFallback queries SonarCloud cleanly even when SONAR_TOKEN is absent
      delete process.env.SONAR_TOKEN;
      const publicMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ projectStatus: { status: 'OK', conditions: [1, 2, 3] } }),
      });
      vi.stubGlobal('fetch', publicMock);
      const pubRes = await fetchSonarQualityGateStatus('public-key', { allowPublicFallback: true });
      expect(pubRes.status).toBe('OK');
      expect(pubRes.details).toContain('conditions=3');

      vi.unstubAllGlobals();
      if (prevToken) process.env.SONAR_TOKEN = prevToken;
      else delete process.env.SONAR_TOKEN;
    } finally {
      db.close();
    }
  });
});
