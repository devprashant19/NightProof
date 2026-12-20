import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ShiftCommander,
  simulateMultiNodeTenantCluster,
  type ShiftTargetRepo,
} from '@nightproof/agents';
import { atomicWriteJsonSync, exportTracesToFutureAgi, type ShiftLogEntry } from '@nightproof/core';
import { buildNightWatchHandover, writeNightWatchComicSvg } from '@nightproof/handover';
import { verifyProofLedgerFile } from '@nightproof/proof-kernel';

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

function readNumFlag(name: string, fallback: number): number {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && process.argv[idx + 1]) {
    const parsed = Number(process.argv[idx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallback;
}

/**
 * Continuous unattended shift scheduler (Omega Recipe 41 pattern) that runs
 * heartbeat checkpoints, periodic OSV/AST rescans, and Dreaming consolidation
 * across multi-hour overnight windows.
 */
export async function runContinuousShift(options: {
  rootDir?: string;
  runsDir?: string;
  maxCycles?: number;
  intervalMinutes?: number;
  shiftId?: string;
  targets?: ShiftTargetRepo[];
} = {}): Promise<void> {
  const rootDir = options.rootDir ?? process.cwd();
  loadDotEnv(rootDir);

  const hours = readNumFlag('--hours', 6.5);
  const intervalMinutes = options.intervalMinutes ?? readNumFlag('--interval-min', 30);
  const maxCycles =
    options.maxCycles ??
    readNumFlag('--max-cycles', Math.max(1, Math.ceil((hours * 60) / intervalMinutes)));
  const runsDir = options.runsDir ?? (process.env.NIGHTPROOF_RUNS_DIR ? resolve(process.env.NIGHTPROOF_RUNS_DIR) : resolve(rootDir, 'runs'));
  const shiftId =
    options.shiftId ??
    process.env.NIGHTPROOF_SHIFT_ID ??
    `shift-${new Date().toISOString().slice(0, 10)}`;

  const targets: ShiftTargetRepo[] =
    options.targets ??
    [
      { slug: 'devprashant19/express-typescript-starter', dir: resolve(rootDir, 'targets/express-typescript-starter') },
      { slug: 'devprashant19/fastify-typescript', dir: resolve(rootDir, 'targets/fastify-typescript') },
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
    maxRunUsd: 8.0,
  });

  try {
    for (let cycle = 1; cycle <= maxCycles; cycle += 1) {
      const recovery = await commander.recoverCrashedWorker();
      commander.logger.log({
        shiftId,
        level: 'INFO',
        actor: 'ShiftScheduler',
        message: `Heartbeat cycle ${cycle}/${maxCycles} starting (swept=${recovery.sweptStaleSessions}, reclaimed=${recovery.reclaimedLeases})`,
      });

      for (const target of targets) {
        await commander.scanAndMapTarget(target, { runDebate: false, maxJobsPerRepo: 20 });
      }

      const handover = buildNightWatchHandover(commander.db);
      writeNightWatchComicSvg(handover, join(runsDir, 'handover-comic.svg'));

      const clusterReport = await simulateMultiNodeTenantCluster(
        targets.map((t) => t.slug),
        ['node-1', 'node-2', 'node-3'],
        join(runsDir, 'tenant-leases.db'),
      );
      const { dbPath: _omitDbPath, ...persistedCluster } = clusterReport;
      atomicWriteJsonSync(join(runsDir, 'tenant-cluster.json'), {
        ...persistedCluster,
        recordedAt: new Date().toISOString(),
      });

      const ledgerCheck = verifyProofLedgerFile(join(runsDir, 'evidence', 'ledger.json'));
      const memoryStats = await commander.memory.getBiTemporalStats();
      const draftPrCount = commander.db.listApprovalGates().filter((g) => Boolean(g.pr_url)).length;
      const jsonlPath = join(runsDir, `night-shift-${new Date().toISOString().slice(0, 10)}.jsonl`);
      const recentEntries: Partial<ShiftLogEntry>[] = existsSync(jsonlPath)
        ? readFileSync(jsonlPath, 'utf8')
            .split(/\r?\n/)
            .filter(Boolean)
            .slice(-60)
            .map((line) => JSON.parse(line) as ShiftLogEntry)
        : [];
      const fiExport = await exportTracesToFutureAgi(recentEntries, {
        traceId: `nightproof-${shiftId}-c${cycle}`,
      });
      atomicWriteJsonSync(join(runsDir, 'future-agi-trace.json'), {
        ...fiExport,
        shiftId,
        cycle,
        checkedAt: new Date().toISOString(),
      });
      commander.logger.log({
        shiftId,
        level: 'INFO',
        actor: 'ShiftAudit',
        message: `[ShiftAudit] cycle=${cycle}/${maxCycles} targets=${targets.length} draftPrs=${draftPrCount} ledgerValid=${ledgerCheck.valid} receipts=${ledgerCheck.totalEntries} memoryActive=${memoryStats.activeRecords} leases=${persistedCluster.uniqueOwnersAssigned} fiExport=${fiExport.statusCode ?? 'offline'}`,
      });

      if (cycle < maxCycles) {
        await new Promise((r) => setTimeout(r, intervalMinutes * 60_000));
      }
    }

    await commander.memory.runDreamConsolidation();
  } finally {
    commander.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runContinuousShift().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
