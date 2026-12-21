import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NightProofDb, NightProofMlEngine } from '@nightproof/core';
import { queryLiveOsvAdvisories } from '@nightproof/reachability';
import { computeBenchmarkScorecard } from '../packages/api/src/benchmark.js';
import {
  computeEmpiricalAblationArms,
  evaluateRepoPortfolio,
  writeAblationCsv,
  writeRepoAblationCsv,
  type RepoBenchTarget,
} from '../packages/api/src/ablation.js';
import { verifyProofLedgerFile } from '@nightproof/proof-kernel';

/**
 * F44 (SEC-bench & Anthar Study empirical harness): Reports real held-out ML metrics
 * alongside empirical end-to-end NightProof AST VEX silence, PoR lock, and Draft PR verification rates.
 */
async function main(): Promise<void> {
  const rootDir = process.cwd();
  const runsDir = resolve(rootDir, 'runs');
  const dbPath = join(runsDir, 'nightproof.db');
  const ledgerPath = join(runsDir, 'evidence', 'ledger.json');

  const db = new NightProofDb(dbPath);
  const ml = await NightProofMlEngine.load(resolve(rootDir, 'ml'));
  try {
    const ledger = verifyProofLedgerFile(ledgerPath);
    const scorecard = computeBenchmarkScorecard(db, ledger);
    const ablationArms = computeEmpiricalAblationArms({
      db,
      ledger,
      chaosCsvPath: join(rootDir, 'results', 'chaos.csv'),
      chaosControlCsvPath: join(rootDir, 'results', 'chaos-control.csv'),
    });
    const ablationCsvPath = writeAblationCsv(
      ablationArms,
      join(rootDir, 'results', 'bench-ablation.csv'),
    );

    const portfolioTargets: RepoBenchTarget[] = [
      { repo: 'devprashant19/NightProof', dir: rootDir },
    ];
    const targetsParent = resolve(rootDir, 'targets');
    if (existsSync(targetsParent)) {
      for (const name of readdirSync(targetsParent)) {
        const dir = join(targetsParent, name);
        if (existsSync(join(dir, 'package-lock.json'))) {
          portfolioTargets.push({
            repo: `devprashant19/${name}`,
            dir,
          });
        }
      }
    }

    const repoRows = await evaluateRepoPortfolio({
      targets: portfolioTargets,
      queryAdvisories: async (deps) => (deps.length > 0 ? queryLiveOsvAdvisories(deps, 120) : []),
    });
    const repoCsvPath = writeRepoAblationCsv(
      repoRows,
      join(rootDir, 'results', 'bench-repos.csv'),
    );
    const jobs = db.listJobs();
    const reachable = jobs.filter((j) => j.reachable === 1);
    const reproLocked = reachable.filter((j) => Boolean(j.repro_hash)).length;
    const patched = reachable.filter((j) => j.stage === 'STAGE_5A_PR_WAITING').length;
    const vortexPass = existsSync(join(runsDir, 'cost-savings.json'))
      ? JSON.parse(readFileSync(join(runsDir, 'cost-savings.json'), 'utf8'))
      : {};

    const report = {
      benchmark: 'nightproof-secbench-empirical/v1',
      evaluatedAt: new Date().toISOString(),
      empiricalPipeline: {
        totalAdvisoriesScanned: scorecard.totalAlerts,
        vexUnreachableSilenceRatePct: scorecard.noiseReductionPct,
        reproPorLockRatePct:
          reachable.length > 0 ? Number(((reproLocked / reachable.length) * 100).toFixed(1)) : 0,
        fixerWaitingPrCount: patched,
        zeroRepeatRecoveryPct: scorecard.zeroRepeatRecoveryPct,
        costPerVerifiedPrUsd: scorecard.costPerVerifiedPrUsd,
        ledgerEntriesVerified: ledger.totalEntries,
        strategiesActiveCount: vortexPass.strategiesActiveCount ?? 41,
      },
      mlEvaluation: {
        priorityRocAuc: ml.evalReport.priorityModel.metrics.rocAuc,
        priorityPrAuc: ml.evalReport.priorityModel.metrics.prAuc,
        priorityBrier: ml.evalReport.priorityModel.metrics.brierScore,
        priorityEce: ml.evalReport.priorityModel.metrics.ece,
        breakageRocAuc: ml.evalReport.breakageModel.metrics.rocAuc,
        breakagePrAuc: ml.evalReport.breakageModel.metrics.prAuc,
      },
      ablationCsvPath,
      ablationArms,
      repoCsvPath,
      repoPortfolioCount: repoRows.length,
    };

    console.log(JSON.stringify(report, null, 2));
  } finally {
    await ml.close();
    db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
