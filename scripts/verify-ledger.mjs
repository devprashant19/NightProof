import { resolve } from 'node:path';
import { verifyProofLedgerFile } from '../packages/proof-kernel/dist/index.js';

const argIdx = process.argv.indexOf('--path');
const ledgerPath = resolve(
  argIdx !== -1 && process.argv[argIdx + 1]
    ? process.argv[argIdx + 1]
    : 'runs/evidence/ledger.json',
);

const result = verifyProofLedgerFile(ledgerPath);
console.log(JSON.stringify({ ledgerPath, ...result }, null, 2));
process.exit(result.valid ? 0 : 1);
