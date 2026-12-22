import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DurableFsmCheckpointer, NightProofDb, NightProofMemory } from '@nightproof/core';
import {
  ProducerLineageConflictError,
  SelfGradingRejectedError,
  decideApprovalGate,
  issueAndRecordProofReceipts,
  learnFromNightShiftTrace,
  recordSessionReplayDiff,
  verifyProofLedgerFile,
} from './index.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'nightproof-proof-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProof Proof Kernel & Hash-Chained Ledger', () => {
  it('refuses self-graded proof receipts and verifies SHA-256 ledger tamper detection', () => {
    const dir = makeTempDir();
    const db = new NightProofDb(join(dir, 'proof.db'));
    try {
      const ledgerPath = join(dir, 'ledger.json');
      const audit = {
        passed: true,
        porExitCode: 0,
        repoTestsExitCode: 0,
        sonarGateStatus: 'OK' as const,
        sonarProjectKey: 'devprashant19_express-typescript-starter',
        sonarAnalysisId: 'AX_analysis_01',
        sonarCommitSha: 'abc1234567890',
        worktreeHeadSha: 'abc1234567890',
        diffHash: 'sha256-diff-test',
        tirionSessionId: 'sess_real_01',
        tirionCompleted: true,
        tirionProvider: 'google',
        tirionModel: 'gemini-2.5-flash',
        independentReviewVerdict: 'APPROVE' as const,
        changedFiles: ['package.json', 'package-lock.json'],
        reason: 'All checks passed',
      };

      expect(() =>
        issueAndRecordProofReceipts({
          db,
          ledgerPath,
          jobId: 'job-1',
          repo: 'devprashant19/demo',
          cveId: 'CVE-2024-0001',
          audit,
          surgeonId: 'tirion-surgeon',
          gatekeeperId: 'tirion-surgeon',
        }),
      ).toThrow(SelfGradingRejectedError);

      expect(() =>
        issueAndRecordProofReceipts({
          db,
          ledgerPath,
          jobId: 'job-1',
          repo: 'devprashant19/demo',
          cveId: 'CVE-2024-0001',
          audit: { ...audit, sonarGateStatus: 'NONE' },
          surgeonId: 'tirion-surgeon',
          gatekeeperId: 'gatekeeper-verifier-groq',
        }),
      ).toThrow(SelfGradingRejectedError);

      expect(() =>
        issueAndRecordProofReceipts({
          db,
          ledgerPath,
          jobId: 'job-1',
          repo: 'devprashant19/demo',
          cveId: 'CVE-2024-0001',
          audit: { ...audit, independentReviewVerdict: 'UNRESOLVED' },
          surgeonId: 'tirion-surgeon',
          gatekeeperId: 'gatekeeper-verifier-groq',
        }),
      ).toThrow(SelfGradingRejectedError);

      expect(() =>
        issueAndRecordProofReceipts({
          db,
          ledgerPath,
          jobId: 'job-1',
          repo: 'devprashant19/demo',
          cveId: 'CVE-2024-0001',
          audit: { ...audit, tirionCompleted: false },
          surgeonId: 'tirion-surgeon',
          gatekeeperId: 'gatekeeper-verifier-groq',
        }),
      ).toThrow(SelfGradingRejectedError);

      expect(() =>
        issueAndRecordProofReceipts({
          db,
          ledgerPath,
          jobId: 'job-1',
          repo: 'devprashant19/demo',
          cveId: 'CVE-2024-0001',
          audit: { ...audit, sonarAnalysisId: null },
          surgeonId: 'tirion-surgeon',
          gatekeeperId: 'gatekeeper-verifier-groq',
          requireBoundSonar: true,
        }),
      ).toThrow(SelfGradingRejectedError);

      expect(() =>
        issueAndRecordProofReceipts({
          db,
          ledgerPath,
          jobId: 'job-1',
          repo: 'devprashant19/demo',
          cveId: 'CVE-2024-0001',
          audit: { ...audit, sonarCommitSha: '0000000' },
          surgeonId: 'tirion-surgeon',
          gatekeeperId: 'gatekeeper-verifier-groq',
          requireBoundSonar: true,
        }),
      ).toThrow(SelfGradingRejectedError);

      expect(() =>
        issueAndRecordProofReceipts({
          db,
          ledgerPath,
          jobId: 'job-1',
          repo: 'devprashant19/demo',
          cveId: 'CVE-2024-0001',
          audit: { ...audit, behavioralStatus: 'REGRESSED' },
          surgeonId: 'tirion-surgeon',
          gatekeeperId: 'gatekeeper-verifier-groq',
        }),
      ).toThrow(SelfGradingRejectedError);

      const issued = issueAndRecordProofReceipts({
        db,
        ledgerPath,
        jobId: 'job-1',
        repo: 'devprashant19/demo',
        cveId: 'CVE-2024-0001',
        audit,
        surgeonId: 'tirion-surgeon',
        gatekeeperId: 'gatekeeper-verifier-groq',
      });

      expect(issued.executionReceiptId.startsWith('opr-')).toBe(true);
      expect(issued.strongReceiptId.startsWith('opr-')).toBe(true);

      const validCheck = verifyProofLedgerFile(ledgerPath);
      expect(validCheck.valid).toBe(true);
      expect(validCheck.totalEntries).toBe(2);

      // Flip 1 character inside ledger.json and assert tamper detection fails closed
      const raw = readFileSync(ledgerPath, 'utf8');
      const tampered = raw.replace('CVE-2024-0001', 'CVE-2024-0002');
      writeFileSync(ledgerPath, tampered, 'utf8');

      const failedCheck = verifyProofLedgerFile(ledgerPath);
      expect(failedCheck.valid).toBe(false);
      expect(failedCheck.brokenIndex).toBe(0);
    } finally {
      db.close();
    }
  });

  it('transitions Recipe 35 approval wait nodes and enforces lineage conflict error type', () => {
    const dir = makeTempDir();
    const db = new NightProofDb(join(dir, 'apr.db'));
    try {
      const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));
      db.upsertShiftRun({
        shift_id: 's1',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 5,
        token_savings_pct: 0,
      });
      db.upsertJob({
        job_id: 'job-w1',
        shift_id: 's1',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2024-2222',
        package: 'ws',
        installed_version: '7.0.0',
        fixed_version: '7.5.10',
        stage: 'STAGE_4_GATE_VERIFIED',
        cvss: 7.5,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 5,
        worktree_path: null,
        branch_name: null,
        pr_url: 'https://github.com/devprashant19/demo/pull/1',
        tirion_session_id: null,
        repro_hash: 'abc',
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      });
      db.upsertApprovalGate({
        workflow_run_id: 'wfr-job-w1',
        job_id: 'job-w1',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2024-2222',
        pr_url: 'https://github.com/devprashant19/demo/pull/1',
        status: 'waiting',
        approver: null,
        reason: null,
        decided_at: null,
        created_at: new Date().toISOString(),
      });

      const approved = decideApprovalGate(
        db,
        'wfr-job-w1',
        'approved',
        'devprashant19',
        'Verified opr receipts and Sonar Gate OK',
      );
      expect(approved.status).toBe('approved');
      expect(fsm.getStageIndex('STAGE_5A_PR_WAITING')).toBe(5);

      const err = new ProducerLineageConflictError('gemini', 'gemini');
      expect(err.message).toContain('producer-lineage-conflict');

      const baseSession = {
        id: 'sess-attempt-1',
        task: 'Upgrade body-parser safely',
        profileId: 'tirion-surgeon',
        profileName: 'TirionSurgeon',
        runtime: 'code-agent' as const,
        status: 'failed' as const,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        budget: { maxDurationMs: 60_000 },
        error: 'Unhandled test assertion failure',
      };
      const fixedSession = {
        ...baseSession,
        id: 'sess-attempt-2',
        status: 'succeeded' as const,
        error: undefined,
      };
      const replayDiff = recordSessionReplayDiff(db, 'job-w1', baseSession, fixedSession);
      expect(replayDiff.diffId.startsWith('rpl-')).toBe(true);
      expect(replayDiff.severityDelta).toContain('critical:');
    } finally {
      db.close();
    }
  });

  it('promotes trace playbooks only when held-out security evaluation passes', async () => {
    const dir = makeTempDir();
    const memory = await NightProofMemory.open(join(dir, 'mem.db'), join(dir, 'dream.jsonl'));
    try {
      const blocked = await learnFromNightShiftTrace({
        memory,
        skillsDraftDir: join(dir, 'drafts'),
        repo: 'devprashant19/demo',
        cveId: 'CVE-2026-9999',
        packageName: 'ws',
        failureTrace: 'Rejected because assertion hash changed',
        heldOutCheckPassed: false,
      });
      expect(blocked.promoted).toBe(false);
      expect(blocked.skillCandidatePath).toBeNull();

      const promoted = await learnFromNightShiftTrace({
        memory,
        skillsDraftDir: join(dir, 'drafts'),
        repo: 'devprashant19/demo',
        cveId: 'CVE-2026-9999',
        packageName: '@scope/ws',
        failureTrace: 'Updated parser import signature from v1 to v2 cleanly.',
        heldOutCheckPassed: true,
      });
      expect(promoted.promoted).toBe(true);
      expect(promoted.lessonId).toBeTruthy();
      expect(promoted.skillCandidatePath && existsSync(promoted.skillCandidatePath)).toBe(true);

      // Ledger corruption, missing file, and broken link assertions
      expect(verifyProofLedgerFile(join(dir, 'missing-ledger.json')).valid).toBe(false);
      const corruptPath = join(dir, 'corrupt.json');
      writeFileSync(corruptPath, '{bad json', 'utf8');
      expect(verifyProofLedgerFile(corruptPath).reason).toContain('Corrupt JSON');

      const brokenPrevPath = join(dir, 'broken-prev.json');
      writeFileSync(
        brokenPrevPath,
        JSON.stringify({
          entries: [
            {
              receiptId: 'opr-1',
              jobId: 'j-1',
              trustTier: 'strong',
              oracleKind: 'sonarqube-gate',
              passed: true,
              receipt: {},
              prevHash: 'wrong-hash',
              entryHash: '0'.repeat(64),
              createdAt: new Date().toISOString(),
            },
          ],
        }),
        'utf8',
      );
      expect(verifyProofLedgerFile(brokenPrevPath).reason).toContain('Broken prevHash link');

      const badDigestPath = join(dir, 'bad-digest.json');
      writeFileSync(
        badDigestPath,
        JSON.stringify({
          entries: [
            {
              receiptId: 'opr-1',
              jobId: 'j-1',
              trustTier: 'strong',
              oracleKind: 'sonarqube-gate',
              passed: true,
              receipt: {},
              prevHash: '0'.repeat(64),
              entryHash: 'f'.repeat(64),
              createdAt: new Date().toISOString(),
            },
          ],
        }),
        'utf8',
      );
      expect(verifyProofLedgerFile(badDigestPath).reason).toContain('Tampered payload/hash mismatch');
    } finally {
      // Temp directory cleanup happens in afterEach
    }
  });
});
