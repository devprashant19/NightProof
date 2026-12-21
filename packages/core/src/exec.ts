import { existsSync } from 'node:fs';
import { delimiter, dirname, join, relative, resolve } from 'node:path';

const FIXED_BINARY_PATHS: Record<'git' | 'gh', string[]> = {
  git: [
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Program Files\\Git\\bin\\git.exe',
    '/usr/bin/git',
    '/usr/local/bin/git',
  ],
  gh: [
    'C:\\Program Files\\GitHub CLI\\gh.exe',
    '/usr/bin/gh',
    '/usr/local/bin/gh',
  ],
};

const SAFE_UNIX_PATH = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
const SAFE_WIN_PATH = [
  'C:\\Program Files\\nodejs',
  'C:\\Program Files\\Git\\cmd',
  'C:\\Program Files\\GitHub CLI',
  'C:\\Windows\\System32',
].join(delimiter);

/**
 * Resolve an absolute trusted binary path from fixed non-user-writable directories
 * and return a hardened execution environment without mutable PATH entries (S4036).
 */
export function resolveSafeExecutable(tool: 'git' | 'gh'): {
  command: string;
  env: NodeJS.ProcessEnv;
} {
  const candidates = FIXED_BINARY_PATHS[tool];
  const resolved = candidates.find((p) => existsSync(p)) ?? candidates[candidates.length - 1]!;
  return {
    command: resolved,
    env: {
      ...process.env,
      PATH: process.platform === 'win32' ? SAFE_WIN_PATH : SAFE_UNIX_PATH,
    },
  };
}

/**
 * Resolve `node <npm-cli.js>` safely without invoking cmd.exe / shell: true across Windows and Linux.
 */
export function resolveSafeNpm(): {
  command: string;
  prefixArgs: string[];
  env: NodeJS.ProcessEnv;
} {
  const nodeBin = process.execPath;
  const nodeDir = dirname(nodeBin);
  const candidates = [
    join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    resolve(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js',
    '/usr/local/lib/node_modules/npm/bin/npm-cli.js',
    '/usr/lib/node_modules/npm/bin/npm-cli.js',
    '/usr/share/nodejs/npm/bin/npm-cli.js',
  ];
  const npmCli = candidates.find((p) => existsSync(p));
  const base = resolveSafeExecutable('git');
  if (npmCli) {
    return { command: nodeBin, prefixArgs: [npmCli], env: base.env };
  }
  return {
    command: process.platform === 'win32' ? 'C:\\Program Files\\nodejs\\npm.cmd' : '/usr/bin/npm',
    prefixArgs: [],
    env: base.env,
  };
}

/**
 * Normalize a filesystem artifact path to a POSIX repo-relative path for cross-platform provenance.
 */
export function toRepoRelativePosix(rootDir: string, targetPath: string): string {
  if (!targetPath) return '';
  const posixRoot = rootDir.replace(/\\/g, '/');
  const posixTarget = targetPath.replace(/\\/g, '/');
  return relative(posixRoot, posixTarget).replace(/\\/g, '/');
}
