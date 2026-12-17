import { execFileSync, spawnSync } from 'node:child_process';
import {
  assertCapability,
  resolveSafeExecutable,
  type ApprovalGateRow,
  type CveJobRow,
  type DurableFsmCheckpointer,
  type NightProofDb,
} from '@nightproof/core';

export interface DraftPrWaitResult {
  workflowRunId: string;
  prUrl: string | null;
  pushedBranch: boolean;
  gate: ApprovalGateRow;
}

/**
 * Commit verified changes in the isolated worktree, optionally push & open a real
 * GitHub Draft PR, and park the job at an Omega Recipe 35 Morning Approval Wait Node.
 */
export function publishDraftPrAndWaitNode(params: {
  db: NightProofDb;
  fsm: DurableFsmCheckpointer;
  job: CveJobRow;
  worktreePath: string;
  branchName: string;
  executionReceiptId: string;
  strongReceiptId: string;
  pushRemote?: boolean;
}): DraftPrWaitResult {
  assertCapability('GatekeeperVerifier', 'git:push_draft_pr');

  const gitExec = resolveSafeExecutable('git');
  const ghExec = resolveSafeExecutable('gh');

  try {
    execFileSync(gitExec.command, ['-C', params.worktreePath, 'add', '-A'], {
      stdio: 'pipe',
      env: gitExec.env,
    });
    const status = execFileSync(gitExec.command, ['-C', params.worktreePath, 'status', '--porcelain'], {
      encoding: 'utf8',
      env: gitExec.env,
    }).trim();
    if (status.length > 0) {
      execFileSync(
        gitExec.command,
        [
          '-C',
          params.worktreePath,
          'commit',
          '-m',
          `fix(security): patch ${params.job.cve_id} in ${params.job.package}`,
        ],
        { stdio: 'pipe', env: gitExec.env },
      );
    }
  } catch {
    // Branch may already hold commit on crash recovery
  }

  let prUrl: string | null = params.job.pr_url;
  let pushedBranch = false;

  if (params.pushRemote) {
    const pushRes = spawnSync(
      gitExec.command,
      ['-C', params.worktreePath, 'push', '-u', 'origin', params.branchName],
      { encoding: 'utf8', timeout: 30_000, env: gitExec.env },
    );
    if (pushRes.status === 0) {
      pushedBranch = true;
      if (!prUrl) {
        const prRes = spawnSync(
          ghExec.command,
          [
            'pr',
            'create',
            '--draft',
            '--repo',
            params.job.repo,
            '--head',
            params.branchName,
            '--title',
            `fix(security): resolve ${params.job.cve_id} (${params.job.package})`,
            '--body',
            [
              `## NightProof Verified CVE Patch`,
              `- **CVE:** ${params.job.cve_id} (CVSS ${params.job.cvss})`,
              `- **Upgrade:** \`${params.job.package}@${params.job.installed_version}\` -> \`${params.job.fixed_version ?? 'patched'}\``,
              `- **Execution Receipt:** \`${params.executionReceiptId}\``,
              `- **Strong Gate Receipt:** \`${params.strongReceiptId}\``,
              `- **PoR Lock SHA-256:** \`${params.job.repro_hash ?? 'locked'}\``,
            ].join('\n'),
          ],
          { encoding: 'utf8', timeout: 30_000, env: ghExec.env },
        );
        if (prRes.status === 0 && prRes.stdout.trim()) {
          prUrl = prRes.stdout.trim().split(/\r?\n/).pop() ?? null;
        }
      }
    }
  }

  const workflowRunId = `wfr-${params.job.job_id}`;
  const gate: ApprovalGateRow = {
    workflow_run_id: workflowRunId,
    job_id: params.job.job_id,
    repo: params.job.repo,
    cve_id: params.job.cve_id,
    pr_url: prUrl,
    status: 'waiting',
    approver: null,
    reason: null,
    decided_at: null,
    created_at: new Date().toISOString(),
  };

  params.db.upsertApprovalGate(gate);
  params.fsm.transition(
    params.job.job_id,
    'STAGE_5A_PR_WAITING',
    { pr_url: prUrl },
    'ProofKernel',
  );

  return { workflowRunId, prUrl, pushedBranch, gate };
}

/**
 * Resume a parked Omega Recipe 35 Morning Approval Wait Node via CLI or Web UI.
 */
export function decideApprovalGate(
  db: NightProofDb,
  workflowRunId: string,
  decision: 'approved' | 'rejected',
  approver: string,
  reason: string,
): ApprovalGateRow {
  const existing = db.getApprovalGate(workflowRunId);
  if (!existing) {
    throw new Error(`Approval wait node not found: ${workflowRunId}`);
  }
  const updated: ApprovalGateRow = {
    ...existing,
    status: decision,
    approver,
    reason,
    decided_at: new Date().toISOString(),
  };
  db.upsertApprovalGate(updated);
  const job = db.getJob(existing.job_id);
  if (job) {
    db.appendAuditEvent({
      event_id: `evt-apr-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      shift_id: job.shift_id,
      job_id: existing.job_id,
      kind: 'WAIT_NODE_DECISION',
      actor: approver,
      payload: { workflowRunId, decision, reason },
    });
  }
  return updated;
}
