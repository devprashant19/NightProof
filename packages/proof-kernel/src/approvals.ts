import { execFileSync, spawnSync } from 'node:child_process';
import {
  assertCapability,
  computeEffectKey,
  resolveSafeExecutable,
  SideEffectGateway,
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
  verifiedCommit?: string;
}): DraftPrWaitResult {
  assertCapability('GatekeeperVerifier', 'git:push_draft_pr');

  const gitExec = resolveSafeExecutable('git');
  const ghExec = resolveSafeExecutable('gh');

  const verified = params.verifiedCommit;
  const git = (...args: string[]) => execFileSync(gitExec.command, ['-C', params.worktreePath, ...args],
    { encoding: 'utf8', env: gitExec.env, stdio: 'pipe' }).trim();
  if (!verified || git('rev-parse', 'HEAD') !== verified || git('status', '--porcelain', '--untracked-files=no')) {
    throw new Error('Cannot publish missing or mutated verified proposal');
  }

  let prUrl: string | null = params.job.pr_url?.startsWith('https://') ? params.job.pr_url : null;
  let pushedBranch = false;

  if (params.pushRemote) {
    const pushRes = spawnSync(
      gitExec.command,
      ['-C', params.worktreePath, 'push', 'origin', verified + ':refs/heads/' + params.branchName],
      { encoding: 'utf8', timeout: 30_000, env: gitExec.env },
    );
    if (pushRes.status !== 0) throw new Error('Verified proposal push failed');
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
        } else {
          prUrl = findExistingRemoteDraftPr(params.job.repo, params.branchName, params.verifiedCommit);
        }
      }
    }
  } else if (!prUrl && params.job.pr_url) {
    prUrl = params.job.pr_url;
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
  const currentJob = params.db.getJob(params.job.job_id);
  if (currentJob && prUrl && currentJob.pr_url !== prUrl) {
    params.db.upsertJob({
      ...currentJob,
      pr_url: prUrl,
      updated_at: new Date().toISOString(),
    });
  }

  return { workflowRunId, prUrl, pushedBranch, gate };
}

/**
 * Reconcile whether a remote GitHub Draft PR already exists for a branch before opening one.
 */
export function findExistingRemoteDraftPr(repo: string, branchName: string, expectedSha?: string): string | null {
  const ghExec = resolveSafeExecutable('gh');
  const res = spawnSync(
    ghExec.command,
    ['pr', 'list', '--repo', repo, '--head', branchName, '--state', 'open', '--json', 'url,headRefOid,isDraft'],
    { encoding: 'utf8', timeout: 20_000, env: ghExec.env },
  );
  if (res.status !== 0 || !res.stdout.trim()) return null;
  try {
    const parsed = JSON.parse(res.stdout) as Array<{ url?: string; headRefOid?: string; isDraft?: boolean }>;
    return parsed.find(pr => pr.isDraft && (!expectedSha || pr.headRefOid === expectedSha))?.url ?? null;
  } catch {
    return null;
  }
}

/**
 * Crash-safe idempotent Draft PR publication backed by NightProof's SideEffectGateway
 * (Omega SqliteSideEffectLedger + remote reconciliation before gh pr create).
 */
export async function publishDraftPrIdempotent(params: {
  db: NightProofDb;
  fsm: DurableFsmCheckpointer;
  effectDbPath: string;
  job: CveJobRow;
  worktreePath: string;
  branchName: string;
  executionReceiptId: string;
  strongReceiptId: string;
  pushRemote?: boolean;
  verifiedCommit?: string;
}): Promise<DraftPrWaitResult & { effectSource: 'ledger' | 'reconciled' | 'performed' | 'local-only' }> {
  if (!params.pushRemote) {
    const localRes = publishDraftPrAndWaitNode({ ...params, pushRemote: false });
    return { ...localRes, effectSource: 'local-only' };
  }

  const gateway = new SideEffectGateway(params.effectDbPath);
  try {
    const key = computeEffectKey({
      repo: params.job.repo,
      jobId: params.job.job_id,
      branch: params.branchName,
      revision: params.verifiedCommit,
      action: 'publish_draft_pr',
    });

    const outcome = await gateway.run<{ prUrl: string; pushedBranch: boolean }>({
      key,
      action: 'publish_draft_pr',
      reconcile: async () => {
        const existingUrl = findExistingRemoteDraftPr(params.job.repo, params.branchName, params.verifiedCommit);
        return existingUrl ? { prUrl: existingUrl, pushedBranch: true } : undefined;
      },
      act: async () => {
        const res = publishDraftPrAndWaitNode(params);
        if (!res.prUrl) {
          throw new Error(`Remote Draft PR creation returned null for ${params.job.repo}:${params.branchName}`);
        }
        return { prUrl: res.prUrl, pushedBranch: res.pushedBranch };
      },
    });

    const git = resolveSafeExecutable('git');
    const remote = execFileSync(git.command, [
      '-C', params.worktreePath, 'ls-remote', '--heads', 'origin', 'refs/heads/' + params.branchName,
    ], { encoding: 'utf8', timeout: 30_000, env: git.env });
    if (remote.split(/\s/)[0] !== params.verifiedCommit) {
      throw new Error('Remote proposal no longer matches verified revision');
    }
    const synced = publishDraftPrAndWaitNode({
      ...params,
      job: { ...params.job, pr_url: outcome.result.prUrl },
      pushRemote: false,
    });
    return {
      ...synced,
      prUrl: outcome.result.prUrl,
      pushedBranch: outcome.result.pushedBranch,
      effectSource: outcome.source,
    };
  } finally {
    gateway.close();
  }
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
