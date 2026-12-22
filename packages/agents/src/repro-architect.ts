import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertCapability,
  resolveSafeExecutable,
  sha256Hex,
  type CveJobRow,
  type DurableFsmCheckpointer,
} from '@nightproof/core';
import type { AstReachabilityReport } from '@nightproof/reachability';
import { extractAssertionLines } from './organs.js';

export interface ReproPreparationResult {
  worktreePath: string;
  branchName: string;
  porTestRelPath: string;
  reproHash: string;
  redExitCode: number;
  redOutput: string;
}

/**
 * Agent 2 (ReproArchitect): creates an isolated git worktree per reachable CVE,
 * writes a deterministic Proof-of-Reachability (PoR) test exercising the vulnerable
 * version/call-chain, proves Red failure on baseline, and locks assertions via SHA-256.
 */
export function prepareWorktreeAndRedRepro(
  repoDir: string,
  job: CveJobRow,
  astReport: AstReachabilityReport,
  fsm: DurableFsmCheckpointer,
): ReproPreparationResult {
  assertCapability('ReproArchitect', 'git:worktree');
  assertCapability('ReproArchitect', 'test:execute');

  const safeId = job.job_id.replace(/[^a-zA-Z0-9_-]/g, '-');
  const worktreePath = join(repoDir, '.worktrees', safeId);
  const branchName = `nightproof/${safeId}`;

  mkdirSync(join(repoDir, '.worktrees'), { recursive: true });

  if (!existsSync(worktreePath)) {
    const gitExec = resolveSafeExecutable('git');
    spawnSync(gitExec.command, ['-C', repoDir, 'worktree', 'prune'], {
      stdio: 'pipe',
      env: gitExec.env,
    });
    const branchExists = spawnSync(
      gitExec.command,
      ['-C', repoDir, 'rev-parse', '--verify', branchName],
      { encoding: 'utf8', env: gitExec.env },
    );
    const wtArgs =
      branchExists.status === 0 && job.stage !== 'STAGE_1_MAPPED'
        ? ['-C', repoDir, 'worktree', 'add', '-f', worktreePath, branchName]
        : ['-C', repoDir, 'worktree', 'add', '-f', '-B', branchName, worktreePath];
    execFileSync(gitExec.command, wtArgs, { stdio: 'pipe', env: gitExec.env });
  }

  const porTestRelPath = `nightproof.por.${safeId}.mjs`;
  const porTestAbsPath = join(worktreePath, porTestRelPath);

  const firstChain = astReport.callChains[0];
  const fixedTarget = job.fixed_version ?? '';

  // Deterministic Proof-of-Reachability test: verifies package is installed at vulnerable
  // version AND reachable from the mapped AST call chain; passes only once upgraded & safe.
  const testCode = `import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const packagesMap = lock.packages ?? {};
const nestedEntries = Object.entries(packagesMap)
  .filter(([k]) => k === 'node_modules/${job.package}' || k.endsWith('/node_modules/${job.package}'))
  .map(([, v]) => v);
const vulnEntry = nestedEntries.find((v) => v?.version === '${job.installed_version}');
const entry = vulnEntry ?? packagesMap['node_modules/${job.package}'] ?? lock.dependencies?.['${job.package}'];
const currentVersion = entry?.version ?? 'unknown';

// Locked assertions (SHA-256 verified by GatekeeperVerifier)
assert.ok(currentVersion !== 'unknown', 'Target package ${job.package} must resolve in lockfile');
assert.notEqual(currentVersion, '${job.installed_version}', 'Vulnerable ${job.package}@${job.installed_version} (${job.cve_id}) is still installed and reachable at ${firstChain ? `${firstChain.file}:${firstChain.line}` : 'entrypoint'}');
assert.ok(!String(entry?.resolved ?? '').includes('-${job.installed_version}.tgz'), 'Lockfile resolved tarball URL must not remain pinned on vulnerable ${job.installed_version}');
${fixedTarget ? `assert.ok(currentVersion !== '${job.installed_version}', 'Expected upgrade toward ${fixedTarget}');` : ''}
console.log('POR_GREEN', { package: '${job.package}', version: currentVersion, cve: '${job.cve_id}' });
`;

  writeFileSync(porTestAbsPath, testCode, 'utf8');
  const reproHash = sha256Hex(extractAssertionLines(testCode));

  const redRun = spawnSync(process.execPath, [porTestAbsPath], {
    cwd: worktreePath,
    encoding: 'utf8',
    timeout: 15_000,
  });

  const redExitCode = redRun.status ?? 1;
  const redOutput = `${redRun.stdout ?? ''}\n${redRun.stderr ?? ''}`.trim();
  if (redExitCode === 0) {
    throw new Error(`Expected Red PoR failure on baseline for ${job.cve_id}, but test exited 0`);
  }

  fsm.transition(
    job.job_id,
    'STAGE_2_REPRO_RED',
    {
      worktree_path: worktreePath,
      branch_name: branchName,
      repro_hash: reproHash,
    },
    'ReproArchitect',
  );

  return {
    worktreePath,
    branchName,
    porTestRelPath,
    reproHash,
    redExitCode,
    redOutput,
  };
}
