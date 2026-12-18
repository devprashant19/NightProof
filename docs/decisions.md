# Engineering Decisions

Summary of core architectural choices and tradeoffs. The complete ADR ledger (`ADR-001` through `ADR-008+`) lives in [decision.md](../decision.md).

- **SQLite WAL over External Brokers (`ADR-001`):** Keeps FSM transitions atomic inside the worker process (`PRAGMA journal_mode=WAL`) so `SIGKILL` recovery requires zero Redis/RabbitMQ coordination overhead.
- **Static AST + CycloneDX VEX Before LLM Spend (`ADR-002`):** Eliminates dead-code advisories before invoking coding models, falling back to Omega Society Debate whenever dynamic imports prevent proof.
- **Worktrees + SHA-256 PoR Locks (`ADR-003`):** Prevents parallel CVE mutations from colliding and blocks test-weakening hacks via `repro_hash`.
- **Distinct Producer Lineage + Unmodified SonarCloud Gate (`ADR-004`):** Guarantees no model approves its own patch while holding every branch to `devprashant19_NightProof` quality thresholds.
- **Hybrid Vercel + Single Linux VM (`deploy/`):** Serves read-only interactive verification globally via Vercel + static JSON snapshots while preserving full bubblewrap isolation and live API telemetry on one small VM.
