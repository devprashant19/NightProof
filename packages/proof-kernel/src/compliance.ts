import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  GENESIS_HASH,
  sha256Hex,
  type ApprovalGateRow,
  type CveJobRow,
  type ProofReceiptRow,
} from '@nightproof/core';
import type { LedgerEntry } from './kernel.js';

export interface PrReadinessAssessment {
  jobId: string;
  cveId: string;
  score: number;
  checks: {
    porLocked: boolean;
    independentReceipts: boolean;
    stageWaiting: boolean;
    draftPrPublished: boolean;
  };
}

export interface LedgerMerkleProof {
  algorithm: 'SHA-256';
  leafCount: number;
  merkleRoot: string;
  leaves: string[];
}

/**
 * Compute a deterministic binary SHA-256 Merkle root over all hash-chained
 * proof ledger entries for compact external verification.
 */
export function computeProofLedgerMerkleRoot(ledgerPath: string): LedgerMerkleProof {
  if (!existsSync(ledgerPath)) {
    return {
      algorithm: 'SHA-256',
      leafCount: 0,
      merkleRoot: GENESIS_HASH,
      leaves: [],
    };
  }
  const parsed = JSON.parse(readFileSync(ledgerPath, 'utf8')) as { entries?: LedgerEntry[] };
  const leaves = (parsed.entries ?? []).map((e) => e.entryHash);
  if (leaves.length === 0) {
    return {
      algorithm: 'SHA-256',
      leafCount: 0,
      merkleRoot: GENESIS_HASH,
      leaves: [],
    };
  }

  let level = [...leaves];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = level[i + 1] ?? left;
      next.push(sha256Hex(`${left}:${right}`));
    }
    level = next;
  }

  return {
    algorithm: 'SHA-256',
    leafCount: leaves.length,
    merkleRoot: level[0]!,
    leaves,
  };
}

/**
 * Verify TypeScript compilation cleanly inside a patched worktree when tsconfig.json
 * and local TypeScript compiler are available, preventing build-breaking CVE upgrades.
 */
export function checkWorktreeTypeRegression(
  worktreePath: string,
  fallbackTscBin?: string,
): { checked: boolean; passed: boolean; exitCode: number; output: string } {
  const tsconfig = join(worktreePath, 'tsconfig.json');
  if (!existsSync(tsconfig)) {
    return { checked: false, passed: true, exitCode: 0, output: 'No tsconfig.json present; skipped' };
  }
  const localTsc = resolve(worktreePath, 'node_modules', 'typescript', 'bin', 'tsc');
  const tscBin = existsSync(localTsc) ? localTsc : fallbackTscBin;
  if (!tscBin || !existsSync(tscBin)) {
    return { checked: false, passed: true, exitCode: 0, output: 'No local tsc compiler found; skipped' };
  }

  const res = spawnSync(process.execPath, [tscBin, '--noEmit', '-p', tsconfig], {
    cwd: worktreePath,
    encoding: 'utf8',
    timeout: 60_000,
  });
  return {
    checked: true,
    passed: (res.status ?? 1) === 0,
    exitCode: res.status ?? 1,
    output: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim().slice(0, 1500),
  };
}

/**
 * Score Draft PR morning readiness (0-100) from objective PoR, Proof Kernel, FSM, and PR checks.
 */
export function computePrReadinessScore(
  job: CveJobRow,
  receipts: ReadonlyArray<ProofReceiptRow>,
  gate?: ApprovalGateRow | null,
): PrReadinessAssessment {
  const porLocked = Boolean(job.repro_hash);
  const jobReceipts = receipts.filter((r) => r.job_id === job.job_id && r.passed === 1);
  const hasExec = jobReceipts.some((r) => r.trust_tier === 'execution');
  const hasStrong = jobReceipts.some((r) => r.trust_tier === 'strong');
  const independentReceipts = hasExec && hasStrong;
  const stageWaiting = job.stage === 'STAGE_5A_PR_WAITING';
  const draftPrPublished = Boolean(gate?.pr_url ?? job.pr_url);

  const score =
    (porLocked ? 25 : 0) +
    (independentReceipts ? 35 : 0) +
    (stageWaiting ? 20 : 0) +
    (draftPrPublished ? 20 : 0);

  return {
    jobId: job.job_id,
    cveId: job.cve_id,
    score,
    checks: {
      porLocked,
      independentReceipts,
      stageWaiting,
      draftPrPublished,
    },
  };
}
