import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import {
  collectNightStats,
  evaluateJudgeReadiness,
  parseUntrustedHooksCount,
  probeOmegaCli,
  validateRunLogsDirectory,
} from '../packages/core/dist/index.js';
import { verifyProofLedgerFile } from '../packages/proof-kernel/dist/index.js';
import { resolveTirionBinary } from '../packages/agents/dist/index.js';

const root = process.cwd();
const strictMode = process.argv.includes('--strict');
const tirionBin = resolveTirionBinary();

function runCmd(cmd, args) {
  const res = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout: 20_000 });
  return {
    exitCode: res.status ?? 1,
    output: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim(),
  };
}

const checks = {};
let hooksWarnings = 0;
let hooksFailures = 0;
let untrustedHooksCount = 0;

if (tirionBin) {
  checks.tirionSkills = runCmd(tirionBin, ['skills', 'validate']);
  checks.tirionHooks = runCmd(tirionBin, ['doctor', '--only', 'hooks', '--json']);
  checks.tirionHooksList = runCmd(tirionBin, ['hooks', 'list']);
  checks.tirionVortex = runCmd(tirionBin, ['vortex', 'status', '--json']);

  try {
    const parsedDoctor = JSON.parse(checks.tirionHooks.output);
    hooksWarnings = parsedDoctor?.data?.warnings;
    hooksFailures = parsedDoctor?.data?.failures;
    if (![hooksWarnings, hooksFailures].every(n => Number.isInteger(n) && n >= 0)) hooksFailures = 1;
  } catch {
    hooksFailures = 1;
  }
  if (checks.tirionHooksList.exitCode !== 0 || !checks.tirionHooksList.output.includes('hook_')) hooksFailures = 1;
  untrustedHooksCount = parseUntrustedHooksCount(checks.tirionHooksList.output);
  checks.tirionHooksList.untrustedCount = untrustedHooksCount;
} else {
  checks.tirionBinary = { exitCode: 1, output: 'tirion binary not found' };
}

checks.omegaCli = probeOmegaCli();
checks.runLogs = validateRunLogsDirectory(resolve(root, 'runs'));
const nightStats = collectNightStats(resolve(root, 'runs'));
checks.checksums = nightStats.sumsVerification;

const ledgerPath = resolve(root, 'runs', 'evidence', 'ledger.json');
checks.proofLedger = existsSync(ledgerPath)
  ? verifyProofLedgerFile(ledgerPath)
  : { valid: true, totalEntries: 0, note: 'Ledger not yet generated' };

const readiness = evaluateJudgeReadiness({
  tirionBinPresent: Boolean(tirionBin),
  tirionSkillsExitCode: checks.tirionSkills?.exitCode ?? 1,
  tirionHooksExitCode: checks.tirionHooks?.exitCode ?? 1,
  tirionHooksWarnings: hooksWarnings,
  tirionHooksFailures: hooksFailures,
  tirionUntrustedHooksCount: untrustedHooksCount,
  tirionVortexExitCode: checks.tirionVortex?.exitCode ?? 1,
  omegaExitCode: checks.omegaCli.exitCode,
  omegaPackageResolved: checks.omegaCli.source === 'package',
  runLogsOk: checks.runLogs.ok,
  runLogEvents: nightStats.totalEvents,
  sumsPresent: nightStats.sumsVerification.present,
  sumsValid: nightStats.sumsVerification.valid,
  sumsRawValid: nightStats.sumsVerification.rawValid,
  proofLedgerValid: checks.proofLedger.valid !== false,
  proofLedgerEntries: checks.proofLedger.totalEntries ?? 0,
  strict: strictMode,
});

console.log(
  JSON.stringify(
    {
      verdict: readiness.verdict,
      reasons: readiness.reasons,
      strictMode,
      checkedAt: new Date().toISOString(),
      tirionBin,
      checks,
    },
    null,
    2,
  ),
);

process.exit(readiness.exitCode);
