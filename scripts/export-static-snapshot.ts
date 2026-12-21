import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  NightProofDb,
  NightProofMemory,
  atomicWriteJsonSync,
  getCapabilityMatrix,
} from '@nightproof/core';
import {
  buildSarifReport,
  computeProofLedgerMerkleRoot,
  verifyProofLedgerFile,
} from '@nightproof/proof-kernel';
import { buildVexComplianceBundle } from '@nightproof/reachability';
import {
  buildBriefingScript,
  buildNightWatchHandover,
  renderNightWatchComicSvg,
} from '@nightproof/handover';
import { computeBenchmarkScorecard } from '../packages/api/src/benchmark.js';
import { computeEmpiricalAblationArms, readRepoAblationCsv } from '../packages/api/src/ablation.js';
import { computeMetricsSummary } from '../packages/api/src/metrics.js';
import {
  buildJudgeVerifyPayload,
  computeMlTelemetry,
  computeOtelAndScaleTelemetry,
} from '../packages/api/src/telemetry.js';

function readJsonSafe<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

/**
 * Export sanitized live SQLite/JSONL telemetry into packages/web/public/snapshot/
 * so the Mission Control frontend also works seamlessly as a static Vercel deployment.
 */
export async function exportStaticSnapshot(
  rootDir = process.cwd(),
  runsDir = resolve(rootDir, 'runs'),
  outDir = resolve(rootDir, 'packages', 'web', 'public', 'snapshot'),
): Promise<void> {
  mkdirSync(outDir, { recursive: true });

  const db = new NightProofDb(join(runsDir, 'nightproof.db'));
  const mem = await NightProofMemory.open(
    join(runsDir, 'omega-memory.db'),
    join(runsDir, 'dream-receipts.json'),
  );

  try {
    const ledgerPath = join(runsDir, 'evidence', 'ledger.json');
    const ledgerSummary = verifyProofLedgerFile(ledgerPath);
    const ledgerData = readJsonSafe(ledgerPath, { protocol: 'nightproof-proof-ledger/v1', entries: [] });
    const handover = buildNightWatchHandover(db);
    const metrics = computeMetricsSummary(db);

    atomicWriteJsonSync(join(outDir, 'state.json'), {
      handover,
      ledgerSummary,
      events: db.listAuditEvents(60),
      costEntries: db.db.prepare('SELECT * FROM cost_ledger ORDER BY created_at DESC LIMIT 50').all(),
      capabilities: getCapabilityMatrix(),
    });

    atomicWriteJsonSync(join(outDir, 'metrics.json'), metrics);
    atomicWriteJsonSync(join(outDir, 'benchmark.json'), computeBenchmarkScorecard(db, ledgerSummary));
    atomicWriteJsonSync(join(outDir, 'sarif.json'), buildSarifReport(db));
    atomicWriteJsonSync(join(outDir, 'vex-bundle.json'), buildVexComplianceBundle(join(runsDir, 'vex')));
    atomicWriteJsonSync(join(outDir, 'ledger-verify.json'), {
      verification: ledgerSummary,
      merkle: computeProofLedgerMerkleRoot(ledgerPath),
    });
    atomicWriteJsonSync(join(outDir, 'handover.json'), {
      ...handover,
      briefingScript: buildBriefingScript(handover),
      comicUrl: '/snapshot/handover-comic.svg',
      audioUrl: '/snapshot/handover-briefing.wav',
    });

    const vexDir = join(runsDir, 'vex');
    const vexDocs = existsSync(vexDir)
      ? readdirSync(vexDir)
          .filter((f) => f.endsWith('.cdx.json'))
          .map((f) => ({ file: f, data: readJsonSafe(join(vexDir, f), null) }))
      : [];

    atomicWriteJsonSync(join(outDir, 'reachability.json'), {
      jobs: db.listJobs(),
      debates: db.db.prepare('SELECT * FROM debate_records ORDER BY created_at DESC').all(),
      vexDocs,
    });

    atomicWriteJsonSync(join(outDir, 'surgery.json'), {
      jobs: db.listJobs().filter((j) => j.reachable === 1),
      vortexAudits: db.listVortexAudits(),
      forgedTools: db.db.prepare('SELECT * FROM tool_forge_records ORDER BY created_at DESC').all(),
      replayDiffs: db.db.prepare('SELECT * FROM replay_diffs ORDER BY created_at DESC').all(),
    });

    atomicWriteJsonSync(join(outDir, 'ledger.json'), {
      verification: ledgerSummary,
      ledger: ledgerData,
    });

    atomicWriteJsonSync(join(outDir, 'memory.json'), {
      backendKind: mem.backendKind,
      records: await mem.listAll(),
      dreams: await mem.listDreamReceipts(10),
      blockedAttempts: mem.blockedLog,
    });

    const skillsDir = join(rootDir, '.tirion', 'skills');
    const skills = existsSync(skillsDir)
      ? readdirSync(skillsDir).map((name) => ({
          name,
          content: existsSync(join(skillsDir, name, 'SKILL.md'))
            ? readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8')
            : '',
        }))
      : [];

    atomicWriteJsonSync(join(outDir, 'governance.json'), {
      hooks: readJsonSafe(join(rootDir, '.tirion', 'hooks.json'), {}),
      skills,
      costSavings: readJsonSafe(join(runsDir, 'cost-savings.json'), {}),
      capabilities: getCapabilityMatrix(),
    });

    atomicWriteJsonSync(join(outDir, 'approvals.json'), {
      gates: db.listApprovalGates(),
    });

    atomicWriteJsonSync(join(outDir, 'ml.json'), await computeMlTelemetry(rootDir, db));
    atomicWriteJsonSync(join(outDir, 'ablation.json'), {
      generatedAt: new Date().toISOString(),
      arms: computeEmpiricalAblationArms({
        db,
        ledger: ledgerSummary,
        chaosCsvPath: join(rootDir, 'results', 'chaos.csv'),
        chaosControlCsvPath: join(rootDir, 'results', 'chaos-control.csv'),
      }),
      repos: readRepoAblationCsv(join(rootDir, 'results', 'bench-repos.csv')),
    });
    atomicWriteJsonSync(
      join(outDir, 'telemetry-spans.json'),
      await computeOtelAndScaleTelemetry(rootDir, runsDir, db),
    );
    atomicWriteJsonSync(
      join(outDir, 'judge-verify.json'),
      await buildJudgeVerifyPayload(rootDir, runsDir, db),
    );

    const svg = renderNightWatchComicSvg(handover);
    writeFileSync(join(outDir, 'handover-comic.svg'), svg, 'utf8');

    const wavSrc = join(runsDir, 'handover-briefing.wav');
    if (existsSync(wavSrc)) {
      copyFileSync(wavSrc, join(outDir, 'handover-briefing.wav'));
    }

    console.log(`Exported static Mission Control snapshot to ${outDir}`);
  } finally {
    mem.close();
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  exportStaticSnapshot().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
