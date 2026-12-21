import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import { computeMetricsSummary } from './metrics.js';
import { createNightProofApiServer } from './server.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('computeMetricsSummary', () => {
  it('aggregates noise reduction percentage, severity buckets, and per-repo totals', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-metrics-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'metrics.db'));
    try {
      const base = {
        shift_id: 's1',
        package: 'pkg',
        installed_version: '1.0.0',
        fixed_version: '2.0.0',
        blast_radius: 10,
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      };
      db.upsertJob({
        ...base,
        job_id: 'j1',
        repo: 'devprashant19/a',
        cve_id: 'CVE-1',
        stage: 'STAGE_1_MAPPED',
        cvss: 9.2,
        reachable: 0,
        reachability_status: 'UNREACHABLE',
      });
      db.upsertJob({
        ...base,
        job_id: 'j2',
        repo: 'devprashant19/a',
        cve_id: 'CVE-2',
        stage: 'STAGE_5A_PR_WAITING',
        cvss: 7.5,
        reachable: 1,
        reachability_status: 'REACHABLE',
      });

      const m = computeMetricsSummary(db);
      expect(m.totalJobs).toBe(2);
      expect(m.noiseReductionPct).toBe(50);
      expect(m.bySeverity.critical).toBe(1);
      expect(m.bySeverity.high).toBe(1);
      expect(m.byRepo[0]?.patched).toBe(1);
    } finally {
      db.close();
    }
  });

  it('serves /api/ablation from Fastify API server with arms and repos CSV', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-api-abl-'));
    tempDirs.push(dir);
    mkdirSync(join(dir, 'results'), { recursive: true });
    mkdirSync(join(dir, 'runs', 'evidence'), { recursive: true });
    writeFileSync(
      join(dir, 'results', 'bench-repos.csv'),
      'repo,deps_count,advisories_scanned,vex_silenced,noise_reduction_pct,reachable_cves,downgrades_prevented,cheat_blocks,arm_c_pass,duration_ms\ndevprashant19/demo,10,2,1,50,1,2,11,true,12\n',
      'utf8',
    );
    writeFileSync(
      join(dir, 'runs', 'evidence', 'ledger.json'),
      JSON.stringify({ protocol: 'nightproof-proof-ledger/v1', entries: [] }),
      'utf8',
    );
    const app = await createNightProofApiServer({
      rootDir: dir,
      runsDir: join(dir, 'runs'),
      judgeToken: 'test-token',
    });
    try {
      const res = await app.inject({ method: 'GET', url: '/api/ablation' });
      expect(res.statusCode).toBe(200);
      const body = res.json() as { arms: unknown[]; repos: Array<{ repo: string }> };
      expect(body.arms).toHaveLength(3);
      expect(body.repos[0]?.repo).toBe('devprashant19/demo');
    } finally {
      await app.close();
    }
  });
});
