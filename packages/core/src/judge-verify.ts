export type JudgeReadinessVerdict = 'PASS' | 'DEGRADED' | 'FAIL' | 'UNVERIFIED';

export interface JudgeReadinessInput {
  tirionBinPresent: boolean;
  tirionSkillsExitCode: number;
  tirionHooksExitCode: number;
  tirionHooksWarnings: number;
  tirionHooksFailures: number;
  tirionUntrustedHooksCount: number;
  tirionVortexExitCode: number;
  omegaExitCode: number;
  omegaPackageResolved: boolean;
  runLogsOk: boolean;
  runLogEvents: number;
  sumsPresent: boolean;
  sumsValid: boolean;
  sumsRawValid: boolean;
  proofLedgerValid: boolean;
  proofLedgerEntries: number;
  strict?: boolean;
}

export interface JudgeReadinessResult {
  verdict: JudgeReadinessVerdict;
  exitCode: number;
  reasons: string[];
}

/**
 * Count untrusted, modified, or inactive hooks reported by `tirion hooks list`.
 */
export function parseUntrustedHooksCount(output: string): number {
  let untrusted = 0;
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim().toLowerCase();
    if (!line || line.startsWith('status') || /^\d+\s+declared/.test(line)) continue;
    if (
      line.startsWith('untrusted') ||
      line.startsWith('modified') ||
      line.startsWith('inactive') ||
      line.startsWith('disabled') ||
      line.startsWith('blocked') ||
      line.includes('changed since approval') ||
      line.includes('not running')
    ) {
      untrusted += 1;
    }
  }
  return untrusted;
}

/**
 * Compute an explicit 4-state readiness verdict (PASS / DEGRADED / FAIL / UNVERIFIED)
 * so missing binaries, inactive hooks, or checksum discrepancies never masquerade as PASS.
 */
export function evaluateJudgeReadiness(input: JudgeReadinessInput): JudgeReadinessResult {
  const failReasons: string[] = [];
  const unverifiedReasons: string[] = [];
  const degradedReasons: string[] = [];

  if (!input.tirionBinPresent) failReasons.push('tirion binary missing');
  if (input.tirionSkillsExitCode !== 0) failReasons.push(`tirion skills validate exited ${input.tirionSkillsExitCode}`);
  if (input.tirionHooksExitCode !== 0) failReasons.push(`tirion hooks doctor exited ${input.tirionHooksExitCode}`);
  if (input.tirionHooksFailures > 0 || input.tirionHooksWarnings > 0) {
    failReasons.push(`tirion hooks doctor warnings=${input.tirionHooksWarnings} failures=${input.tirionHooksFailures}`);
  }
  if (input.tirionUntrustedHooksCount > 0) {
    failReasons.push(
      `tirion untrusted/inactive hooks=${input.tirionUntrustedHooksCount} (run: tirion hooks trust)`,
    );
  }
  if (!input.runLogsOk) failReasons.push('run logs validation failed');
  if (!input.proofLedgerValid) failReasons.push('proof ledger hash chain invalid');
  if (input.sumsPresent && !input.sumsValid) failReasons.push('runs/SHA256SUMS checksum mismatch');
  if (!input.omegaPackageResolved && input.omegaExitCode !== 0) {
    failReasons.push('omega CLI and workspace packages unavailable');
  }

  if (failReasons.length > 0) {
    return { verdict: 'FAIL', exitCode: 1, reasons: failReasons };
  }

  if (!input.sumsPresent) unverifiedReasons.push('runs/SHA256SUMS missing');
  if (input.proofLedgerEntries === 0) unverifiedReasons.push('proof ledger contains 0 receipts');
  if (input.runLogEvents === 0) unverifiedReasons.push('runs/*.jsonl contains 0 events');

  if (unverifiedReasons.length > 0) {
    return { verdict: 'UNVERIFIED', exitCode: 1, reasons: unverifiedReasons };
  }

  if (input.omegaExitCode !== 0) {
    degradedReasons.push(`omega CLI exited ${input.omegaExitCode} (workspace SDK resolved)`);
  }
  if (input.tirionVortexExitCode !== 0) {
    degradedReasons.push(`tirion vortex status exited ${input.tirionVortexExitCode}`);
  }
  if (!input.sumsRawValid) {
    degradedReasons.push('CRLF raw byte mismatch in working tree (LF checksum verified; run git add --renormalize runs/)');
  }

  if (degradedReasons.length > 0) {
    return {
      verdict: 'DEGRADED',
      exitCode: input.strict ? 1 : 0,
      reasons: degradedReasons,
    };
  }

  return {
    verdict: 'PASS',
    exitCode: 0,
    reasons: ['All sponsor binaries, hooks, skills, checksums, logs, and proof receipts verified'],
  };
}
