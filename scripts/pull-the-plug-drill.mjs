import { runEndToEndPullThePlugDrill } from '../packages/proof-kernel/dist/index.js';

runEndToEndPullThePlugDrill()
  .then((report) => {
    console.log(JSON.stringify(report, null, 2));
    if (report.verdict !== 'PASS') process.exitCode = 1;
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
