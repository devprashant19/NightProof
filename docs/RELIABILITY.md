# What the checks establish

Run `npx vitest run` after building. This is a coverage map. Check the test output for the current checkout before citing a pass.

| Condition | Expected result | Inspect |
|---|---|---|
| Missing sponsor or changed hook | Readiness reports a problem | [Readiness tests](../packages/core/src/judge-verify.test.ts) |
| Missing Sonar result, review failure, lineage conflict | Hold proposal | [Gatekeeper tests](../packages/proof-kernel/src/gatekeeper.test.ts) |
| Worker interrupted around an external write | Reconcile before repeating the write | [Effect tests](../packages/core/src/effect.kill.test.ts) |
| Controlled restart | Recover state, reach approval wait and check external branch count | [Drill](../packages/proof-kernel/src/pull-the-plug-drill.ts) |
| Receipt tampering | Reject inconsistent chain | [Kernel tests](../packages/proof-kernel/src/proof-kernel.test.ts) |
| Audit counter resets or skips | Split the sequence | [Evaluation tests](../judging/evaluation.test.mjs) |
| Telemetry unavailable | Show gaps separately from persisted events | [Dec 20 log](../runs/night-shift-2026-12-20.jsonl), search for fiExport=offline |

The drill terminates a real child process. Its remote is local Git, Tirion is a stand-in and network responses are controlled. One branch does not establish exactly-once GitHub API execution. The archived ledger predates the latest gate changes. Budget exhaustion and an actual sponsor outage during live recovery remain outside this reproduction.

## Proposal identity

The production shift compares the tracked diff with the surgeon's digest, commits the proposed change locally, and passes that revision to the scanner. The verifier follows the scanner task to its analysis ID and checks the revision and gate before issuing receipts. Draft publication pushes that SHA and checks the remote branch during reconciliation. Historical records retain their original semantics.

The controlled drill covers interruption before patch completion. An interruption between local commit and analysis can require a fresh proposal or manual review. Never infer a successful scan from a branch that already exists. The full live path requires configured target permissions and a completed external analysis.

## Classifier limits

[Raw labels and programs](../judging/evaluation.mjs) assume a single index entry point and a side-effect-free hello library. Programs are parsed, never executed. A reachable label means a greeting may run. Compare the alert-all policy with strict static scanning on identical programs in [the generated index](../judging/evidence.json). Rows of each matrix are expected labels, columns observed. Precision uses known positive and negative labels. Recall and false-negative rate use all expected positives. Abstentions count against coverage across all cases. Unknown truth is tracked separately.

Strict scanning caught 9 of 9 positive fixtures. It raised alerts for 2 of 5 negative fixtures. It abstained three times across 17 cases. The alert-all baseline catches all 9 positives and flags all 5 negatives. The local re-export is now detected and the missing local source escalates. Unused value imports and a disconnected sibling still trigger alerts. Static imports alone cannot prove runtime behavior. This small diagnostic set does not measure production accuracy, monetary savings or developer hours.
