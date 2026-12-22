import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DurableFsmCheckpointer, NightProofDb, resolveSafeExecutable } from '@nightproof/core';
import { decideApprovalGate, findExistingRemoteDraftPr, publishDraftPrAndWaitNode, publishDraftPrIdempotent } from './approvals.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Approval Wait Nodes', () => {
  it('commits verified patch in local worktree, parks Recipe 35 Wait Node, and records decision audit', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-apr-test-'));
    tempDirs.push(dir);
    const worktreeDir = join(dir, 'wt');
    const git = resolveSafeExecutable('git');
    execFileSync(git.command, ['init', worktreeDir], { stdio: 'pipe', env: git.env });
    execFileSync(git.command, ['-C', worktreeDir, 'config', 'user.email', 'test@nightproof.local'], { stdio: 'pipe', env: git.env });
    execFileSync(git.command, ['-C', worktreeDir, 'config', 'user.name', 'NightProof Test'], { stdio: 'pipe', env: git.env });
    writeFileSync(join(worktreeDir, 'package.json'), '{"name":"demo","version":"1.0.0"}\n', 'utf8');
    execFileSync(git.command, ['-C', worktreeDir, 'add', 'package.json'], { stdio: 'pipe', env: git.env });
    execFileSync(git.command, ['-C', worktreeDir, 'commit', '-m', 'chore: init'], { stdio: 'pipe', env: git.env });

    writeFileSync(join(worktreeDir, 'package.json'), '{"name":"demo","version":"1.0.1"}\n', 'utf8');

    const db = new NightProofDb(join(dir, 'apr.db'));
    const fsm = new DurableFsmCheckpointer(db, join(dir, 'snapshots'));
    try {
      expect(() =>
        decideApprovalGate(db, 'wfr-missing', 'rejected', 'judge', 'not found'),
      ).toThrow('Approval wait node not found: wfr-missing');

      execFileSync(git.command, ['-C', worktreeDir, 'commit', '-am', 'proposal'], { env: git.env });
    const verifiedCommit = execFileSync(git.command, ['-C', worktreeDir, 'rev-parse', 'HEAD'], { encoding: 'utf8', env: git.env }).trim();
    const job = {
        job_id: 'job-apr-1',
        shift_id: 'shift-apr',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2025-2222',
        package: 'ws',
        installed_version: '7.0.0',
        fixed_version: '7.5.10',
        cvss: 7.5,
        reachable: 1,
        reachability_status: 'REACHABLE' as const,
        blast_radius: 8,
        stage: 'STAGE_4_GATE_VERIFIED' as const,
        worktree_path: worktreeDir,
        branch_name: 'nightproof/cve-2025-2222',
        pr_url: null,
        tirion_session_id: 'tirion-1',
        repro_hash: 'deadbeef',
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      };
      db.upsertJob(job);

      const waitRes = publishDraftPrAndWaitNode({
        db,
        fsm,
        job,
        verifiedCommit,
        worktreePath: worktreeDir,
        branchName: 'nightproof/cve-2025-2222',
        executionReceiptId: 'opr-exec-1',
        strongReceiptId: 'opr-strong-1',
        pushRemote: false,
      });

      expect(waitRes.workflowRunId).toBe('wfr-job-apr-1');
      expect(waitRes.pushedBranch).toBe(false);
      expect(waitRes.gate.status).toBe('waiting');
      expect(db.getJob('job-apr-1')?.stage).toBe('STAGE_5A_PR_WAITING');

      const updated = decideApprovalGate(
        db,
        'wfr-job-apr-1',
        'rejected',
        'sec-lead',
        'Hold until staging smoke verification finishes',
      );
      expect(updated.status).toBe('rejected');
      expect(updated.approver).toBe('sec-lead');
      expect(updated.decided_at).toBeTruthy();

      const events = db.listAuditEvents(10);
      expect(events.some((e) => e.kind === 'WAIT_NODE_DECISION')).toBe(true);

      const idempotentLocal = await publishDraftPrIdempotent({
        db,
        fsm,
        effectDbPath: join(dir, 'effects.db'),
        job,
        verifiedCommit,
        worktreePath: worktreeDir,
        branchName: 'nightproof/cve-2025-2222',
        executionReceiptId: 'opr-exec-1',
        strongReceiptId: 'opr-strong-1',
        pushRemote: false,
      });
      expect(idempotentLocal.effectSource).toBe('local-only');
      expect(findExistingRemoteDraftPr('devprashant19/nonexistent-repo-nightproof', 'missing-branch')).toBeNull();

      // Bare local git remote exercises pushRemote:true idempotent SideEffectGateway run + ledger replay
      const bareDir = join(dir, 'bare-origin.git');
      execFileSync(git.command, ['init', '--bare', bareDir], { stdio: 'pipe', env: git.env });
      execFileSync(git.command, ['-C', worktreeDir, 'checkout', '-b', 'nightproof/cve-2025-2222'], {
        stdio: 'pipe',
        env: git.env,
      });
      execFileSync(git.command, ['-C', worktreeDir, 'remote', 'add', 'origin', bareDir], {
        stdio: 'pipe',
        env: git.env,
      });
      const remoteJob = {
        ...job,
        job_id: 'job-apr-remote-1',
        pr_url: 'https://github.com/devprashant19/demo/pull/99',
      };
      db.upsertJob(remoteJob);
      const effectsDb = join(dir, 'remote-effects.db');

      writeFileSync(join(worktreeDir, 'package.json'), 'mutated');
      expect(() => publishDraftPrAndWaitNode({
        db, fsm, job: remoteJob, worktreePath: worktreeDir, verifiedCommit,
        branchName: 'nightproof/cve-2025-2222', executionReceiptId: 'opr-exec-r1', strongReceiptId: 'opr-strong-r1',
      })).toThrow('mutated verified proposal');
      execFileSync(git.command, ['-C', worktreeDir, 'restore', 'package.json'], { env: git.env });

      const firstPush = await publishDraftPrIdempotent({
        db,
        fsm,
        effectDbPath: effectsDb,
        job: remoteJob,
        verifiedCommit,
        worktreePath: worktreeDir,
        branchName: 'nightproof/cve-2025-2222',
        executionReceiptId: 'opr-exec-r1',
        strongReceiptId: 'opr-strong-r1',
        pushRemote: true,
      });
      expect(firstPush.effectSource).toBe('performed');
      expect(firstPush.pushedBranch).toBe(true);
      expect(firstPush.prUrl).toBe('https://github.com/devprashant19/demo/pull/99');

      const replayPush = await publishDraftPrIdempotent({
        db,
        fsm,
        effectDbPath: effectsDb,
        job: remoteJob,
        verifiedCommit,
        worktreePath: worktreeDir,
        branchName: 'nightproof/cve-2025-2222',
        executionReceiptId: 'opr-exec-r1',
        strongReceiptId: 'opr-strong-r1',
        pushRemote: true,
      });
      expect(replayPush.effectSource).toBe('ledger');
      expect(replayPush.prUrl).toBe('https://github.com/devprashant19/demo/pull/99');
    } finally {
      db.close();
    }
  });
});
