import { existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import type { DurableFsmCheckpointer } from './fsm.js';
import type { NightProofDb } from './db.js';
import { resolveSafeExecutable } from './exec.js';

export interface SagaQuarantineInput {
  jobId: string;
  repoDir: string;
  worktreePath: string | null;
  branchName: string | null;
  reason: string;
  actor?: string;
}

/**
 * Omega Recipe 42 Saga compensating rollback + quarantine handler.
 * Cleans up active git worktrees without touching main, records audit trail,
 * and moves the CVE job into STAGE_5B_QUARANTINED (Honest Hall of Shame).
 */
export function executeSagaQuarantine(
  db: NightProofDb,
  fsm: DurableFsmCheckpointer,
  input: SagaQuarantineInput,
): void {
  const gitExec = resolveSafeExecutable('git');
  if (input.worktreePath && existsSync(input.worktreePath)) {
    try {
      execFileSync(
        gitExec.command,
        ['-C', input.repoDir, 'worktree', 'remove', '--force', input.worktreePath],
        { stdio: 'pipe', env: gitExec.env },
      );
    } catch {
      rmSync(input.worktreePath, { recursive: true, force: true });
    }
  }

  try {
    execFileSync(gitExec.command, ['-C', input.repoDir, 'worktree', 'prune'], {
      stdio: 'pipe',
      env: gitExec.env,
    });
  } catch {
    // Non-fatal if repoDir does not yet contain worktrees
  }

  const job = db.getJob(input.jobId);
  if (job) {
    fsm.transition(
      input.jobId,
      'STAGE_5B_QUARANTINED',
      {
        worktree_path: null,
        error_message: input.reason,
      },
      input.actor ?? 'saga-rollback',
    );
  }
}
