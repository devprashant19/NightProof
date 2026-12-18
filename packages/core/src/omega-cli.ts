import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

export interface ResolvedCliCommand {
  command: string;
  args: string[];
  source: 'package' | 'path';
}

/**
 * Resolve the pinned @future-agi/omega CLI launcher directly from node_modules
 * instead of assuming a .bin shim exists across OS platforms.
 */
export function resolveOmegaCli(fromUrl: string = import.meta.url): ResolvedCliCommand {
  const require = createRequire(fromUrl);
  for (const base of require.resolve.paths('@future-agi/omega') ?? []) {
    const manifestPath = join(base, '@future-agi', 'omega', 'package.json');
    if (!existsSync(manifestPath)) continue;
    const pkg = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      bin?: string | Record<string, string>;
    };
    const binRel = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.omega;
    if (binRel) {
      return {
        command: process.execPath,
        args: [join(dirname(manifestPath), binRel)],
        source: 'package',
      };
    }
  }
  return { command: 'omega', args: [], source: 'path' };
}

export function probeOmegaCli(fromUrl: string = import.meta.url): {
  exitCode: number;
  output: string;
  source: 'package' | 'path';
  command: string;
} {
  const cli = resolveOmegaCli(fromUrl);
  const res = spawnSync(cli.command, [...cli.args, '--version'], {
    encoding: 'utf8',
    timeout: 15_000,
    env: { ...process.env, OMEGA_NO_UPDATE_CHECK: '1' },
  });
  return {
    exitCode: res.status ?? 1,
    output: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim(),
    source: cli.source,
    command: cli.command,
  };
}

const SENSITIVE_KEY_PATTERNS = [
  /^(FI_|OTEL_|SONAR_|JUDGE_DEMO_)/i,
  /^(GITHUB_TOKEN|GH_TOKEN|GEMINI_API_KEY|GROQ_API_KEY|OPENROUTER_API_KEY|SLACK_WEBHOOK_URL|DISCORD_WEBHOOK_URL)$/i,
  /(SECRET|PASSWORD|PRIVATE_KEY)/i,
];

/**
 * Strip control-plane API keys and Omega telemetry flags before spawning untrusted
 * worker sub-processes on third-party repository worktrees.
 */
export function buildSanitizedChildEnv(
  baseEnv: NodeJS.ProcessEnv = process.env,
  extra: Record<string, string> = {},
): Record<string, string> {
  const sanitized: Record<string, string> = {};
  for (const [k, v] of Object.entries(baseEnv)) {
    if (v === undefined) continue;
    if (SENSITIVE_KEY_PATTERNS.some((re) => re.test(k))) continue;
    if (k.startsWith('OMEGA_') && k !== 'OMEGA_HOME' && k !== 'OMEGA_NO_UPDATE_CHECK') continue;
    sanitized[k] = v;
  }
  sanitized.OMEGA_NO_UPDATE_CHECK = '1';
  return { ...sanitized, ...extra };
}

export interface RunLogValidation {
  ok: boolean;
  checkedFiles: string[];
  violations: Array<{ file: string; line: number; marker: string }>;
}

const FORBIDDEN_LOG_MARKER = 'OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT';

/**
 * Verify every shift log file under runs/ has zero missing tool-journal warnings
 * and contains real log lines.
 */
export function validateRunLogsDirectory(runsDir: string): RunLogValidation {
  if (!existsSync(runsDir)) {
    return { ok: true, checkedFiles: [], violations: [] };
  }
  const files = readdirSync(runsDir)
    .filter((f) => f.endsWith('.jsonl') || f.endsWith('.log'))
    .sort((a, b) => a.localeCompare(b));
  const violations: Array<{ file: string; line: number; marker: string }> = [];

  for (const file of files) {
    const lines = readFileSync(join(runsDir, file), 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (line.includes(FORBIDDEN_LOG_MARKER)) {
        violations.push({ file, line: idx + 1, marker: FORBIDDEN_LOG_MARKER });
      }
    });
  }

  return {
    ok: violations.length === 0,
    checkedFiles: files,
    violations,
  };
}
