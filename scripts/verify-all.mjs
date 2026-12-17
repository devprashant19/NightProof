import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';

const npmCliPath = resolve(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
const useNpmCli = existsSync(npmCliPath);

const STEPS = [
  { name: 'typecheck', script: 'typecheck' },
  { name: 'test', script: 'test' },
  { name: 'verify:ledger', script: 'verify:ledger' },
  { name: 'judge:verify', script: 'judge:verify' },
  { name: 'test:pull-the-plug', script: 'test:pull-the-plug' },
  { name: 'test:omega', script: 'test:omega' },
  { name: 'test:proof-kernel', script: 'test:proof-kernel' },
  { name: 'test:redteam', script: 'test:redteam' },
  { name: 'test:multinode', script: 'test:multinode' },
];

const results = [];
let allPassed = true;

for (const step of STEPS) {
  const startedAt = Date.now();
  const cmd = useNpmCli ? process.execPath : resolve(dirname(process.execPath), process.platform === 'win32' ? 'npm.cmd' : 'npm');
  const args = useNpmCli ? [npmCliPath, 'run', step.script] : ['run', step.script];
  const res = spawnSync(cmd, args, {
    cwd: process.cwd(),
    env: { ...process.env, NODE_NO_WARNINGS: '1' },
    encoding: 'utf8',
    timeout: 120_000,
  });
  const ok = (res.status ?? 1) === 0;
  if (!ok) allPassed = false;
  results.push({
    step: step.name,
    passed: ok,
    exitCode: res.status ?? 1,
    durationMs: Date.now() - startedAt,
  });
  if (!ok) {
    console.error(`[verify-all] FAILED on ${step.name}`);
    if (res.stdout) console.error(res.stdout);
    if (res.stderr) console.error(res.stderr);
    break;
  }
}

console.log(
  JSON.stringify(
    {
      verdict: allPassed ? 'PASS' : 'FAIL',
      verifiedAt: new Date().toISOString(),
      results,
    },
    null,
    2,
  ),
);

process.exit(allPassed ? 0 : 1);
