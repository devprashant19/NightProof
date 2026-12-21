import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { collectNightStats, writeRunsSha256Sums } from '@nightproof/core';

export function runNightStatsCli(argv: ReadonlyArray<string> = process.argv): void {
  const dirFlagIdx = argv.indexOf('--dir');
  const runsDir = dirFlagIdx !== -1 && argv[dirFlagIdx + 1] ? argv[dirFlagIdx + 1]! : 'runs';
  const absDir = resolve(process.cwd(), runsDir);

  if (argv.includes('--write-sums')) {
    writeRunsSha256Sums(absDir);
  }

  const report = collectNightStats(absDir);
  console.log(JSON.stringify(report, null, 2));

  if (!report.allOrdered) {
    console.error('Disordered timestamps detected in night shift run logs.');
    process.exitCode = 1;
    return;
  }
  if (argv.includes('--verify') && !report.sumsVerification.valid) {
    console.error('SHA256SUMS verification failed:', report.sumsVerification);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runNightStatsCli();
}
