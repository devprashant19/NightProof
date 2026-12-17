import { existsSync } from 'node:fs';
import { delimiter } from 'node:path';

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
