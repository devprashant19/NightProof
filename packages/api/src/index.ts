import { resolve } from 'node:path';
import { createNightProofApiServer } from './server.js';

export * from './server.js';
export * from './benchmark.js';
export * from './ablation.js';
export * from './telemetry.js';

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isDirectRun) {
  const rootDir = resolve(process.env.NIGHTPROOF_ROOT ?? process.cwd());
  const runsDir = resolve(process.env.NIGHTPROOF_RUNS_DIR ?? resolve(rootDir, 'runs'));
  const port = Number(process.env.PORT ?? 4000);
  const judgeToken = process.env.JUDGE_DEMO_TOKEN ?? 'nightproof-local-judge-token';

  const app = await createNightProofApiServer({ rootDir, runsDir, judgeToken });
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`NightProof API listening on http://localhost:${port}`);
}
