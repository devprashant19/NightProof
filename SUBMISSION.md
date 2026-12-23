# NightProof · Night Shift submission

Team JustCode · [@devprashant19](https://github.com/devprashant19)

NightProof reviews dependency alerts overnight. Omega coordinates the work, Tirion proposes changes, and the reviewer checks test and SonarQube results before handing drafts to a human.

**[Watch the submission demo (2:28)](https://youtu.be/q8OAeOIBFag)** · [Technical walkthrough (6:41)](https://youtu.be/DFEhEBZSy24) · [Console](https://night-proof.vercel.app) · [SonarCloud](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)

**[Video claims and supporting records](docs/VIDEO-EVIDENCE.md)** covers both recordings, including the illustrated terminal sequences, the limits of static analysis, the comparison baselines and the two-second fallback chime currently served by the public briefing endpoint.

## Follow the demo

| Demo time | What to verify | Evidence |
| --- | --- | --- |
| 0:26 | Tirion development and session resumption | [Session register](docs/tirion-runs.md) and [development changes](docs/SPONSOR-EVIDENCE.md) |
| 0:39 | 41 of 60 alerts classified unreachable | [December 21 snapshot](https://github.com/devprashant19/NightProof/blob/e0f46a92197b8c82c7d1ff0d87441ed2b4be03f1/packages/web/public/snapshot/handover.json) and [classifier limitations](docs/RELIABILITY.md) |
| 1:11 | Kill and recovery | [Passing GitHub Actions job](https://github.com/devprashant19/NightProof/actions/runs/51136072626/job/157919162789) · search for `runEndToEndPullThePlugDrill` |
| 1:38 | Verification and human review | [14 receipts for seven jobs](runs/evidence/ledger.json) and [the approval workflow](packages/proof-kernel/src/approvals.ts) |
| 1:48 | Three drafts and a quarantined Fastify upgrade | [Draft links and compiler error](JUDGES.md#1-live-deployed-surfaces-zero-setup) |
| 1:59 | Six-hour unattended evidence | [December 20 JSONL](runs/night-shift-2026-12-20.jsonl) · [audit sequences](judging/evidence.json) · [checksums](runs/SHA256SUMS) |

### Recovery footage and reproduction

The terminal sequence at **1:11–1:28** is an animated reconstruction of the controlled drill. Its process ID and terminal lines are illustrative. The executable test kills a real child process and uses local Git, a Tirion stand-in and controlled network responses. The Command Center unplug controls illustrate dependency failures. Neither demonstration interrupts production.

From a clean checkout with Git and Node 22.18+ installed, run these commands in order.

```sh
npm ci
npm run build
node judging/check.mjs
npm run test:pull-the-plug
```

Inspect the recovered stage, one first-stage execution, one local draft branch, two proof receipts and zero leaked worktrees. The offline consistency check verifies archived artifacts. For live sponsor readiness, see [JUDGES.md](JUDGES.md).

### Reading the numbers

The recording combines dated evidence. On December 20, two earlier cycle sequences restarted. The final 20 audit entries span 19:41:34–02:04:00 UTC, about **6h 22m**. The **1,094 events** cover four committed logs. The [December 21 cost record](https://github.com/devprashant19/NightProof/blob/39cce29052abfad65b6e3c0489e9cca5d423b4ee/runs/cost-savings.json) reports $0.006628 against an $8 budget. The [December 22 record](runs/cost-savings.json) reports $0.005630 for a different shift.

The [live handover](https://night-proof.vercel.app/api/handover) aggregates subsequent work. On December 23 it showed 71 of 116 alerts classified unreachable. The recorded 41 of 60 is a historical classification count, not a measured accuracy rate.

The December 22 worker reached cycle 20/20 and exited successfully at 23:39:22 UTC. The API still showed `running` with no end timestamp during the December 23 check. A live API response alone does not establish that the worker is still running. Use the December 20 log above for the duration check.
