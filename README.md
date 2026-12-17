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
- `packages/api` — Fastify REST + zero-buffer SSE telemetry server (`/llms.txt`, `/api/judge/verify`, `/api/ml`, `/api/telemetry/spans`, `/api/provenance.json`, `/api/approvals/:id/decide`, `/api/chaos/pull-the-plug`, `/healthz`, `/readyz`).
- `packages/web` — 11-route Next.js 15 standalone Mission Control (`/`, `/handover`, `/reachability`, `/surgery`, `/proofs`, `/resilience`, `/memory`, `/ml`, `/telemetry`, `/governance`, `/approvals`).
- `.tirion/` — Deterministic `PreToolUse` / `PostToolUse` / `Stop` hooks and 4 validated domain skills (`tirion skills validate`).
- `deploy/` — Production `Caddyfile`, multi-stage non-root Dockerfiles, `docker-compose.prod.yml`, and native Linux `systemd` unit (`bubblewrap`).

---

## 30-Second Judge Verification

```bash
npm install
npm run build
npm run judge:verify
npm run test:pull-the-plug
npm run bench:real
```

### Real Big-Data ML Models & Temporal Calibration

NightProof never delegates vulnerability prioritization or breaking-change risk to LLM guesswork. Both models are trained with strict temporal splits (`<=2024` train, `2025-2026` held-out test, zero leakage), exported to ONNX (`ml/*.onnx`), and executed natively in Node.js via `onnxruntime-node`:

| Model | Corpus & Split | Held-Out ROC-AUC | PR-AUC | Brier / ECE | ONNX Parity Max Diff |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `ExploitabilityPriorityModel` (Isotonic LightGBM) | **387,557** CVEs (FIRST EPSS + 261,841 OSV + 1,850 CISA KEV + `deps.dev`; `232,146` train / `155,411` held-out) | **0.9699** | **0.4629** | `0.00217` / `0.00134` | `7.0e-8` |
| `MigrationBreakagePredictor` (LightGBM) | **19,471** SemVer-paired OSV advisories (`2,787` train / `11,258` held-out; `18.7%` base rate) | **0.7126** | **0.7572** | `0.19215` / — | `1.3e-7` |

### 8-Layer Automated Verification Matrix

| Layer | Command | What It Deterministically Proves |
| :--- | :--- | :--- |
| 1. Unit & Property | `npm run test:unit` | AST call-graph edges, CycloneDX VEX 1.6 schema, SemVer ranges, SQLite WAL invariants, ONNX inference parity |
| 2. Real-Data Integration | `npm run test:integration` | OSV.dev + EPSS + ONNX parity + Fastify API routes + Git worktree isolation |
| 3. Omega Specs & Kernel | `npm run test:omega` | `omega.agent/workflow/eval/simulation/optimize.json` validation, Cookbook 44 disk kernel, Cookbook 57 OTLP spans |
| 4. Tirion Governance & CI | `npm run test:tirion` | `tirion skills validate`, `tirion doctor --only hooks`, `tirion pr watch --json`, `tirion ci status --json` |
| 5. Live `SIGKILL` Chaos | `npm run test:pull-the-plug` | Mid-Stage-3 process kill & restart recovery: `0` repeated stages, `0` leaked worktrees |
| 6. Proof Ledger & Lineage | `npm run test:proof-kernel` | Hash-chained `opr-*` Proof Receipts, tamper detection, independent producer-lineage enforcement |
| 7. Security Red-Team | `npm run test:redteam` | Prompt-injected PATs blocked by `createMemoryWriteGate()`, firewall privilege escalation denied, self-grading rejected |
| 8. Multi-Node Scale Soak | `npm run test:multinode` | 3 concurrent Omega worker nodes racing 20 repository tenants over SQLite WAL (`0` duplicate grants) |

### Engineering Tradeoffs & Known Limitations

- **Dynamic Import & `eval()` Conservatism:** When TypeScript static AST resolution encounters computed `require(var)`, dynamic `import()`, or `eval()`, `ReachabilityScout` deliberately abstains (`INDETERMINATE_ESCALATE`) and invokes Omega Society Debate rather than emitting false-negative VEX silence claims.
- **Process Sandboxing on Windows vs. Linux:** Windows hosts enforce capability boundaries via workspace hooks and process-level isolation cleanly during development, whereas kernel-level filesystem/network namespace enforcement (`bubblewrap` + `systemd` units in `deploy/`) targets Ubuntu 24.04 production workers.
- **Empirical Failure Honesty:** High-breakage upgrades (`recommendTaskTree = true`) or failing verification gates quarantine cleanly into `STAGE_5B_QUARANTINED` (`Honest Hall of Shame`) rather than forcing unverified patches through.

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
