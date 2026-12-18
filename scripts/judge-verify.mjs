import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { probeOmegaCli, validateRunLogsDirectory } from '../packages/core/dist/index.js';
import { verifyProofLedgerFile } from '../packages/proof-kernel/dist/index.js';
import { resolveTirionBinary } from '../packages/agents/dist/index.js';

const root = process.cwd();
const tirionBin = resolveTirionBinary();

function runCmd(cmd, args) {
  const res = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout: 20_000 });
  return {
    exitCode: res.status ?? 1,
    output: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim(),
  };
}

const checks = {};

if (tirionBin) {
  checks.tirionSkills = runCmd(tirionBin, ['skills', 'validate']);
  checks.tirionHooks = runCmd(tirionBin, ['doctor', '--only', 'hooks']);
  checks.tirionVortex = runCmd(tirionBin, ['vortex', 'status', '--json']);
} else {
  checks.tirionBinary = { exitCode: 1, output: 'tirion binary not found' };
}

checks.omegaCli = probeOmegaCli();
checks.runLogs = validateRunLogsDirectory(resolve(root, 'runs'));

const ledgerPath = resolve(root, 'runs', 'evidence', 'ledger.json');
checks.proofLedger = existsSync(ledgerPath)
  ? verifyProofLedgerFile(ledgerPath)
  : { valid: true, totalEntries: 0, note: 'Ledger not yet generated' };

const omegaResolved =
  checks.omegaCli.source === 'package' || checks.omegaCli.exitCode === 0;

const criticalOk =
  omegaResolved &&
  checks.runLogs.ok &&
  checks.proofLedger.valid !== false &&
  (!tirionBin || (checks.tirionSkills.exitCode === 0 && checks.tirionHooks.exitCode === 0));

console.log(
  JSON.stringify(
    {
      verdict: criticalOk ? 'PASS' : 'FAIL',
      checkedAt: new Date().toISOString(),
      tirionBin,
      checks,
    },
    null,
    2,
  ),
);

process.exit(criticalOk ? 0 : 1);
