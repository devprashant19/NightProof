import { describe, expect, it, vi } from 'vitest';
import { parseJudgeKillArgs, runJudgeKill, runJudgeKillCli } from './judge-kill.js';

describe('judge-kill CLI (--seed & --live --repo)', () => {
  it('parses CLI flags accurately', () => {
    const opts = parseJudgeKillArgs(['node', 'judge-kill.ts', '--live', '--repo', 'devprashant19/lyricstify', '--seed', '19', '--cap', '3.5', '--yes']);
    expect(opts).toEqual({
      seed: 19,
      live: true,
      repo: 'devprashant19/lyricstify',
      yes: true,
      capUsd: 3.5,
    });

    const eqAndPositional = parseJudgeKillArgs([
      'node',
      'judge-kill.ts',
      '--seed=42',
      '--cap=1.5',
      '--repo=org/pkg',
    ]);
    expect(eqAndPositional).toEqual({
      seed: 42,
      live: false,
      repo: 'org/pkg',
      yes: false,
      capUsd: 1.5,
    });

    const positionalSeed = parseJudgeKillArgs(['node', 'judge-kill.ts', '27']);
    expect(positionalSeed.seed).toBe(27);
  });

  it('executes deterministic offline --seed 12 SIGKILL verification with 0 repeated writes', async () => {
    const summary = await runJudgeKill(parseJudgeKillArgs(['node', 'judge-kill.ts', '--seed', '12']));
    expect(summary.mode).toBe('offline-standin');
    expect(summary.repeatedSideEffects).toBe(0);
    expect(summary.lostModules).toBe(0);
    expect(summary.reportText).toContain('seed 12');
    expect(summary.reportText).toContain('repeated side effects          0');

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await runJudgeKillCli(['node', 'judge-kill.ts', '--seed', '12']);
    expect(logSpy).toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('validates --live repo syntax, non-TTY safe abort, network errors, and --yes verification', async () => {
    await expect(
      runJudgeKill({ seed: 7, live: true, repo: null, yes: true, capUsd: 2 }),
    ).rejects.toThrow('Live mode requires --repo <owner/name>');

    const origIsTTY = process.stdin.isTTY;
    Object.defineProperty(process.stdin, 'isTTY', { value: false, configurable: true });
    try {
      const nonTtyAborted = await runJudgeKill({
        seed: 7,
        live: true,
        repo: 'devprashant19/lyricstify',
        yes: false,
        capUsd: 2,
      });
      expect(nonTtyAborted.mode).toBe('live-aborted');
    } finally {
      Object.defineProperty(process.stdin, 'isTTY', { value: origIsTTY, configurable: true });
    }

    const aborted = await runJudgeKill(
      { seed: 7, live: true, repo: 'devprashant19/lyricstify', yes: false, capUsd: 2 },
      { confirmFn: async () => false },
    );
    expect(aborted.mode).toBe('live-aborted');

    await expect(
      runJudgeKill(
        { seed: 7, live: true, repo: 'devprashant19/lyricstify', yes: true, capUsd: 2 },
        {
          fetchImpl: async () => {
            throw new Error('ECONNREFUSED');
          },
        },
      ),
    ).rejects.toThrow('Remote repository check failed for devprashant19/lyricstify: ECONNREFUSED');

    await expect(
      runJudgeKill(
        { seed: 7, live: true, repo: 'devprashant19/lyricstify', yes: true, capUsd: 2 },
        { fetchImpl: async () => new Response('Not Found', { status: 404 }) },
      ),
    ).rejects.toThrow('HTTP 404');

    const verified = await runJudgeKill(
      { seed: 7, live: true, repo: 'devprashant19/lyricstify', yes: true, capUsd: 2.5 },
      {
        fetchImpl: async () =>
          new Response(JSON.stringify({ full_name: 'devprashant19/lyricstify' }), { status: 200 }),
      },
    );
    expect(verified.mode).toBe('live-verified');
    expect(verified.repeatedSideEffects).toBe(0);
    expect(verified.reportText).toContain('replay source                  ledger');
  });
});
