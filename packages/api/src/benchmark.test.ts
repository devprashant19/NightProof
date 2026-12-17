import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import { computeBenchmarkScorecard, renderPrometheusMetrics } from './benchmark.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Benchmark Scorecard & Prometheus Exporter', () => {
  it('computes real shift KPIs and renders valid Prometheus exposition metrics', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-bench-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'bench.db'));
    try {
      db.upsertShiftRun({
        shift_id: 's-bench',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 1,
        recovered_count: 1,
        total_usd: 0.004,
        max_run_usd: 5,
        token_savings_pct: 33.3,
      });

      const base = {
        shift_id: 's-bench',
        package: 'axios',
        installed_version: '1.6.0',
        fixed_version: '1.8.2',
        blast_radius: 10,
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: 'sha256-por',
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      };

      db.upsertJob({
        ...base,
        job_id: 'j-vex',
        repo: 'devprashant19/a',
        cve_id: 'CVE-2026-1',
        stage: 'STAGE_1_MAPPED',
        cvss: 5.0,
        reachable: 0,
        reachability_status: 'UNREACHABLE',
      });
      db.upsertJob({
        ...base,
        job_id: 'j-pr',
        repo: 'devprashant19/a',
        cve_id: 'CVE-2026-2',
        stage: 'STAGE_5A_PR_WAITING',
        cvss: 9.1,
        reachable: 1,
        reachability_status: 'REACHABLE',
        pr_url: 'https://github.com/devprashant19/a/pull/1',
      });

      const card = computeBenchmarkScorecard(db, { valid: true });
      expect(card.noiseReductionPct).toBe(50);
      expect(card.zeroRepeatRecoveryPct).toBe(100);
      expect(card.verifiedDraftPrs).toBe(1);
      expect(card.costPerVerifiedPrUsd).toBe(0.004);
      expect(card.avgPrReadinessScore).toBe(65);

      const prom = renderPrometheusMetrics(card);
      expect(prom).toContain('nightproof_alerts_total 2');
      expect(prom).toContain('nightproof_zero_repeat_recovery_pct 100');
      expect(prom).toContain('nightproof_ledger_valid 1');
    } finally {
      db.close();
    }
  });
});
