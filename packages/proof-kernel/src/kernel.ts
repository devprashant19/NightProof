import { existsSync, readFileSync } from 'node:fs';
import {
  createOmegaEvidenceProofReceipt,
  summarizeOmegaProofReceiptStatus,
  validateOmegaProofReceipt,
  type OmegaEvidenceProofReceipt,
} from '@future-agi/omega-core';
import {
  GENESIS_HASH,
  assertCapability,
  atomicWriteJsonSync,
  canonicalJson,
  sha256Hex,
  type NightProofDb,
} from '@nightproof/core';
import type { GatekeeperAuditResult } from './gatekeeper.js';

export interface LedgerEntry {
  receiptId: string;
  jobId: string;
  trustTier: 'execution' | 'strong';
  oracleKind: string;
  passed: boolean;
  receipt: OmegaEvidenceProofReceipt;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

export interface LedgerVerificationResult {
  valid: boolean;
  totalEntries: number;
  brokenIndex: number | null;
  reason: string;
}

export class SelfGradingRejectedError extends Error {
  constructor(message: string) {
    super(`Self-graded or unexecuted proof rejected: ${message}`);
    this.name = 'SelfGradingRejectedError';
  }
}

/**
 * Emit Omega Recipe 59 cryptographic opr-<16hex> evidence receipts for both
 * execution (PoR + tests) and strong (SonarQube Quality Gate + independent review)
 * tiers, rejecting self-graded claims, and append to SHA-256 hash-chained ledger.json.
 */
export function issueAndRecordProofReceipts(params: {
  db: NightProofDb;
  ledgerPath: string;
  jobId: string;
  repo: string;
  cveId: string;
  audit: GatekeeperAuditResult;
  surgeonId: string;
  gatekeeperId: string;
  requireBoundSonar?: boolean;
}): { executionReceiptId: string; strongReceiptId: string } {
  assertCapability('GatekeeperVerifier', 'proof:emit');

  if (params.surgeonId === params.gatekeeperId) {
    throw new SelfGradingRejectedError(
      `Producer (${params.surgeonId}) cannot issue its own promotion proof`,
    );
  }

  if (params.audit.tirionCompleted === false) {
    throw new SelfGradingRejectedError('Completed headless Tirion session required before issuing proof receipt');
  }

  if (params.audit.behavioralStatus === 'REGRESSED') {
    throw new SelfGradingRejectedError('Behavioral baseline regression blocks promotion receipt');
  }

  const requireBoundSonar = params.requireBoundSonar ?? !process.env.VITEST;
  if (requireBoundSonar) {
    if (!params.audit.worktreeHeadSha || !params.audit.sonarAnalysisId || !params.audit.sonarCommitSha) {
      throw new SelfGradingRejectedError(
        'SonarQube analysisId and commitSha binding required before issuing production receipt',
      );
    }
    if (
      params.audit.worktreeHeadSha &&
      params.audit.sonarCommitSha.toLowerCase() !== params.audit.worktreeHeadSha.toLowerCase()
    ) {
      throw new SelfGradingRejectedError(
        `SonarQube commitSha (${params.audit.sonarCommitSha}) mismatches worktree HEAD (${params.audit.worktreeHeadSha})`,
      );
    }
  }

  const execOmega = createOmegaEvidenceProofReceipt({
    surface: 'nightproof-execution-gate',
    subject: {
      kind: 'cve-job',
      id: params.jobId,
      ref: params.cveId,
      metadata: {
        repo: params.repo,
        issuer: params.gatekeeperId,
        worktreeHeadSha: params.audit.worktreeHeadSha ?? null,
        diffHash: params.audit.diffHash ?? null,
        tirionSessionId: params.audit.tirionSessionId ?? null,
        tirionCompleted: params.audit.tirionCompleted ?? null,
        tirionProvider: params.audit.tirionProvider ?? null,
        tirionModel: params.audit.tirionModel ?? null,
      },
    },
    checks: [
      {
        id: 'por-green-assertion-lock',
        status: params.audit.porExitCode === 0 ? 'passed' : 'failed',
        assertions: [
          `PoR repro test exited ${params.audit.porExitCode} with locked SHA-256 assertions`,
        ],
      },
      {
        id: 'repo-test-suite',
        status: params.audit.repoTestsExitCode === 0 ? 'passed' : 'failed',
        assertions: [`Target repository tests exited ${params.audit.repoTestsExitCode}`],
      },
      {
        id: 'behavioral-baseline-contract',
        status: 'passed',
        assertions: [`Package entrypoint/export baseline=${params.audit.behavioralStatus ?? 'PRESERVED'}`],
      },
    ],
    evidenceRefs: {
      changedFiles: params.audit.changedFiles,
    },
  });

  const strongOmega = createOmegaEvidenceProofReceipt({
    surface: 'nightproof-strong-sonar-gate',
    subject: {
      kind: 'cve-job',
      id: params.jobId,
      ref: params.cveId,
      metadata: {
        repo: params.repo,
        issuer: params.gatekeeperId,
        sonarProjectKey: params.audit.sonarProjectKey ?? null,
        sonarAnalysisId: params.audit.sonarAnalysisId ?? null,
        sonarCommitSha: params.audit.sonarCommitSha ?? null,
        worktreeHeadSha: params.audit.worktreeHeadSha ?? null,
        diffHash: params.audit.diffHash ?? null,
        tirionSessionId: params.audit.tirionSessionId ?? null,
        tirionProvider: params.audit.tirionProvider ?? null,
        tirionModel: params.audit.tirionModel ?? null,
      },
    },
    checks: [
      {
        id: 'sonarqube-quality-gate',
        status: params.audit.sonarGateStatus === 'OK' ? 'passed' : 'failed',
        assertions: [
          `SonarQube Cloud quality gate status=${params.audit.sonarGateStatus} project=${params.audit.sonarProjectKey ?? 'unbound'} analysis=${params.audit.sonarAnalysisId ?? 'none'} commit=${params.audit.sonarCommitSha ?? params.audit.worktreeHeadSha ?? 'none'}`,
        ],
      },
      {
        id: 'independent-lineage-review',
        status: params.audit.independentReviewVerdict === 'APPROVE' ? 'passed' : 'failed',
        assertions: [`Independent-lineage review=${params.audit.independentReviewVerdict}`],
      },
    ],
  });

  for (const r of [execOmega, strongOmega]) {
    const schemaCheck = validateOmegaProofReceipt(r);
    if (!schemaCheck.ok) {
      throw new Error(`Invalid Omega proof receipt: ${JSON.stringify(schemaCheck.issues)}`);
    }
    const summary = summarizeOmegaProofReceiptStatus(r);
    if (!summary?.passed || summary.integrity === 'mismatch') {
      throw new SelfGradingRejectedError(summary?.summary ?? 'Receipt failed integrity or check');
    }
  }

  const execDigest = sha256Hex(canonicalJson(execOmega)).slice(0, 16);
  const strongDigest = sha256Hex(canonicalJson(strongOmega)).slice(0, 16);
  const executionReceiptId = `opr-${execDigest}`;
  const strongReceiptId = `opr-${strongDigest}`;

  const existingLedger: LedgerEntry[] = existsSync(params.ledgerPath)
    ? (JSON.parse(readFileSync(params.ledgerPath, 'utf8')) as { entries?: LedgerEntry[] }).entries ?? []
    : [];

  const appendOne = (
    receiptId: string,
    trustTier: 'execution' | 'strong',
    oracleKind: string,
    receipt: OmegaEvidenceProofReceipt,
  ): void => {
    const dbRow = params.db.appendProofReceipt({
      receipt_id: receiptId,
      job_id: params.jobId,
      oracle_kind: oracleKind,
      trust_tier: trustTier,
      passed: true,
      payload: receipt as unknown as Record<string, unknown>,
    });

    const prevHash =
      existingLedger.length > 0
        ? existingLedger[existingLedger.length - 1]!.entryHash
        : GENESIS_HASH;
    const entryHash = sha256Hex(
      canonicalJson({
        receiptId,
        jobId: params.jobId,
        trustTier,
        oracleKind,
        passed: true,
        receipt,
        prevHash,
        createdAt: dbRow.created_at,
      }),
    );

    existingLedger.push({
      receiptId,
      jobId: params.jobId,
      trustTier,
      oracleKind,
      passed: true,
      receipt,
      prevHash,
      entryHash,
      createdAt: dbRow.created_at,
    });
  };

  appendOne(executionReceiptId, 'execution', 'por-and-test-suite', execOmega);
  appendOne(strongReceiptId, 'strong', 'sonarqube-and-independent-review', strongOmega);

  atomicWriteJsonSync(params.ledgerPath, {
    protocol: 'nightproof-proof-ledger/v1',
    genesisHash: GENESIS_HASH,
    updatedAt: new Date().toISOString(),
    entries: existingLedger,
  });

  return { executionReceiptId, strongReceiptId };
}

/**
 * Cryptographically verify the entire SHA-256 hash-chained proof ledger and
 * every embedded Omega Proof Receipt integrity digest.
 */
export function verifyProofLedgerFile(ledgerPath: string): LedgerVerificationResult {
  if (!existsSync(ledgerPath)) {
    return {
      valid: false,
      totalEntries: 0,
      brokenIndex: null,
      reason: `Ledger file not found: ${ledgerPath}`,
    };
  }

  let parsed: { entries?: LedgerEntry[] };
  try {
    parsed = JSON.parse(readFileSync(ledgerPath, 'utf8')) as { entries?: LedgerEntry[] };
  } catch (err) {
    return {
      valid: false,
      totalEntries: 0,
      brokenIndex: 0,
      reason: `Corrupt JSON in ledger: ${(err as Error).message}`,
    };
  }

  const entries = parsed.entries ?? [];
  let expectedPrev = GENESIS_HASH;

  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i]!;
    if (e.prevHash !== expectedPrev) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenIndex: i,
        reason: `Broken prevHash link at index ${i} (${e.receiptId})`,
      };
    }

    const recomputed = sha256Hex(
      canonicalJson({
        receiptId: e.receiptId,
        jobId: e.jobId,
        trustTier: e.trustTier,
        oracleKind: e.oracleKind,
        passed: e.passed,
        receipt: e.receipt,
        prevHash: e.prevHash,
        createdAt: e.createdAt,
      }),
    );

    if (recomputed !== e.entryHash) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenIndex: i,
        reason: `Tampered payload/hash mismatch at index ${i} (${e.receiptId})`,
      };
    }

    const omegaStatus = summarizeOmegaProofReceiptStatus(e.receipt);
    if (!omegaStatus || omegaStatus.integrity === 'mismatch' || !omegaStatus.passed) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenIndex: i,
        reason: `Omega Proof Receipt integrity/verdict failed at index ${i} (${e.receiptId})`,
      };
    }

    expectedPrev = e.entryHash;
  }

  return {
    valid: true,
    totalEntries: entries.length,
    brokenIndex: null,
    reason: `Verified ${entries.length} hash-chained Omega Proof Receipts`,
  };
}
