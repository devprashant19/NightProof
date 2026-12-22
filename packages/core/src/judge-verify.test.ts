import { describe, expect, it } from 'vitest';
import {
  evaluateJudgeReadiness,
  parseUntrustedHooksCount,
  type JudgeReadinessInput,
} from './judge-verify.js';

const BASE_OK: JudgeReadinessInput = {
  tirionBinPresent: true,
  tirionSkillsExitCode: 0,
  tirionHooksExitCode: 0,
  tirionHooksWarnings: 0,
  tirionHooksFailures: 0,
  tirionUntrustedHooksCount: 0,
  tirionVortexExitCode: 0,
  omegaExitCode: 0,
  omegaPackageResolved: true,
  runLogsOk: true,
  runLogEvents: 1026,
  sumsPresent: true,
  sumsValid: true,
  sumsRawValid: true,
  proofLedgerValid: true,
  proofLedgerEntries: 12,
};

describe('evaluateJudgeReadiness', () => {
  it('returns PASS when all binaries, hooks, checksums, logs, and receipts pass cleanly', () => {
    const res = evaluateJudgeReadiness(BASE_OK);
    expect(res.verdict).toBe('PASS');
    expect(res.exitCode).toBe(0);
  });

  it('returns FAIL when tirion binary is missing or hooks are untrusted/changed', () => {
    expect(parseUntrustedHooksCount('3 declared\ntrusted pre_tool_use hook_1\nuntrusted stop hook_2')).toBe(1);
    expect(parseUntrustedHooksCount('hook_1 changed since approval and is not running')).toBe(1);
    expect(parseUntrustedHooksCount('modified  stop hook_1\ninactive post_tool_use hook_2')).toBe(2);

    const noTirion = evaluateJudgeReadiness({ ...BASE_OK, tirionBinPresent: false });
    expect(noTirion.verdict).toBe('FAIL');
    expect(noTirion.exitCode).toBe(1);

    const badHooks = evaluateJudgeReadiness({ ...BASE_OK, tirionUntrustedHooksCount: 1 });
    expect(badHooks.verdict).toBe('FAIL');
    expect(badHooks.reasons[0]).toContain('tirion hooks trust');
  });

  it('returns UNVERIFIED on empty evidence and DEGRADED when CRLF or Omega CLI warning exists', () => {
    const unverified = evaluateJudgeReadiness({ ...BASE_OK, proofLedgerEntries: 0 });
    expect(unverified.verdict).toBe('UNVERIFIED');
    expect(unverified.exitCode).toBe(1);

    const degraded = evaluateJudgeReadiness({ ...BASE_OK, omegaExitCode: 1, sumsRawValid: false });
    expect(degraded.verdict).toBe('DEGRADED');
    expect(degraded.exitCode).toBe(0);

    const strictDegraded = evaluateJudgeReadiness({ ...BASE_OK, omegaExitCode: 1, strict: true });
    expect(strictDegraded.verdict).toBe('DEGRADED');
    expect(strictDegraded.exitCode).toBe(1);

    const failBadLogsAndSums = evaluateJudgeReadiness({
      ...BASE_OK,
      tirionSkillsExitCode: 1,
      tirionHooksExitCode: 1,
      tirionHooksWarnings: 1,
      runLogsOk: false,
      proofLedgerValid: false,
      sumsValid: false,
      omegaExitCode: 1,
      omegaPackageResolved: false,
    });
    expect(failBadLogsAndSums.verdict).toBe('FAIL');
    expect(failBadLogsAndSums.reasons.length).toBeGreaterThanOrEqual(5);

    const unverifiedEmptyLogs = evaluateJudgeReadiness({
      ...BASE_OK,
      sumsPresent: false,
      runLogEvents: 0,
    });
    expect(unverifiedEmptyLogs.verdict).toBe('UNVERIFIED');
  });
});
