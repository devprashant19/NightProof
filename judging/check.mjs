import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { collectNightStats } from '../packages/core/dist/index.js';
import { tracePackageReachability } from '../packages/reachability/dist/index.js';
import { verifyProofLedgerFile } from '../packages/proof-kernel/dist/index.js';
import { benchmark, segments } from './evaluation.mjs';

const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n');
const digest = path => createHash('sha256').update(read(path)).digest('hex');
function build() {
  const stats = collectNightStats('runs');
  const ledger = 'runs/evidence/ledger.json';
  const receipts = verifyProofLedgerFile(ledger);
  if (!stats.sumsVerification.valid || !receipts.valid || !receipts.totalEntries)
    throw new Error('Invalid run hashes or empty/broken receipt chain');
  const sealed = new Set(read('runs/SHA256SUMS').trim().split('\n').map(line=>line.split(/\s+/)[1]));
  const logs = stats.logs.map(log => {
    const source = 'runs/'+log.file;
    const events = read(source).trim().split('\n').map(line=>JSON.parse(line));
    if (log.disorderedTimestamps || !sealed.has(log.file) || !events.length || events.some(e=>!Number.isFinite(Date.parse(e.ts))))
      throw new Error('Missing seal or invalid events: '+source);
    return {source, ...log, auditSequences:segments(events)};
  });
  if (!sealed.has('evidence/ledger.json') || !logs.length) throw new Error('Missing sealed inputs');
  const entries = JSON.parse(read(ledger)).entries;
  return {
    schemaVersion:1, scope:'Historical checkout only. No live sponsor or deployment checks.',
    history:{classification:'RECORDED', manifest:'runs/SHA256SUMS', manifestSha256:digest('runs/SHA256SUMS'),
      totalEvents:stats.totalEvents, logs, ledger, receipts:receipts.totalEntries,
      distinctJobs:new Set(entries.map(e=>e.jobId)).size},
    evaluation:{classification:'SIMULATED',source:'judging/evaluation.mjs',sha256:digest('judging/evaluation.mjs'),
      ...benchmark(tracePackageReachability)},
    recovery:{classification:'REPRODUCIBLE',environment:'controlled fixture',command:'npm run test:pull-the-plug'},
    external:{classification:'UNVERIFIED',checks:['current sponsor readiness','production recovery','submission video','feedback form']}
  };
}

try {
  const data = build();
  const path = 'judging/evidence.json';
  if (process.argv.includes('--generate')) writeFileSync(path,JSON.stringify(data,null,2)+'\n');
  if (!isDeepStrictEqual(JSON.parse(read(path)),data)) throw new Error('Stale index. Inspect inputs before regenerating.');
  console.log(JSON.stringify({artifactConsistency:'PASS',classifierReviewRequired:data.evaluation.strict.unsafeDismissals>0,...data},null,2));
} catch (error) {
  console.log(JSON.stringify({artifactConsistency:'FAIL',reason:error.message}));
  process.exitCode=1;
}
