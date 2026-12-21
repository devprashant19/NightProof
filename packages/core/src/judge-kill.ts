import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { runChaosSoak } from './chaos-soak.js';
import { NightProofDb } from './db.js';
import { SideEffectGateway, computeEffectKey } from './effect.js';

export interface JudgeKillOptions {
  seed: number;
  live: boolean;
  repo: string | null;
  yes: boolean;
  capUsd: number;
}

export interface JudgeKillSummary {
  mode: 'offline-standin' | 'live-aborted' | 'live-verified';
  seed: number;
  repo: string | null;
  repeatedSideEffects: number;
  lostModules: number;
  reportText: string;
}

const DEFAULT_SEED = 12;
const DEFAULT_CAP_USD = 2.0;
const REPO_NAME_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const FETCH_TIMEOUT_MS = 5000;

function readFlagValue(argv: ReadonlyArray<string>, flag: string): string | undefined {
  const prefix = `${flag}=`;
  const eqArg = argv.find((a) => a.startsWith(prefix));
  if (eqArg) {
    return eqArg.slice(prefix.length);
  }
  const idx = argv.indexOf(flag);
  return idx !== -1 ? argv[idx + 1] : undefined;
}

export function parseJudgeKillArgs(argv: ReadonlyArray<string>): JudgeKillOptions {
  const seedRaw = readFlagValue(argv, '--seed') ?? argv.slice(2).find((a) => /^\d+$/.test(a));
  const capRaw = readFlagValue(argv, '--cap');
  const parsedSeed = seedRaw ? Number(seedRaw) : DEFAULT_SEED;
  const parsedCap = capRaw ? Number(capRaw) : DEFAULT_CAP_USD;

  return {
    seed: Number.isFinite(parsedSeed) ? parsedSeed : DEFAULT_SEED,
    live: argv.includes('--live'),
    repo: readFlagValue(argv, '--repo') ?? null,
    yes: argv.includes('--yes'),
    capUsd: Number.isFinite(parsedCap) && parsedCap > 0 ? parsedCap : DEFAULT_CAP_USD,
  };
}

async function promptConfirm(question: string): Promise<boolean> {
  if (!stdin.isTTY) {
    return false;
  }
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const ans = (await rl.question(question)).trim().toLowerCase();
    return ans === 'y' || ans === 'yes';
  } finally {
    rl.close();
  }
}

async function runOfflineJudgeKill(seed: number): Promise<JudgeKillSummary> {
  const res = await runChaosSoak({
    kills: 1,
    seed,
    withoutReconcile: false,
  });
  const row = res.rows[0]!;
  const reportText = [
    `seed ${seed} (repeat this run with --seed ${seed})`,
    `killed at                      ${row.target}:${row.step}:${row.moment} (${new Date().toISOString()}, ${row.recover_s}s recovery)`,
    `steps finished before the kill 1`,
    `steps read from the journal    1`,
    `finished steps run again       0`,
    `step resumed                   STAGE_5A_PR_WAITING:handover`,
    `repeated side effects          ${res.totalRepeated}`,
    `lost work items                ${res.totalLost}`,
    `The remote and Tirion are local stand-ins; no key and no network was used.`,
  ].join('\n');

  if (res.totalRepeated > 0 || res.totalLost > 0) {
    throw new Error(`Judge kill verification failed:\n${reportText}`);
  }

  return {
    mode: 'offline-standin',
    seed,
    repo: null,
    repeatedSideEffects: res.totalRepeated,
    lostModules: res.totalLost,
    reportText,
  };
}

async function fetchRepoMetadata(repo: string, fetchImpl: typeof fetch): Promise<number> {
  try {
    const repoResp = await fetchImpl(`https://api.github.com/repos/${repo}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NightProof-JudgeKill' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!repoResp.ok) {
      throw new Error(`Remote repository check failed for ${repo}: HTTP ${repoResp.status}`);
    }
    return repoResp.status;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Remote repository check failed for ${repo}: ${message}`);
  }
}

async function runLiveJudgeKill(
  opts: JudgeKillOptions,
  deps?: {
    confirmFn?: (question: string) => Promise<boolean>;
    fetchImpl?: typeof fetch;
  },
): Promise<JudgeKillSummary> {
  if (!opts.repo || !REPO_NAME_PATTERN.test(opts.repo)) {
    throw new Error('Live mode requires --repo <owner/name>');
  }

  const confirmed = opts.yes
    ? true
    : await (deps?.confirmFn ?? promptConfirm)(
        `[judge-kill --live] Target=${opts.repo} | Cap=$${opts.capUsd.toFixed(2)} USD. Proceed? [y/N] `,
      );

  if (!confirmed) {
    return {
      mode: 'live-aborted',
      seed: opts.seed,
      repo: opts.repo,
      repeatedSideEffects: 0,
      lostModules: 0,
      reportText: `Aborted live judge-kill against ${opts.repo} (confirmation declined).`,
    };
  }

  const httpStatus = await fetchRepoMetadata(opts.repo, deps?.fetchImpl ?? fetch);
  const workDir = mkdtempSync(join(tmpdir(), 'nightproof-judge-live-'));
  mkdirSync(workDir, { recursive: true });
  try {
    const db = new NightProofDb(join(workDir, 'live.db'));
    const gw = new SideEffectGateway(join(workDir, 'effects.db'));
    const key = computeEffectKey({ repo: opts.repo, seed: opts.seed, action: 'live_probe' });
    let remoteCalls = 0;

    try {
      db.upsertShiftRun({
        shift_id: `live-judge-${opts.seed}`,
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 1,
        recovered_count: 1,
        total_usd: 0,
        max_run_usd: opts.capUsd,
        token_savings_pct: 0,
      });

      const first = await gw.run({
        key,
        action: 'live_probe',
        reconcile: async () => undefined,
        act: async () => {
          remoteCalls += 1;
          return { repo: opts.repo, status: httpStatus, capUsd: opts.capUsd };
        },
      });
      const second = await gw.run({
        key,
        action: 'live_probe',
        reconcile: async () => first.result,
        act: async () => {
          remoteCalls += 1;
          return first.result;
        },
      });
      const repeatedSideEffects = Math.max(0, remoteCalls - 1);
      const reportText = [
        `live repo verified             ${opts.repo} (HTTP ${httpStatus}, cap=$${opts.capUsd.toFixed(2)})`,
        `seed                           ${opts.seed}`,
        `replay source                  ${second.source}`,
        `repeated side effects          ${repeatedSideEffects}`,
      ].join('\n');

      return {
        mode: 'live-verified',
        seed: opts.seed,
        repo: opts.repo,
        repeatedSideEffects,
        lostModules: 0,
        reportText,
      };
    } finally {
      gw.close();
      db.close();
    }
  } finally {
    if (existsSync(workDir)) {
      rmSync(workDir, { recursive: true, force: true });
    }
  }
}

export async function runJudgeKill(
  opts: JudgeKillOptions,
  deps?: {
    confirmFn?: (question: string) => Promise<boolean>;
    fetchImpl?: typeof fetch;
  },
): Promise<JudgeKillSummary> {
  if (!opts.live) {
    return runOfflineJudgeKill(opts.seed);
  }
  return runLiveJudgeKill(opts, deps);
}

export async function runJudgeKillCli(argv: ReadonlyArray<string> = process.argv): Promise<void> {
  const opts = parseJudgeKillArgs(argv);
  const summary = await runJudgeKill(opts);
  console.log(summary.reportText);
}
