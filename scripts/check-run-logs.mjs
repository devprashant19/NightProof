import { resolve } from 'node:path';
import { validateRunLogsDirectory } from '../packages/core/dist/index.js';

const runsDir = resolve(process.cwd(), 'runs');
const report = validateRunLogsDirectory(runsDir);
console.log(JSON.stringify(report, null, 2));

if (!report.ok) {
  process.exit(1);
}
