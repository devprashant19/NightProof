import { pathToFileURL } from 'node:url';
import { runJudgeKillCli } from '@nightproof/core';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runJudgeKillCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
