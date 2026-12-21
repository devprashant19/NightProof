# Where NightProof Uses Future AGI Omega (`@future-agi/*`)

NightProof pins the Future AGI Omega ecosystem at **`^1.4.2`** across `@future-agi/omega`, `@future-agi/omega-core`, `@future-agi/omega-sdk`, and `@future-agi/omega-memory`. Unplugging Omega halts durable crash recovery, memory secret filtering, multi-node tenant leasing, verification receipts, and Wait Nodes.

## 1. Durable Kernel, Checkpointing & Side-Effect Idempotency

| Omega Symbol | Location in NightProof | Load-Bearing Role |
| :--- | :--- | :--- |
| `createSqliteSideEffectLedger` (`@future-agi/omega-core/harness-os-society-scheduler`) | [`packages/core/src/effect.ts:6-83`](../packages/core/src/effect.ts#L6-L83) | Backs `SideEffectGateway` with SQLite `BEGIN IMMEDIATE` claims + `reconcile()` checks so `SIGKILL` recovery produces `0` duplicate GitHub PRs or commits. |
| `createHarnessOs`, `HarnessOs` (`@future-agi/omega-core`) | [`packages/agents/src/harness-os.ts:3-85`](../packages/agents/src/harness-os.ts#L3-L85) | Persists disk kernel checkpoints, artifacts, and control plane snapshots for unattended recovery. |
| `omega` CLI (`validate`, `workflow validate`) | [`packages/core/src/omega-cli.ts:18-45`](../packages/core/src/omega-cli.ts#L18-L45), [`.github/workflows/sonar.yml:28-30`](../.github/workflows/sonar.yml#L28-L30) | Validates `omega.agent.json`, `omega.workflow.json`, `omega.eval.json`, `omega.simulation.json`, and `omega.optimize.json` in CI. |

## 2. Subagent Supervision, Debate, Task Tree & Multi-Node Scaling

| Omega Symbol | Location in NightProof | Load-Bearing Role |
| :--- | :--- | :--- |
| `SubagentSupervisor`, `FileSubagentSessionStore`, `CommandSubagentRunner` | [`packages/agents/src/commander.ts:101`](../packages/agents/src/commander.ts#L101), [`packages/agents/src/tirion-surgeon.ts:281`](../packages/agents/src/tirion-surgeon.ts#L281) | Admits and supervises headless `tirion` sessions on disk, allowing exact `--resume <session_id>` continuation after a crash. |
| `createShellSubagentProfile` | [`packages/agents/src/tirion-surgeon.ts:154-175`](../packages/agents/src/tirion-surgeon.ts#L154-L175) | Binds `tirion` strictly inside the shallow `.worktrees/job-*` sandbox with sanitized child env and `NIGHTPROOF_POR_TEST_CMD`. |
| `AgentMailbox` & Tenant Lease Scheduler (Cookbook 46 & 73) | [`packages/agents/src/mailbox.ts:9-90`](../packages/agents/src/mailbox.ts#L9-L90), [`packages/agents/src/tenant-cluster.ts:7-95`](../packages/agents/src/tenant-cluster.ts#L7-L95) | Coordinates multi-node concurrent workers over SQLite WAL (`0` duplicate grants across workers) and reclaims leases on restart. |
| Verified Task Tree & Society Debate | [`packages/agents/src/verified-task-tree.ts:8`](../packages/agents/src/verified-task-tree.ts#L8), [`packages/agents/src/society-debate.ts`](../packages/agents/src/society-debate.ts) | Decomposes high-breakage upgrades (`MigrationBreakagePredictor`) and arbitrates `strictAbstention` (`eval()` / dynamic imports). |

## 3. Cryptographic Proof Receipts, Memory & Observability

| Omega Symbol | Location in NightProof | Load-Bearing Role |
| :--- | :--- | :--- |
| `createOmegaEvidenceProofReceipt` (`@future-agi/omega-core`) | [`packages/proof-kernel/src/kernel.ts:3-120`](../packages/proof-kernel/src/kernel.ts#L3-L120) | Mints dual-tier `opr-*` Proof Receipts binding execution tests (`execution`) and live SonarCloud Quality Gate checks (`strong`), rejecting coder self-grading (`ProducerLineageConflictError`). |
| `SubagentSessionReplay` | [`packages/proof-kernel/src/replay.ts:7-20`](../packages/proof-kernel/src/replay.ts#L7-L20) | Compares pre-patch vs. post-patch findings and records structured `replay_diffs`. |
| `SqliteMemoryStore`, `createMemoryWriteGate`, `DreamingEngine` (`@future-agi/omega-memory`) | [`packages/core/src/memory.ts:4-85`](../packages/core/src/memory.ts#L4-L85) | Stores bi-temporal procedural playbooks, redacts 100% of raw tokens (`MEMORY_WRITE_BLOCKED`), and consolidates cross-repo lessons. |
| `toOtelSpans`, `FutureAgiTraceExporter` (`@future-agi/omega-core`) | [`packages/core/src/otel.ts:7-165`](../packages/core/src/otel.ts#L7-L165) | Exports live W3C OTLP spans from every shift cycle directly to Future AGI (`fiExport=200`). |
