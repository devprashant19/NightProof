# Architecture (`ARCHITECTURE.md`)

NightProof separates vulnerability triage, code modification, quality verification, and human promotion across isolated runtimes so no single model can grade or merge its own output. See [README](README.md) for verified counts and judge rubrics, and [Engineering Decisions](docs/decisions.md) for ADRs.

## 1. Core Design Principles

- **Static Proof Before LLM Tokens:** `packages/reachability/src/ast-tracer.ts` traces entrypoint-to-symbol call graphs before calling repair models. Unreachable transitive alerts emit signed `CycloneDX VEX 1.6` statements (`not_affected`), while dynamic `require()` / `eval()` triggers strict abstention (`INDETERMINATE_ESCALATE`).
- **Two-Product Sponsor Dependency:** **Future AGI Omega** (`packages/agents/src/commander.ts`, `packages/agents/src/harness-os.ts`) owns durable state, task trees, memory gates, and cryptographic receipts; **Sonar Tirion** (`packages/agents/src/tirion-surgeon.ts`, `.tirion/`) owns AST remediation inside isolated worktrees under **SonarQube Cloud** (`packages/proof-kernel/src/gatekeeper.ts`) enforcement.
- **Crash Safety via SQLite WAL + Atomic Writes:** Every FSM transition persists transactionally in SQLite WAL (`runs/nightproof.db`) plus JSON snapshots (`atomicWriteJsonSync`). Hard termination (`SIGKILL`) never re-runs completed stages.

## 2. System Topology

```mermaid
flowchart LR
  User["Engineer / Browser"] -->|HTTPS| Web["Next.js 15 Console (Vercel)"]
  Web -->|REST + SSE| API["Fastify API (:4000 / Caddy HTTPS)"]
  API --> DB["SQLite WAL + runs/ Logs"]
  Commander["Omega ShiftCommander"] --> DB
  Commander --> Scout["ReachabilityScout (ts-morph + OSV + ONNX)"]
  Commander --> Repro["ReproArchitect (Git Worktree + SHA-256 Lock)"]
  Repro --> Tirion["Sonar Tirion CLI (Worktree + Hooks + Vortex)"]
  Tirion --> Gate["GatekeeperVerifier (SonarCloud + Independent LLM)"]
  Gate -->|OPR Receipt OK| Wait["Recipe 35 Wait Node (07:00 Handover)"]
  Gate -->|Failed| Saga["Recipe 42 Saga Quarantine"]
```

## 3. Monorepo Subsystems

- **Core Kernel (`packages/core/`):** SQLite schema & WAL FSM checkpointer (`db.ts`), atomic file writes (`atomic.ts`), shared dollar cap (`spend.ts`), capability firewall (`firewall.ts`), allowlisted binary execution (`exec.ts`), ONNX scorer (`ml-inference.ts`), OpenTelemetry exporter (`otel.ts`), and `@future-agi/omega-memory` store (`memory.ts`).
- **Reachability & VEX (`packages/reachability/`):** Live OSV.dev Batch API client (`advisories.ts`), `ts-morph` call-graph analyzer (`ast-tracer.ts`), blast-radius scorer (`blast-radius.ts`), and CycloneDX 1.6 writer (`vex-exporter.ts`).
- **Agent Crew (`packages/agents/`):** `ShiftCommander` (`commander.ts`), `NightProofMailbox` (`mailbox.ts`), `ReproArchitect` (`repro-architect.ts`), `TirionSurgeon` (`tirion-surgeon.ts`), `runVerifiedTaskTree` (`verified-task-tree.ts`), `RuntimeToolForge` (`tool-forge.ts`), `SocietyDebate` (`society-debate.ts`), and multi-node tenant leasing (`tenant-cluster.ts`).
- **Proof Kernel (`packages/proof-kernel/`):** `GatekeeperVerifier` (`gatekeeper.ts`), SHA-256 hash-chained `opr-*` ledger (`kernel.ts`), Wait Node Draft PR manager (`approvals.ts`), and GitHub Actions CI watcher (`ci-watcher.ts`).
- **Morning Handover (`packages/handover/`):** Handover synthesizer (`handover.ts`), telemetry SVG comic (`comic-svg.ts`), Gemini TTS audio briefing (`tts-briefing.ts`), and webhook delivery (`notifier.ts`).
- **Control Plane (`packages/api/` & `packages/web/`):** Fastify REST/SSE endpoints documented in [API Reference](docs/api.md) and Next.js Mission Control documented in [UI Architecture](docs/ui.md).

## 4. State Lifecycle

```mermaid
stateDiagram-v2
  [*] --> STAGE_1_MAPPED: OSV + ONNX + AST Scan
  STAGE_1_MAPPED --> STAGE_5C_VEX_SILENCED: Infinite Hop Distance
  STAGE_1_MAPPED --> STAGE_2_REPRO_RED: Reachable or Strict Abstention
  STAGE_2_REPRO_RED --> STAGE_3_TIRION_PATCHED: SHA-256 PoR Test Fails Red
  STAGE_3_TIRION_PATCHED --> STAGE_4_GATE_VERIFIED: Green Tests + Tirion Hooks Pass
  STAGE_4_GATE_VERIFIED --> STAGE_5A_PR_WAITING: SonarCloud OK + Distinct-Lineage OPR
  STAGE_4_GATE_VERIFIED --> STAGE_5B_QUARANTINED: Gate Blocked (Saga Rollback)
  STAGE_3_TIRION_PATCHED --> STAGE_3_TIRION_PATCHED: SIGKILL Resume (tirion_session_id)
```
