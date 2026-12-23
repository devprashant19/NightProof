# Follow one decision

The [December 21 handover](https://github.com/devprashant19/NightProof/blob/e0f46a92197b8c82c7d1ff0d87441ed2b4be03f1/packages/web/public/snapshot/handover.json) records the body-parser job `job-cve-2026-12590-08ef679da2405dd5` as waiting for approval. Compare its [target PR #6](https://github.com/devprashant19/express-typescript-starter/pull/6) with [the archived chain](../runs/evidence/ledger.json). Search for `opr-661f38da55edd68c` and `opr-3be8a0214fb27d7e`. Read both check lists and the job ID. The chain records execution and independent review outcomes. It cannot establish which exact Sonar revision or Tirion session produced that historical result.

| Question | Inspect | Evidence boundary |
|---|---|---|
| Who coordinates work? | [Omega call sites](omega-map.md), [commander](../packages/agents/src/commander.ts) | Implementation |
| Where does the coding session run? | [Tirion surgeon](../packages/agents/src/tirion-surgeon.ts), [session register](tirion-runs.md) | Development session IDs cannot be substituted for a missing production session |
| What holds a change? | [Gatekeeper](../packages/proof-kernel/src/gatekeeper.ts), [approval logic](../packages/proof-kernel/src/approvals.ts) | Inspect the production caller as well as verifier options |
| What stopped in practice? | [Handover](https://github.com/devprashant19/NightProof/blob/e0f46a92197b8c82c7d1ff0d87441ed2b4be03f1/packages/web/public/snapshot/handover.json) | Fastify upgrade quarantined on a TypeScript failure. This was a build failure, not a Sonar rejection |

## Development trail

| Change | Corrective commit | Follow-up |
|---|---|---|
| Chaos runner bitwise cast S7767 and coverage | [5647223](https://github.com/devprashant19/NightProof/commit/5647223) | [Build journal](build-journal.md) |
| [PR #11](https://github.com/devprashant19/NightProof/pull/11) recovery drill and safe Git invocation S4036 | [3bde8fd](https://github.com/devprashant19/NightProof/commit/3bde8fd) | [Merge checks](https://github.com/devprashant19/NightProof/commit/e0f46a9/checks) |

For a documented Tirion resume, see `sess_cb2bc06fb7b28655` in the [register](tirion-runs.md). Neither row above has a verified session-to-fix link here. [Main quality status](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof) covers NightProof itself. A full failed-to-fixed production claim still needs the original failed analysis, corrective session, target revision and passing reanalysis together.
