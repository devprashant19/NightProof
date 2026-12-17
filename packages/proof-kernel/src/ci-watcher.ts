import { spawnSync } from 'node:child_process';
import { resolveTirionBinary } from '@nightproof/agents';

export interface TirionJsonDiagnostic {
  command: string;
  available: boolean;
  exitCode: number;
  parsed: unknown;
  rawOutput: string;
}

export interface PrWatchPollResult {
  prRef: string;
  repo: string;
  statusOk: boolean;
  ciFailed: boolean;
  resumeTriggered: boolean;
  failuresExcerpt: string | null;
  watchJson: unknown;
}

function runTirionCmd(args: string[], cwd?: string): { exitCode: number; out: string } {
  const bin = resolveTirionBinary();
  if (!bin) {
    return { exitCode: 127, out: 'tirion binary not found' };
  }
  const res = spawnSync(bin, args, {
    cwd: cwd ?? process.cwd(),
    encoding: 'utf8',
    timeout: 25_000,
  });
  return {
    exitCode: res.status ?? 1,
    out: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim(),
  };
}

/**
 * F41: Capture machine-readable JSON diagnostics from `tirion doctor --json` and `tirion vortex status --json`.
 */
export function collectTirionMachineDiagnostics(rootDir: string): {
  doctor: TirionJsonDiagnostic;
  vortex: TirionJsonDiagnostic;
  ciStatus: TirionJsonDiagnostic;
} {
  const parseSafe = (cmd: string, args: string[]): TirionJsonDiagnostic => {
    const res = runTirionCmd(args, rootDir);
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(res.out);
    } catch {
      parsed = null;
    }
    return {
      command: `tirion ${cmd}`,
      available: res.exitCode !== 127,
      exitCode: res.exitCode,
      parsed,
      rawOutput: res.out.slice(0, 2000),
    };
  };

  return {
    doctor: parseSafe('doctor --json', ['doctor', '--json', '--no-update-check']),
    vortex: parseSafe('vortex status --json', ['vortex', 'status', '--json']),
    ciStatus: parseSafe('ci status --json', ['ci', 'status', '--json']),
  };
}

/**
 * F39: Native Pull-Request CI Watcher & Resume Feedback Loop using
 * `tirion pr watch --once --json` and `tirion ci failures` (resuming headless session if CI fails).
 */
export function inspectDraftPrCiWithTirion(params: {
  prRef: string;
  repo: string;
  worktreeDir: string;
  tirionSessionId?: string | null;
  autoResumeOnFailure?: boolean;
}): PrWatchPollResult {
  const watchRes = runTirionCmd(
    ['pr', 'watch', '--pr', params.prRef, '--repo', params.repo, '--once', '--json'],
    params.worktreeDir,
  );

  let watchJson: unknown = null;
  try {
    watchJson = JSON.parse(watchRes.out);
  } catch {
    watchJson = { raw: watchRes.out.slice(0, 1200) };
  }

  const rawLower = watchRes.out.toLowerCase();
  const ciFailed =
    watchRes.exitCode !== 0 &&
    (rawLower.includes('fail') || rawLower.includes('retry_failed_checks'));

  let failuresExcerpt: string | null = null;
  let resumeTriggered = false;

  if (ciFailed) {
    const failRes = runTirionCmd(['ci', 'failures'], params.worktreeDir);
    failuresExcerpt = failRes.out.slice(0, 1500) || watchRes.out.slice(0, 800);
    if (params.autoResumeOnFailure && params.tirionSessionId) {
      const resumePrompt = `Remote CI failed for PR ${params.prRef}. Fix the failing checks from:\n${failuresExcerpt}`;
      runTirionCmd(
        ['--resume', params.tirionSessionId, '--prompt', resumePrompt, '--format', 'result-json'],
        params.worktreeDir,
      );
      resumeTriggered = true;
    }
  }

  return {
    prRef: params.prRef,
    repo: params.repo,
    statusOk: watchRes.exitCode === 0,
    ciFailed,
    resumeTriggered,
    failuresExcerpt,
    watchJson,
  };
}
