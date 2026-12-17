import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { atomicWriteJsonSync } from '@nightproof/core';
import { ShiftCommander, type ShiftTargetRepo } from '@nightproof/agents';

function loadDotEnv(rootDir: string): void {
  const envPath = join(rootDir, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  loadDotEnv(rootDir);

  const runsDir = process.env.NIGHTPROOF_RUNS_DIR ? resolve(process.env.NIGHTPROOF_RUNS_DIR) : resolve(rootDir, 'runs');
  const shiftId = `shift-${new Date().toISOString().slice(0, 10)}`;
  const targets: ShiftTargetRepo[] = [
    { slug: 'devprashant19/express-typescript-starter', dir: resolve(rootDir, 'targets/express-typescript-starter') },
    { slug: 'devprashant19/fastify-typescript', dir: resolve(rootDir, 'targets/fastify-typescript') },
    { slug: 'devprashant19/leetcode-clone-youtube', dir: resolve(rootDir, 'targets/leetcode-clone-youtube') },
    { slug: 'devprashant19/lyricstify', dir: resolve(rootDir, 'targets/lyricstify') },
  ].filter((t) => existsSync(t.dir));

  const commander = await ShiftCommander.create({
    shiftId,
    dbPath: join(runsDir, 'nightproof.db'),
    snapshotDir: join(runsDir, 'snapshots'),
    sessionStorePath: join(runsDir, 'subagent-sessions.json'),
    mailboxPath: join(runsDir, 'mailbox.json'),
    memoryDbPath: join(runsDir, 'omega-memory.db'),
    dreamReceiptsPath: join(runsDir, 'dream-receipts.json'),
    vexDir: join(runsDir, 'vex'),
    forgeDir: join(runsDir, 'forged-tools'),
    jsonlPath: join(runsDir, `night-shift-${new Date().toISOString().slice(0, 10)}.jsonl`),
    textLogPath: join(runsDir, 'night-shift.log'),
    maxRunUsd: 5.0,
  });

  try {
    await commander.recoverCrashedWorker();
    const summary: Array<Record<string, unknown>> = [];

    for (const target of targets) {
      const res = await commander.scanAndMapTarget(target, {
        runDebate: false,
        maxJobsPerRepo: 20,
      });
      summary.push({ repo: target.slug, ...res });
    }

    atomicWriteJsonSync(join(runsDir, 'provenance.json'), {
      project: 'NightProof',
      shiftId,
      scannedAt: new Date().toISOString(),
      targets: summary,
    });

    console.log(JSON.stringify({ shiftId, targets: summary }, null, 2));
  } finally {
    commander.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
