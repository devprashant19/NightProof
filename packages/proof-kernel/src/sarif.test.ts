import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import { buildSarifReport } from './sarif.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('buildSarifReport', () => {
  it('emits valid SARIF 2.1.0 entries from reachable CVEs and Sonar Vortex audits', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-sarif-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'sarif.db'));
    try {
      db.upsertJob({
        job_id: 'j-sarif-1',
        shift_id: 's-sarif',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2026-42033',
        package: 'axios',
        installed_version: '1.6.0',
        fixed_version: '1.8.2',
        cvss: 9.1,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 15,
        stage: 'STAGE_5A_PR_WAITING',
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      });

      db.appendVortexAudit({
        audit_id: 'vx-1',
        job_id: 'j-sarif-1',
        phase: 'verify',
        rule_key: 'typescript:S4036',
        severity: 'MAJOR',
        file_path: 'src/exec.ts',
        auto_fixed: 1,
        duration_ms: 42,
        created_at: new Date().toISOString(),
      });

      const sarif = buildSarifReport(db, 's-sarif');
      expect(sarif.version).toBe('2.1.0');
      expect(sarif.runs[0]?.tool.driver.rules).toHaveLength(2);
      expect(sarif.runs[0]?.results).toHaveLength(2);
      expect(sarif.runs[0]?.results[0]?.level).toBe('error');
      expect(sarif.runs[0]?.results[1]?.level).toBe('warning');
    } finally {
      db.close();
    }
  });
});
