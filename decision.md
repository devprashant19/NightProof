# NightProof Architecture & Engineering Decisions (`decision.md`)

This document records every structural, algorithmic, operational, and UX decision in **NightProof**, why each option was chosen over alternatives, and how it elevates the project across security rigor, crash survival, token efficiency, scalability, and judgeability.

---

## ADR-001: SQLite WAL (`node:sqlite`) + POSIX Atomic Snapshots over External Message Brokers

- **Decision:** Persist all job FSM states (`shift_runs`, `cve_jobs`, `vortex_audits`, `proof_receipts`, `approval_gates`, `audit_events`, `cost_ledger`) in local SQLite Write-Ahead Log mode (`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL`) paired with atomic JSON file snapshots (`temp -> rename`).
- **Rejected Alternative:** Redis/RabbitMQ + PostgreSQL clusters for overnight single/multi-worker queues.
- **Why Chosen:** External brokers introduce network partitions, container orchestration fragility, and credential sprawl. Embedded SQLite WAL gives strict ACID durability inside a zero-dependency process boundary while surviving abrupt `SIGKILL` (`kill -9`) termination with zero half-written state.
- **Project Impact:** Guarantees zero repeated Stage 1 scans (`stage_1_runs == 1`) after a crash and eliminates external infrastructure points of failure during 6+ hour unattended shifts.

## ADR-002: Static TypeScript AST Call-Graph Pruning (`ts-morph`) + CycloneDX VEX 1.6 Before LLM Invocation

- **Decision:** Parse each repository's TypeScript AST once (`buildRepoAstIndex`) and trace actual import/call reachability before invoking reasoning models. Unreachable transitive advisories emit signed CycloneDX VEX 1.6 (`not_affected` / `code_not_reachable`) artifacts; ambiguous dynamic paths (`require()` / `eval()`) enter strict abstention (`INDETERMINATE_ESCALATE`) and Omega Society Debate.
- **Rejected Alternative:** Sending all raw OSV.dev / Dependabot advisories directly to an LLM coding agent.
- **Why Chosen:** Most JS/TS advisories sit in unreachable build scripts or unused transitive dependency subgraphs. Static pruning silences noise mathematically before spending tokens, while strict abstention prevents false negatives on dynamic code.
- **Project Impact:** Measured `73.75%` noise reduction (`59/80` real advisories converted to signed VEX 1.6 statements across four repositories) and immediate savings in token budget and review fatigue.

## ADR-003: Isolated `git worktree` Sandboxes + SHA-256 Assertion-Locked Red PoR Tests

- **Decision:** Before `TirionSurgeon` modifies any repository file, `ReproArchitect` checks out an isolated `.worktrees/job-*` branch, authors a failing Proof-of-Reachability (PoR) test, and hashes assertion lines with SHA-256 (`repro_hash`). `GatekeeperVerifier` re-computes `repro_hash` after patching.
- **Rejected Alternative:** Running fixes directly on shared repo checkouts or letting the repair agent rewrite its own test assertions.
- **Why Chosen:** Shared checkouts fail under parallel CVE remediation and allow reward hacking (weakening tests to force green CI). Worktree isolation + SHA-256 assertion locking makes assertion tampering mathematically impossible to pass the gate.
- **Project Impact:** Enables safe concurrent patching across multiple CVEs and turns every green test into cryptographically anchored exploit mitigation proof.

## ADR-004: Independent Producer-Lineage Gatekeeper (`producer-lineage-conflict`) + Unmodified SonarCloud Quality Gate

- **Decision:** Enforce distinct model/agent lineage between `TirionSurgeon` (`gemini-2.5-pro` via Tirion) and `GatekeeperVerifier` (`llama-3.3-70b-versatile` via Groq/OpenRouter), throwing `ProducerLineageConflictError` on lineage overlap, while querying the unmodified live SonarCloud Quality Gate API (`status === "OK"`, including `>= 80%` new coverage and `0` open issues).
- **Rejected Alternative:** Single-agent self-approval or lowering SonarCloud Quality Gate thresholds for prototype code.
- **Why Chosen:** Self-grading hides subtle regressions and hallucinated fixes, and altering quality gates breaks production compliance guarantees. Independent verification guarantees adversarial review + full SonarQube rule compliance.
- **Project Impact:** Ensures Draft PRs only emit when every objective gate (PoR lock, unit tests, TypeScript checks, SonarCloud Quality Gate, and independent review) passes simultaneously.

## ADR-005: Default-Deny Capability Firewall + `resolveSafeExecutable()` Allowlisted Binaries

- **Decision:** Gate every agent role (`ReachabilityScout`, `ReproArchitect`, `TirionSurgeon`, `GatekeeperVerifier`) via an explicit default-deny capability matrix (`assertCapability`), and resolve `git` / `gh` binaries from fixed trusted directories without shell interpolation (`shell: false`).
- **Rejected Alternative:** Passing raw commands via `shell: true` with ambient `PATH` lookup.
- **Why Chosen:** Eliminates command injection and SonarCloud `S4036` insecure `PATH` findings while upholding least-privilege sandboxing across autonomous subagents.
- **Project Impact:** Zero SonarCloud security hotspots or command-injection issues while keeping `.tirion/hooks.json` deterministic and auditable.

## ADR-006: Fail-Closed Omega `opr-*` Proof Kernel + Hash-Chained Ledger & Merkle Verification

- **Decision:** Link every verified patch to both an execution receipt (`opr-*`) and a gate receipt chained by SHA-256 `prev_hash` -> `entry_hash` inside `runs/evidence/ledger.json`, verifiable via Merkle root and CLI (`npm run verify:ledger`).
- **Rejected Alternative:** Plaintext logs or unchained JSON run summaries.
- **Why Chosen:** Hash-chaining prevents silent retroactive editing of run outcomes; failed repairs trigger atomic Saga rollback (`executeSagaQuarantine`) and park cleanly in the Honest Hall of Shame instead of producing fake passes.
- **Project Impact:** Judges and security teams can cryptographically verify the unbroken provenance of every Draft PR and trace every quarantined edge case honestly.

## ADR-007: Secret-Gated `@future-agi/omega-memory` + Bi-Temporal Playbook Recall + DreamingEngine

- **Decision:** Store procedural migration playbooks through `NightProofMemory` fronted by `createMemoryWriteGate()` (blocking PATs, AWS keys, and PEM blocks with `MEMORY_WRITE_BLOCKED`), falling back cleanly from FTS5 SQLite to atomic JSON-persisted `InMemoryMemoryStore` where native FTS5 is absent, followed by end-of-shift `DreamingEngine` consolidation.
- **Rejected Alternative:** Unfiltered text logs or hard-failing on environments lacking SQLite FTS5 extensions.
- **Why Chosen:** Autonomous agents operating near `.env` / GitHub tokens must never leak secrets into long-term vector/lexical memory, and runtime portability between Windows dev machines and Linux VMs must be seamless.
- **Project Impact:** Safe cross-shift learning across repositories with zero secret contamination and full cross-platform reliability.

## ADR-008: Three-Tier Multi-Model Router + Hard Shared Dollar Cap (`SharedSpendLedger`)

- **Decision:** Enforce a single transactional dollar cap across lead commander and all subagents (`BudgetExhaustedError` halting the shift cleanly on overflow), routing cheap AST triage to `gemini-2.5-flash`, heavy multi-file surgery to `gemini-2.5-pro`, and independent adjudication to Groq/OpenRouter `llama-3.3-70b-versatile` with spend-spike anomaly circuit breaking.
- **Rejected Alternative:** Unbounded Frontier-only single-provider calls.
- **Why Chosen:** Overnight loops without shared spend caps or fallback providers can burn budgets on infinite retries or fail on a single provider rate limit.
- **Project Impact:** Keeps full multi-repo overnight verification cycles under fractions of a cent per CVE (`$0.0037` observed) with automatic failover.

## ADR-009: Topological Monorepo Workspace Ordering + Per-Package Typecheck + Scoped Coverage

- **Decision:** Build internal `@nightproof/*` workspaces in explicit topological dependency order (`core` -> `reachability` -> `agents` -> `proof-kernel` -> `handover` -> `api` -> `web`) and aggregate unified V8 LCOV coverage across backend packages, UI components, and operational scripts.
- **Rejected Alternative:** Unordered `npm run build --workspaces` (which fails alphabetically because `agents` precedes `core`) or excluding UI/script files from verification.
- **Why Chosen:** Ensures deterministic CI builds from clean checkouts and verifies full-stack code health above the `80%` SonarCloud new-code threshold.
- **Project Impact:** Reproducible green builds in GitHub Actions and clean `A` ratings across all SonarCloud quality dimensions.

## ADR-010: Dual-Mode Mission Control (Live Fastify SSE + Verified Read-Only Snapshot Fallback)

- **Decision:** Power Next.js 15 Mission Control directly from Fastify SQLite WAL / SSE telemetry when available, while falling back automatically to exported read-only verified shift JSON/SVG snapshots (`packages/web/public/snapshot/`) when deployed standalone on Vercel without a live backend, explicitly displaying the active mode in `SnapshotModeBanner`.
- **Rejected Alternative:** Hard-coding mock demo telemetry or rendering empty screens when the backend isn't local.
- **Why Chosen:** Never mislead users or judges with fabricated numbers while keeping serverless preview deployments genuinely useful and fast.
- **Project Impact:** Instant explanatory judge exploration on static hosting plus full live mutation (`POST /api/approvals/:id/decide`, `POST /api/chaos/pull-the-plug`), Prometheus metrics, and SSE streaming when paired with the Linux/GCP backend.

## ADR-011: Strictly Non-Destructive Morning Sign-Off (Draft PRs + Omega Recipe 35 Wait Nodes)

- **Decision:** NightProof exclusively opens **Draft** PRs (`gh pr create --draft`) and suspends the workflow in `STAGE_5A_PR_WAITING` until an engineer explicitly approves or rejects via Judge UI or Omega CLI (`WAIT_NODE_DECISION` audit event).
- **Rejected Alternative:** Autonomous overnight merges to `main`.
- **Why Chosen:** Production teams will only leave an overnight security agent running unattended if blast radius is strictly bounded by non-destructive Draft PR publication plus cryptographic evidence.
- **Project Impact:** Maximizes real-team adoption trust ("Would a real team leave this running?") without sacrificing overnight throughput.

## ADR-012: Hybrid Zero-Privilege Production Deployment (Caddy TLS + Non-Root Docker + Linux `systemd` `bubblewrap`)

- **Decision:** Separate stateless web/API reverse proxying (non-root Docker containers with `--cap-drop ALL`, `no-new-privileges:true`, Caddy auto-TLS with zero-buffer `flush_interval -1` for SSE) from the host worker (`nightproof-worker.service`) running headless Tirion inside Linux namespaces (`bubblewrap`).
- **Rejected Alternative:** Nested Docker-in-Docker with `--privileged` root access.
- **Why Chosen:** Nested containers weaken isolation; running `tirion` under kernel-native `bubblewrap` keeps filesystem/network allowlisting lightweight, sandboxed, and auditable.
- **Project Impact:** Production-grade security posture ready for GCP Compute Engine (`nightproof-prod-2026`) or any Ubuntu 24.04 VM.
