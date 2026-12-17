# NightProof

[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=devprashant19_NightProof&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](./LICENSE)

**Autonomous Exploitability-Proof & Self-Forging CVE Migration Engine** — built with **Sonar Tirion**, **SonarQube Cloud**, and **Future AGI Omega**.

NightProof eliminates Dependabot alert fatigue mathematically by proving unreachable transitive CVEs via static AST call-graph tracing (`ts-morph` + CycloneDX VEX 1.6), reproducing reachable CVEs in isolated `git worktree` sandboxes with SHA-256 assertion-locked Red tests, delegating breaking major-version refactors to headless **Tirion CLI** governed by **Omega** (`SubagentSupervisor`, `FileSubagentSessionStore`, `runVerifiedTaskTree`, `RuntimeToolForge`, `@future-agi/omega-memory`), and gating every Draft PR behind independent-lineage cryptographic `opr-*` Proof Receipts.

---

## Architecture

```mermaid
graph TD
  A[ShiftCommander<br/>SQLite WAL + Mailbox Recovery] --> B[ReachabilityScout<br/>Live OSV.dev + GHSA + ts-morph AST]
  B -->|Unreachable| C[Signed CycloneDX VEX 1.6<br/>Silence Alert Fatigue]
  B -->|Ambiguous Dynamic Path| D[Omega Society Debate<br/>ExploitResearcher vs AppDefender + Dissent]
  D --> E[ReproArchitect<br/>Isolated git worktree + SHA-256 Red PoR]
  B -->|Reachable| E
  E --> F[TirionSurgeon<br/>Headless Tirion + Vortex + TaskTree + ToolForge]
  F -->|SIGKILL| A
  F --> G[GatekeeperVerifier<br/>Independent Lineage + Sonar Gate + opr-* Receipts]
  G -->|Pass| H[Draft PR + Recipe 35 Wait Node<br/>07:00 AM Handover + SVG Comic + TTS]
  G -->|Fail| I[Recipe 42 Saga Quarantine<br/>Honest Hall of Shame + learnFromTrace]
```

## Monorepo Structure

- `packages/core` — SQLite WAL checkpointer, 6-stage FSM, POSIX atomic snapshots, shared dollar spend ledger, default-deny capability firewall, resilient multi-provider `modelRouter`, Saga rollback, and `@future-agi/omega-memory` + `DreamingEngine`.
- `packages/reachability` — Live OSV.dev Batch API + GHSA ingestion, `ts-morph` AST call-graph reachability tracer with strict abstention, Blast-Radius risk scorer, and CycloneDX VEX 1.6 exporter.
- `packages/agents` — `ShiftCommander`, `NightProofMailbox`, priority fair queue, `SocietyDebate`, `ReproArchitect`, `TirionSurgeon`, `runVerifiedTaskTree`, `RuntimeToolForge`, and Anti-Stuck runtime organs.
- `packages/proof-kernel` — Independent-lineage `GatekeeperVerifier` (`producer-lineage-conflict` check), Recipe 59 `opr-*` Proof Kernel + SHA-256 hash-chained `ledger.json`, Draft PR + Recipe 35 Wait Nodes, and Session Replay severity diff.
- `packages/handover` — 07:00 AM Night Watch Handover builder, data-driven 4-panel SVG comic generator, 45-second TTS voice briefing, and Slack/Discord notifier.
- `packages/api` — Fastify REST + zero-buffer SSE telemetry server (`/llms.txt`, `/api/judge/verify`, `/api/provenance.json`, `/api/approvals/:id/decide`, `/api/chaos/pull-the-plug`, `/healthz`, `/readyz`).
- `packages/web` — 9-route Next.js 15 standalone Mission Control (`/`, `/handover`, `/reachability`, `/surgery`, `/proofs`, `/resilience`, `/memory`, `/governance`, `/approvals`).
- `.tirion/` — Deterministic `PreToolUse` / `PostToolUse` / `Stop` hooks and 4 validated domain skills (`tirion skills validate`).
- `deploy/` — Production `Caddyfile`, multi-stage non-root Dockerfiles, `docker-compose.prod.yml`, and native Linux `systemd` unit (`bubblewrap`).

---

## 30-Second Judge Verification

```bash
npm install
npm run build
npm test
npm run judge:verify
npm run test:pull-the-plug
npm run verify:ledger
```

### Live End-to-End Real-Data Run

```bash
# 1. Scan real target repositories against live OSV.dev + ts-morph AST
npm run scan:targets

# 2. Run full CVE surgery, Proof Kernel, Dreaming, and 07:00 AM Handover
npm run shift:run

# 3. Or run continuous unattended daemon cycles (for 6+ hour shifts)
npm run shift:daemon

# 4. Export latest real telemetry snapshot for standalone Vercel deployment
npm run web:export-snapshot

# 5. Run full unified verification suite (typecheck, test, ledger, judge, kill -9)
npm run verify:all

# 6. Launch API (:4000) and Next.js Mission Control (:3000)
npm run dev:api
npm run dev:web
```

### Deployment Topology

- **Frontend Demo (Vercel):** Deploy `packages/web` directly using `packages/web/vercel.json`. When `NEXT_PUBLIC_API_URL` is unset or unreachable, Mission Control gracefully renders the committed read-only verified shift snapshot (`packages/web/public/snapshot/`) without any mocked data.
- **Full Autonomous Backend (Optional VM / Docker):** Use `docker-compose.prod.yml` with `deploy/Caddyfile` and `deploy/nightproof-worker.service` (`bubblewrap` + Tirion + live Draft PR creation + Bearer-authenticated Judge Chaos & Approval mutations).
