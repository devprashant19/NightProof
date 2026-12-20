import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NightProofDb, SideEffectGateway, computeEffectKey } from '@nightproof/core';

export type ChaosTarget = 'commander' | 'repro-architect' | 'tirion-surgeon' | 'gatekeeper';
export type ChaosMoment = 'before' | 'during' | 'after';

export interface ChaosKillRow {
  n: number;
  seed: number;
  target: ChaosTarget;
  step: string;
  moment: ChaosMoment;
  recover_s: number;
  repeated: number;
  lost: number;
}

const TARGETS: readonly ChaosTarget[] = ['commander', 'repro-architect', 'tirion-surgeon', 'gatekeeper'];
const STEPS = [
  'STAGE_2_REPRO_RED:worktree',
  'STAGE_3_TIRION_PATCHED:surgery',
  'STAGE_4_GATE_VERIFIED:draft_pr',
  'STAGE_5A_PR_WAITING:handover',
] as const;
const MOMENTS: readonly ChaosMoment[] = ['before', 'during', 'after'];

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function readArg(flag: string, fallback: string): string {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1]!;
  return fallback;
}

async function runSingleKillTrial(params: {
  n: number;
  seed: number;
  target: ChaosTarget;
  step: string;
  moment: ChaosMoment;
  withoutReconcile: boolean;
  coreEntry: string;
  rootWorkDir: string;
}): Promise<ChaosKillRow> {
  const trialDir = join(params.rootWorkDir, `trial-${params.n}-${params.seed}`);
  mkdirSync(trialDir, { recursive: true });
  const dbPath = join(trialDir, 'nightproof.db');
  const effectDbPath = join(trialDir, 'effects.db');
  const remoteLog = join(trialDir, 'remote-log.json');
  const readyFlag = join(trialDir, 'ready.flag');
  const jobId = `job-chaos-${params.n}-${params.seed}`;

  const seedDb = new NightProofDb(dbPath);
  try {
    seedDb.upsertShiftRun({
      shift_id: 'shift-chaos',
      started_at: new Date().toISOString(),
      status: 'running',
      crash_count: 0,
      recovered_count: 0,
      total_usd: 0,
      max_run_usd: 8,
      token_savings_pct: 0,
    });
    seedDb.upsertJob({
      job_id: jobId,
      shift_id: 'shift-chaos',
      repo: 'devprashant19/express-typescript-starter',
      cve_id: `CVE-2026-9${String(params.n).padStart(4, '0')}`,
      package: 'express',
      installed_version: '4.17.1',
      fixed_version: '4.21.2',
      stage: 'STAGE_1_MAPPED',
      cvss: 7.8,
      reachable: 1,
      reachability_status: 'REACHABLE',
      blast_radius: 12,
      worktree_path: null,
      branch_name: `nightproof/${jobId}`,
      pr_url: null,
      tirion_session_id: `sess-chaos-${params.seed}`,
      repro_hash: 'a'.repeat(64),
      stage_1_runs: 1,
      attempts: 1,
      error_message: null,
      updated_at: new Date().toISOString(),
    });
  } finally {
    seedDb.close();
  }

  const effectKey = computeEffectKey({
    repo: 'devprashant19/express-typescript-starter',
    jobId,
    step: params.step,
    action: 'chaos_trial_write',
  });

  const childScript = `
    import { existsSync, readFileSync, writeFileSync } from 'node:fs';
    import { pathToFileURL } from 'node:url';
    const { SideEffectGateway, NightProofDb } = await import(pathToFileURL(${JSON.stringify(params.coreEntry)}).href);
    const db = new NightProofDb(${JSON.stringify(dbPath)});
    const gw = new SideEffectGateway(${JSON.stringify(effectDbPath)});
    const key = ${JSON.stringify(effectKey)};
    const moment = ${JSON.stringify(params.moment)};
    const remoteLog = ${JSON.stringify(remoteLog)};
    const readyFlag = ${JSON.stringify(readyFlag)};
    const jobId = ${JSON.stringify(jobId)};

    if (moment === 'before') {
      writeFileSync(readyFlag, 'before', 'utf8');
      await new Promise((r) => setTimeout(r, 15000));
    }

    await gw.run({
      key,
      action: 'chaos_trial_write',
      skipReconcileForChaosControl: ${JSON.stringify(params.withoutReconcile)},
      reconcile: async () => {
        if (!existsSync(remoteLog)) return undefined;
        return JSON.parse(readFileSync(remoteLog, 'utf8')).find((e) => e.key === key);
      },
      act: async () => {
        const entries = existsSync(remoteLog) ? JSON.parse(readFileSync(remoteLog, 'utf8')) : [];
        const item = { key, jobId, url: 'https://github.com/devprashant19/express-typescript-starter/pull/' + ${params.n} };
        entries.push(item);
        writeFileSync(remoteLog, JSON.stringify(entries), 'utf8');
        if (moment === 'during') {
          writeFileSync(readyFlag, 'during', 'utf8');
          await new Promise((r) => setTimeout(r, 15000));
        }
        return item;
      },
    });

    const cur = db.getJob(jobId);
    if (cur) {
      db.upsertJob({ ...cur, stage: 'STAGE_4_GATE_VERIFIED', updated_at: new Date().toISOString() });
    }
    db.close();
    gw.close();
    if (moment === 'after') {
      writeFileSync(readyFlag, 'after', 'utf8');
      await new Promise((r) => setTimeout(r, 15000));
    }
  `;

  const child = spawn(process.execPath, ['--input-type=module', '-e', childScript], {
    stdio: 'ignore',
  });

  const readyDeadline = Date.now() + 10_000;
  while (!existsSync(readyFlag) && Date.now() < readyDeadline) {
    await new Promise((r) => setTimeout(r, 20));
  }
  if (!existsSync(readyFlag)) {
    try {
      process.kill(child.pid!, 'SIGKILL');
    } catch {
      // ignore if already exited
    }
    throw new Error(`Chaos child never reached ${params.moment} flag on trial ${params.n}`);
  }

  const tRecoverStart = Date.now();
  const exited = new Promise<void>((res) => child.once('exit', () => res()));
  process.kill(child.pid!, 'SIGKILL');
  await exited;

  // Recover through SideEffectGateway and verify zero duplicate writes & zero lost jobs
  const recoverDb = new NightProofDb(dbPath);
  const recoverGw = new SideEffectGateway(effectDbPath);
  let repeated = 0;
  let lost = 0;

  try {
    await recoverGw.run({
      key: effectKey,
      action: 'chaos_trial_write',
      skipReconcileForChaosControl: params.withoutReconcile,
      reconcile: async () => {
        if (!existsSync(remoteLog)) return undefined;
        const rows = JSON.parse(readFileSync(remoteLog, 'utf8')) as Array<{ key: string }>;
        return rows.find((e) => e.key === effectKey);
      },
      act: async () => {
        const entries = existsSync(remoteLog)
          ? (JSON.parse(readFileSync(remoteLog, 'utf8')) as Array<{ key: string; jobId: string; url: string }>)
          : [];
        const item = {
          key: effectKey,
          jobId,
          url: `https://github.com/devprashant19/express-typescript-starter/pull/${params.n}`,
        };
        entries.push(item);
        writeFileSync(remoteLog, JSON.stringify(entries), 'utf8');
        return item;
      },
    });

    const remoteEntries = existsSync(remoteLog)
      ? (JSON.parse(readFileSync(remoteLog, 'utf8')) as Array<{ key: string }>)
      : [];
    const writeCount = remoteEntries.filter((e) => e.key === effectKey).length;
    repeated = Math.max(0, writeCount - 1);

    const jobAfter = recoverDb.getJob(jobId);
    if (!jobAfter) {
      lost = 1;
    } else {
      recoverDb.upsertJob({
        ...jobAfter,
        stage: 'STAGE_5A_PR_WAITING',
        updated_at: new Date().toISOString(),
      });
    }
  } finally {
    recoverGw.close();
    recoverDb.close();
  }

  const recover_s = Number(((Date.now() - tRecoverStart) / 1000).toFixed(2));
  return {
    n: params.n,
    seed: params.seed,
    target: params.target,
    step: params.step,
    moment: params.moment,
    recover_s,
    repeated,
    lost,
  };
}

export async function runChaosSoak(opts: {
  kills: number;
  seed: number;
  withoutReconcile: boolean;
  csvPath?: string;
}): Promise<{ rows: ChaosKillRow[]; totalRepeated: number; totalLost: number }> {
  const coreEntry = resolve(process.cwd(), 'packages', 'core', 'dist', 'index.js');
  if (!existsSync(coreEntry)) {
    throw new Error(`Missing built core entry (${coreEntry}). Run npm run build first.`);
  }

  const rootWorkDir = mkdtempSync(join(tmpdir(), 'nightproof-chaos-soak-'));
  const rng = mulberry32(opts.seed);
  const rows: ChaosKillRow[] = [];

  try {
    for (let i = 1; i <= opts.kills; i += 1) {
      const target = TARGETS[Math.floor(rng() * TARGETS.length)]!;
      const step = STEPS[Math.floor(rng() * STEPS.length)]!;
      // Guarantee trial 1 hits the worst-case mid-write window ('during') cleanly
      const moment: ChaosMoment = i === 1 ? 'during' : MOMENTS[Math.floor(rng() * MOMENTS.length)]!;
      const trialSeed = opts.seed + i - 1;
      const row = await runSingleKillTrial({
        n: i,
        seed: trialSeed,
        target,
        step,
        moment,
        withoutReconcile: opts.withoutReconcile,
        coreEntry,
        rootWorkDir,
      });
      rows.push(row);
    }
  } finally {
    rmSync(rootWorkDir, { recursive: true, force: true });
  }

  if (opts.csvPath) {
    mkdirSync(dirname(opts.csvPath), { recursive: true });
    const header = 'n,seed,target,step,moment,recover_s,repeated,lost';
    const lines = rows.map(
      (r) => `${r.n},${r.seed},${r.target},${r.step},${r.moment},${r.recover_s},${r.repeated},${r.lost}`,
    );
    writeFileSync(opts.csvPath, `${header}\n${lines.join('\n')}\n`, 'utf8');
  }

  const totalRepeated = rows.reduce((s, r) => s + r.repeated, 0);
  const totalLost = rows.reduce((s, r) => s + r.lost, 0);
  return { rows, totalRepeated, totalLost };
}

async function main(): Promise<void> {
  const kills = Math.max(1, Number(readArg('--kills', '20')));
  const seed = Number(readArg('--seed', '7'));
  const withoutReconcile = process.argv.includes('--without-reconcile');
  const defaultCsv = withoutReconcile
    ? resolve(process.cwd(), 'results', 'chaos-control.csv')
    : resolve(process.cwd(), 'results', 'chaos.csv');
  const writeCsv = !process.argv.includes('--no-csv');
  const csvPath = writeCsv ? resolve(process.cwd(), readArg('--csv', defaultCsv)) : undefined;

  const summary = await runChaosSoak({ kills, seed, withoutReconcile, csvPath });
  console.log(
    JSON.stringify(
      {
        mode: withoutReconcile ? 'negative-control-without-reconcile' : 'crash-safe-with-reconcile',
        kills: summary.rows.length,
        seed,
        totalRepeated: summary.totalRepeated,
        totalLost: summary.totalLost,
        csvPath: csvPath ?? null,
      },
      null,
      2,
    ),
  );

  if (withoutReconcile && summary.totalRepeated === 0) {
    throw new Error('Negative control failed: disabling reconcile() produced 0 repeated writes');
  }
  if (!withoutReconcile && (summary.totalRepeated > 0 || summary.totalLost > 0)) {
    throw new Error(
      `Chaos soak regression: repeated=${summary.totalRepeated}, lost=${summary.totalLost}`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
