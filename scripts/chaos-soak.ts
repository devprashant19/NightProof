import { pathToFileURL } from 'node:url';
import { runChaosCli } from '@nightproof/core';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runChaosCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
