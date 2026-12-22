# NightProof

> **Patches are claims. NightProof proves them.**

*Built with **Sonar Tirion** + **SonarQube Cloud** · Run on **Future AGI Omega***

[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=devprashant19_NightProof&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
[![Coverage](https://img.shields.io/badge/Sonar_coverage-90.0%25_overall_/_91.2%25_new-16a34a)](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
[![ONNX Corpus](https://img.shields.io/badge/ONNX_holdout_AUC-0.9699-0ea5e9)](#what-is-verified-and-what-is-not)
[![Unattended Shift](https://img.shields.io/badge/unattended_log-1026_events_/_8.22h_sealed-16a34a)](runs/night-shift-2026-12-20.jsonl)
[![License: MIT](https://img.shields.io/badge/license-MIT-64748b)](LICENSE)

- **Live console (Vercel + GCP VM live telemetry):** [night-proof.vercel.app](https://night-proof.vercel.app)
- **Live judge verification endpoint:** [night-proof.vercel.app/api/judge/verify](https://night-proof.vercel.app/api/judge/verify) · [34.67.249.73.sslip.io/api/judge/verify](https://34.67.249.73.sslip.io/api/judge/verify)
- **SonarQube Cloud project:** [sonarcloud.io/summary/new_code?id=devprashant19_NightProof](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
- **Sealed overnight run logs (`1,026` events, `SHA256SUMS`):** [`runs/night-shift-2026-12-20.jsonl`](runs/night-shift-2026-12-20.jsonl) · [`runs/night-shift-2026-12-21.jsonl`](runs/night-shift-2026-12-21.jsonl) · [`runs/SHA256SUMS`](runs/SHA256SUMS)
- **Sponsor evidence & Omega map:** [`docs/EVIDENCE.md`](docs/EVIDENCE.md) · [`docs/omega-map.md`](docs/omega-map.md) · [`docs/tirion-runs.md`](docs/tirion-runs.md)
- **Demo video (< 3 min):** link added on final WeMakeDevs submission before cutoff

**Jump to:** [For judges (`JUDGES.md`)](JUDGES.md) · [Run it](#run-it-in-2-minutes) · [What it looks like](#what-it-looks-like) · [Why Tirion + Omega](#why-tirion--omega-are-load-bearing) · [Architecture](#architecture) · [What is verified](#what-is-verified-and-what-is-not) · [Docs](docs/README.md) · [Testing guide](TESTING.md)

> **Start here**
>
> - **The problem:** Automated dependency bots open 80 pull requests at 2:00 AM without checking whether your application ever imports the vulnerable symbol. Blind LLM autofixers either burn overnight tokens chasing unreachable packages or rewrite failing assertions to report a false green build.
> - **What NightProof does:** **Omega** schedules unattended vulnerability shifts with SQLite WAL persistence, **`ts-morph` + ONNX** silence unreachable CVEs using signed CycloneDX VEX 1.6 documents, **Sonar Tirion** patches reachable flaws inside shallow `git worktree` sandboxes under immutable SHA-256 test locks + 12 adversarial cheat guards, and **SonarQube Cloud** gates every `opr-*` Proof Receipt before human morning sign-off.
> - **What it is not:** A self-merging dependency bot. Zero patches push directly to `main`; every verified branch stops at an Omega Recipe 35 Wait Node.
> - **Proof:** Over continuous unattended GCP VM runs (`1,026` committed JSONL events across `night-shift-2026-12-17.jsonl` + uninterrupted `8.22h` `night-shift-2026-12-20.jsonl` + `night-shift-2026-12-21.jsonl`, sealed by `runs/SHA256SUMS` with Future AGI OTLP `fiExport=200`), `41` of `60` real OSV.dev advisories across `3` live repositories were proved unreachable (`68.3%` noise silenced), `3` coalesced `npm --package-lock-only` worktree patches passed all gates with `12` hash-chained receipts and live GitHub Draft PRs (`1` breaking `fastify@4->5` major upgrade caught by `tsc --noEmit` `TS2769` and honestly quarantined in Hall of Shame), ONNX triage scored `0.969918` ROC-AUC on `155,411` held-out 2025-2026 CVEs, and SonarCloud passed `6/6` conditions (`90.0%` overall / `91.2%` new-code coverage, `0` issues).

**If you have 60 seconds:**

1. Open [night-proof.vercel.app](https://night-proof.vercel.app) (hero telemetry synced from the live GCP worker VM).
2. Open [`/command`](https://night-proof.vercel.app/command) and click **Test Unplug Impact** under Omega, Tirion, and SonarQube Cloud to inspect the fail-closed halts.
3. Open [`/handover`](https://night-proof.vercel.app/handover) (07:00 AM funnel, 45s Gemini TTS briefing, and 4-panel SVG telemetry comic).
4. Or verify locally in one command: `npm run judge:verify`.

**At a glance**

| The result | The work behind it | How you can check it |
| :--- | :--- | :--- |
| **41 of 60** real CVE alerts silenced (`68.3%`) via VEX 1.6 | Static `ts-morph` call-graph tracing across 3 live repos plus `strictAbstention` for `eval()` / dynamic imports | [Reachability Explorer](https://night-proof.vercel.app/reachability) or [`runs/vex/`](runs/vex/devprashant19_fastify-typescript-shift-2026-12-21.cdx.json) |
| **3 coalesced Draft PRs** + **1 honest `fastify@5` quarantine** | Distinct-lineage `GatekeeperVerifier` validates `npm` tarballs & `tsc --noEmit` (`TS2769` halted) + `12` `opr-*` proofs | [`/handover`](https://night-proof.vercel.app/handover) & [`/proofs`](https://night-proof.vercel.app/proofs) |
| **0 repeated Stage 1 scans** across `kill -9` termination | SQLite WAL (`PRAGMA synchronous=FULL`) + POSIX atomic snapshots + exact `tirion --resume` session IDs | [`/resilience`](https://night-proof.vercel.app/resilience) or `npm run test:pull-the-plug` |
| **1,026 sealed events** (**8.22h** continuous Dec 20 VM log) | `nightproof-worker.service` on Ubuntu Linux executing continuous 20-min cycles (`SHA256SUMS`, `fiExport=200`) | [`runs/night-shift-2026-12-20.jsonl`](runs/night-shift-2026-12-20.jsonl) · [`docs/omega-map.md`](docs/omega-map.md) |
| **ONNX `0.969918` ROC-AUC** + **5-Repo & 3-Arm Ablation** | LightGBM + Isotonic calibration on `387,557` CVEs; `Arm-C` (`68.3%` VEX cut, `11/11` cheats blocked) + [`results/bench-repos.csv`](results/bench-repos.csv) | [`/ml`](https://night-proof.vercel.app/ml) · [`results/bench-ablation.csv`](results/bench-ablation.csv) |
| **6 of 6** SonarCloud new-code conditions **OK** (`90.0%` overall / `91.2%` new-code coverage) | Unmodified Quality Gate enforced on CI across Node 22 & 24 LTS (`0` issues, `S4036`, `S9383` clean) | [SonarCloud Project](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof) · [`docs/EVIDENCE.md`](docs/EVIDENCE.md) |

---

## For judges

Built for the **WeMakeDevs Night Shift Hackathon** (sponsored by **Sonar** and **Future AGI**). **Sonar Tirion**, **SonarQube Cloud**, and **Future AGI Omega** are load-bearing core dependencies: unplugging any one halts pipeline promotion cleanly rather than degrading into mocked approvals.

| Criterion | How NightProof satisfies it | Where to inspect |
| :--- | :--- | :--- |
| **Tirion & SonarQube (25 pts)** | Written iteratively across PRs with `.tirion/hooks.json` (`exit 2`), 4 validated `.tirion/skills/`, headless `tirion --format result-json --resume`, `tirion pr watch`, 41 cost strategies (`23.56%` saved on `shift-2026-12-21`), `12/12` adversarial cheat-patch guards, and unmodified SonarCloud Gate `OK`. | [Command Unplug Test](https://night-proof.vercel.app/command), [`docs/EVIDENCE.md`](docs/EVIDENCE.md), [`docs/tirion-runs.md`](docs/tirion-runs.md) |
| **Future AGI Omega (25 pts)** | Uses `@future-agi/omega-core`, `@future-agi/omega-sdk`, and `@future-agi/omega-memory`: `defineHarness`, `SubagentSupervisor`, Mailbox leases, `runVerifiedTaskTree`, `RuntimeToolForge`, `createMemoryWriteGate()`, `DreamingEngine`, and OTLP (`fiExport=200`). | [`/telemetry`](https://night-proof.vercel.app/telemetry), [`docs/omega-map.md`](docs/omega-map.md), `omega.agent.json` |
| **Both Tools Together (20 pts — Tie-Break)** | Omega dispatches headless Tirion in isolated worktrees as a formal worker, feeds SonarQube & CI failures back via `--resume`, and blocks promotion unless an independent-lineage gate passes SonarCloud's live Quality Gate. | `packages/proof-kernel/src/gatekeeper.ts`, [`/surgery`](https://night-proof.vercel.app/surgery) |
| **Would a real team leave it running? (20 pts)** | Strictly zero auto-merges; deterministic VEX silence proof before tokens spend; hard dollar cap (`$0.0066` spent vs `$8.00` ceiling); `SIGKILL` survival; red-team prompt-injection defense; honest quarantine. | `TESTING.md`, `docs/security.md`, [`/approvals`](https://night-proof.vercel.app/approvals) |
| **Unattended Log + Pull-the-Plug + Handover Bonus** | Sealed `runs/` logs (`1,026` events, `8.22h` uninterrupted Dec 20 VM log, `npm run night:verify`), seeded `judge-kill.sh`, 07:00 AM funnel, 45s Gemini TTS briefing, 4-panel SVG comic, and 1-click Wait Node sign-off. | `runs/SHA256SUMS`, `npm run test:pull-the-plug`, [`/handover`](https://night-proof.vercel.app/handover) |

---

## Run it in 2 minutes

> For full step-by-step evaluation from zero install to live fault injection, see [`TESTING.md`](TESTING.md).

**Prerequisites:** Node.js `>= 22.15.0` (built-in `node:sqlite`), Git. API keys (`.env.example`) are optional for local verification and snapshot UI replay.

```bash
git clone https://github.com/devprashant19/NightProof.git
cd NightProof
npm install
npm run build
npm run judge:verify
```

**Everyday commands** (with `.env` keys copied from `.env.example` where remote feeds or LLMs are queried):

```bash
npm run test:pull-the-plug            # Fires real SIGKILL mid-Stage-3 and verifies WAL recovery
bash scripts/judge-kill.sh --seed 12  # Seeded offline pull-the-plug (--live --repo <owner/name> supported)
npm run test:chaos-soak               # Seeded 20-kill SIGKILL matrix across before/during/after windows
npm run test:chaos-control            # Negative control (--without-reconcile) proving duplicate detection
npm run scan:targets                  # Scans repos against live OSV.dev + ts-morph AST
npm run shift:run                     # Executes one full overnight cycle + handover generation
npm run dev:api                       # Starts Fastify API (:4000)
npm run dev:web                       # Starts Next.js Mission Control (:3000)
```

---

## Prove it rather than read about it

Run the two core verification checks first to inspect live Tirion skills/hooks, hash-chain proof receipts, and `kill -9` survival locally:

```bash
npm run judge:verify
npm run verify:ledger
```

Measured output from `npm run judge:verify` and `npm run verify:ledger` on this repository:

```json
{
  "verdict": "PASS",
  "checks": {
    "tirionSkills": { "exitCode": 0, "output": "4 ok, 0 warned, 0 errored, 4 total" },
    "tirionHooks": { "exitCode": 0, "output": "+ ok hooks handlers=3" },
    "proofLedger": { "valid": true, "totalEntries": 12, "reason": "Verified 12 hash-chained Omega Proof Receipts" }
  }
}
```

---

## What it looks like

Screenshots captured directly from the live Vercel deployment (`https://night-proof.vercel.app`) backed by `https://34.67.249.73.sslip.io` telemetry:

[![NightProof WebGL story hero showing Sonar Tirion, Future AGI Omega, 6/6 Sonar checks OK, 894 events, and 387,557 CVEs scored](docs/evidence/ui/overview.jpg)](https://night-proof.vercel.app)

| View & Live Link | Visual Evidence |
| :--- | :--- |
| [**Command Center (`/command`)**](https://night-proof.vercel.app/command) — Live SSE/VM telemetry, Benchmark Scorecard, and **Load-Bearing Sponsor Unplug Test** where detaching Omega, Tirion, or SonarQube fails closed. | [![NightProof Command Center showing live API banner, benchmark metrics, and 3-column sponsor unplug test](docs/evidence/ui/command.jpg)](https://night-proof.vercel.app/command) |
| [**Morning Handover (`/handover`)**](https://night-proof.vercel.app/handover) — `60 -> 25 -> 35 -> 6` alert reduction funnel, 45s radio briefing audio, Draft PR impact diff toggles, and 4-panel SVG telemetry comic. | [![Morning Engineering Handover showing VEX noise reduction funnel and audio briefing](docs/evidence/ui/handover.jpg)](https://night-proof.vercel.app/handover) |
| [**AST Reachability (`/reachability`)**](https://night-proof.vercel.app/reachability) — Interactive `ts-morph` entrypoint topology, `strictAbstention` branch, VEX 1.6 drawer, and downloadable SARIF/VEX bundles. | [![CVE Reachability Explorer with optical VEX prism diagram filtering advisories](docs/evidence/ui/reachability.jpg)](https://night-proof.vercel.app/reachability) |
| [**ONNX ML Triage (`/ml`)**](https://night-proof.vercel.app/ml) — Real Big-Data LightGBM calibration (`0.9699` ROC-AUC on `155,411` held-out 2025-2026 CVEs) and per-CVE feature attributions. | [![ONNX ML calibration dashboard displaying 0.9699 ROC-AUC and reliability curve](docs/evidence/ui/ml.jpg)](https://night-proof.vercel.app/ml) |
| [**Crash Resilience (`/resilience`)**](https://night-proof.vercel.app/resilience) — `kill -9` WAL atomic recovery sawtooth chart, orphaned worktree reclaim timeline, and live `Inspect Last SIGKILL Trace`. | [![Crash Recovery page showing SQLite WAL atomic recovery sawtooth and zero Stage-1 repeats](docs/evidence/ui/resilience.jpg)](https://night-proof.vercel.app/resilience) |

---

## Why Tirion + Omega are load-bearing

Standard AI autofix bots couple a single model to raw scanner output and hope tests stay green. In NightProof, **Future AGI Omega** and **Sonar Tirion** + **SonarQube Cloud** split execution across strict process, worktree, and model-lineage boundaries:

1. **Triage (`STAGE_1_MAPPED` -> `ReachabilityScout`):** `packages/reachability/src/advisories.ts` queries OSV.dev Batch API and GHSA, scores EPSS/KEV/breakage via native `onnxruntime-node` (`packages/core/src/ml-inference.ts`), and traces static AST import paths via `ts-morph` (`packages/reachability/src/ast-tracer.ts`). Unreachable paths terminate cleanly in `CycloneDX VEX 1.6` (`packages/reachability/src/vex-exporter.ts`). Dynamic imports abstain (`INDETERMINATE_ESCALATE`) and enter Omega `SocietyDebate` (`packages/agents/src/society-debate.ts`).
2. **Locked Reproduction (`STAGE_2_REPRO_RED` -> `ReproArchitect`):** `packages/agents/src/repro-architect.ts` checks out `.worktrees/job-*`, authors a deterministic failing reproduction test, and stores SHA-256 assertion hashes (`repro_hash`) into SQLite WAL.
3. **Sandboxed Surgery (`STAGE_3_TIRION_PATCHED` -> `TirionSurgeon`):** Omega's `SubagentSupervisor` dispatches headless `tirion --format result-json` (`packages/agents/src/tirion-surgeon.ts`), recording `tirion_session_id` for `kill -9 --resume` continuation. `.tirion/hooks.json` enforces `PreToolUse` and `PostToolUse` exit-code `2` blocks if test files or `.env` paths are touched. High-risk upgrades (`recommendTaskTree = true`) automatically fan out via `runVerifiedTaskTree` (`packages/agents/src/verified-task-tree.ts`) and `RuntimeToolForge` (`packages/agents/src/tool-forge.ts`).
4. **Independent Quality Gate (`STAGE_4_GATE_VERIFIED` -> `GatekeeperVerifier`):** `packages/proof-kernel/src/gatekeeper.ts` recomputes `repro_hash`, validates SonarQube Cloud Quality Gate (`status === "OK"`), checks remote CI via `tirion pr watch` (`packages/proof-kernel/src/ci-watcher.ts`), and runs distinct-lineage verification (`ProducerLineageConflictError` rejects any matching coder lineage).
5. **Morning Approval or Quarantine (`STAGE_5A_PR_WAITING` / `STAGE_5B_QUARANTINED`):** Passing branches emit chained `opr-*` Proof Receipts (`packages/proof-kernel/src/kernel.ts`) and pause at Recipe 35 Wait Nodes (`packages/proof-kernel/src/approvals.ts`). Failed checks execute atomic Saga quarantine (`Honest Hall of Shame`).

**If you unplug any organizer tool:**
- **Unplug Omega:** No SQLite WAL leases, no `defineHarness` disk checkpoints, no `SocietyDebate`, no `producer-lineage-conflict` guard, and no durable Wait Node queue.
- **Unplug Tirion CLI:** Stage 3 AST migration surgery, `.tirion/hooks.json` enforcement, `--resume` recovery, and 41-strategy token trimming halt immediately.
- **Unplug SonarQube Cloud:** Stage 4 refuses to mint `opr-*` promotion receipts (`sonarGate !== "OK"`), blocking all Draft PR output.

---

## Architecture

```mermaid
flowchart TD
  A["ShiftCommander (Omega WAL + Leases)"] --> B["ReachabilityScout (OSV + ONNX + ts-morph)"]
  B -->|"Infinite Hop"| C["CycloneDX VEX 1.6 Silence"]
  B -->|"Dynamic Path"| D["Omega Society Debate"]
  D --> E["ReproArchitect (Git Worktree + SHA-256 Lock)"]
  B -->|"Reachable"| E
  E --> F["TirionSurgeon (Tirion CLI + Hooks + Vortex)"]
  F -->|"SIGKILL / Restart"| A
  F --> G["GatekeeperVerifier (SonarCloud + Distinct Lineage)"]
  G -->|"OK + opr-* Receipt"| H["Recipe 35 Wait Node (07:00 AM Handover)"]
  G -->|"Blocked"| I["Recipe 42 Saga Quarantine"]
```

**Core architectural tradeoff:** NightProof persists runtime FSM state in embedded SQLite WAL (`node:sqlite`, `PRAGMA synchronous=FULL`) rather than an external Redis/RabbitMQ broker. The cost is that concurrent multi-node scaling (`packages/agents/src/tenant-cluster.ts`) uses SQLite tenant lease fencing on a shared volume rather than cross-datacenter pub/sub; the gain is zero broker crash states and deterministic single-host `kill -9` recovery. See [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`docs/decisions.md`](docs/decisions.md).

---

## What is verified, and what is not

**Verified by running on the current repository and live GCP VM (`ee8301f`):**

| Check | Measured Outcome | Command or Link |
| :--- | :--- | :--- |
| TypeScript strict compilation | Passed across all 7 packages (`exit 0`) | `npm run typecheck` |
| Automated unit & view suite | `54` test files passed, `92` tests passed (`94.48%` V8 statement coverage) | `npm test` |
| Production Next.js build | 16/16 routes built with bundled `@fontsource/*` fonts | `npm run build` |
| GitHub Actions CI (`main`) | Build, run-logs, native `omega validate`, V8 coverage, and SonarCloud scan | [`sonar.yml`](.github/workflows/sonar.yml) |
| SonarCloud Quality Gate (Public) | `OK` (Reliability `1`, Security `1`, Coverage `90.0%` overall / `91.6%` new-code, Duplication `0.0%`, `0` open issues) | [SonarCloud Project](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof) |
| Unattended overnight runs (sealed) | `993` JSONL events (`8.22h` continuous Dec 20 daemon + `3.70h` Dec 21 live `fiExport=200`, `SHA256SUMS` valid) | [`runs/night-shift-2026-12-20.jsonl`](runs/night-shift-2026-12-20.jsonl) · `npm run night:verify` |
| `SIGKILL` recovery & chaos soak | `0` repeated Stage 1 scans; `20`-kill chaos matrix (`0` repeated, `0` lost) vs `--without-reconcile` (`4` duplicates) | [`JUDGES.md`](JUDGES.md), [`results/chaos.csv`](results/chaos.csv) |
| Adversarial cheat-patch guards | `12/12` fixtures enforced inside `GatekeeperVerifier` (`it.skip`, `expect(true).toBe(true)`, assertion delete, config/sonar edits) | `npm run test:cheat-guards` |
| 3-Arm Empirical Ablation | `Arm-C` (`41.7%` VEX silence, `11/11` cheats blocked, `0` SIGKILL dupes, `$0.0048`) vs `Arm-A/B` | `npm run bench:real` · [`results/bench-ablation.csv`](results/bench-ablation.csv) |
| Future AGI OTLP cloud tracing | `FutureAgiTraceExporter` (`X-Api-Key` + `X-Secret-Key`) exported live spans with HTTP `200` | `packages/core/src/otel.ts` |
| Ledger & side-effect verification | Verified `12` hash-chained `opr-*` entries + `SIGKILL` idempotent PR replay | `npm run verify:ledger` |
| Run log & OTel audit | Verified `993` committed JSONL events with zero `OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT` errors & `0` disordered timestamps | `npm run check:run-logs` · `npm run night:verify` |
| Live GitHub Draft PRs | Published `7` live Draft PRs across all `3` existing target repos via `SideEffectGateway` | [`express-typescript-starter#1`](https://github.com/devprashant19/express-typescript-starter/pull/1), [`#2`](https://github.com/devprashant19/express-typescript-starter/pull/2), [`#3`](https://github.com/devprashant19/express-typescript-starter/pull/3), [`#4`](https://github.com/devprashant19/express-typescript-starter/pull/4), [`fastify-typescript#1`](https://github.com/devprashant19/fastify-typescript/pull/1), [`lyricstify#1`](https://github.com/devprashant19/lyricstify/pull/1), [`#2`](https://github.com/devprashant19/lyricstify/pull/2) |
| 8-Layer security & soak suite | Unit, integration, Omega specs, Tirion, red-team, multi-node passed | `npm run test:redteam` & `npm run test:multinode` |

**What is not verified, and what would verify it:**

1. **Final 3-minute submission video & WeMakeDevs feedback form:** Pending recording of the live pull-the-plug walkthrough and submission form completion prior to deadline.
2. **Linux `bubblewrap` namespaces on Windows hosts & Vortex org flag:** OS namespace sandboxing (`deploy/nightproof-worker.service`) runs on Ubuntu Linux, and `tirion vortex setup` reports Vortex disabled at the `"devprashant19"` organization level; Windows dev workstations enforce `.tirion/hooks.json` + NFKC prompt-injection scanning (`packages/core/src/injection-guard.ts`) while SonarCloud CI enforces the remote gate.
3. **Removed 404 target (`devprashant19/leetcode-clone-youtube`):** Originally scanned as a 4th test repository (`20` mapped advisories, `2` local worktrees) before `git ls-remote` returned `Repository not found`; pruned from active targets so `6` of `6` waiting approval gates resolve to live GitHub Draft PRs (`100%` clickable). See [`docs/deviations.md`](docs/deviations.md).

---

## Data on disk & repository layout

```text
NightProof/
├── packages/
│   ├── core/          # SQLite WAL, atomic JSON, SharedSpendLedger, Firewall, ONNX, OTLP, Omega Memory
│   ├── reachability/  # Live OSV.dev + GHSA fetcher, ts-morph tracer, CycloneDX VEX 1.6 writer
│   ├── agents/        # ShiftCommander, ReproArchitect, TirionSurgeon, VerifiedTaskTree, ToolForge, Cluster
│   ├── proof-kernel/  # GatekeeperVerifier, opr-* hash ledger, Recipe 35 Wait Nodes, CI watcher
│   ├── handover/      # 07:00 AM report builder, 4-panel SVG comic, Gemini TTS wav generator
│   ├── api/           # Fastify REST + SSE server (/api/judge/verify, /api/ml, /api/telemetry/spans)
│   └── web/           # Next.js 15 WebGL Story (/) + 11-route Mission Control + static /snapshot/
├── .tirion/           # config.toml, hooks.json (exit 2 locks), 4 skills, pre-filtered automations
├── .gitar/            # Automated PR review crew & invariant rules (no gate weakening, no test edits)
├── ml/                # Datasets manifest + train_priority_model.py + train_breakage_model.py + ONNX weights
├── deploy/            # Caddyfile, non-root Dockerfile.api, nightproof-worker.service (systemd + bwrap)
├── runs/              # 661-event overnight log, signed CycloneDX VEX files, 12-entry proof ledger
├── scripts/           # verify-all.mjs, judge-verify.mjs, pull-the-plug-drill.mjs, redteam-suite.ts
└── docs/              # Reference documentation index & UI verification captures
```

---

## Built with & documentation

NightProof is built with TypeScript (Node 22 built-in `node:sqlite`), Next.js 15, Three.js / WebGL, GSAP + Lenis, Fastify, `ts-morph`, `onnxruntime-node`, LightGBM, **Future AGI Omega** (`@future-agi/omega`, `omega-core`, `omega-memory`, `omega-sdk`), and **Sonar Tirion + SonarQube Cloud**.

| If you are | Read next |
| :--- | :--- |
| Evaluating for hackathon judging | [`TESTING.md`](TESTING.md) |
| Inspecting architecture & diagrams | [`ARCHITECTURE.md`](ARCHITECTURE.md), [`docs/decisions.md`](docs/decisions.md), & [`docs/build-journal.md`](docs/build-journal.md) |
| Changing code or running as an agent | [`AGENTS.md`](AGENTS.md), [`docs/development.md`](docs/development.md), & [`docs/deviations.md`](docs/deviations.md) |
| Deploying or configuring environment vars | [`docs/deployment.md`](docs/deployment.md), [`docs/environment.md`](docs/environment.md), [`docs/api.md`](docs/api.md) |
| Auditing security & UI design | [`docs/security.md`](docs/security.md), [`docs/ui.md`](docs/ui.md), [`docs/README.md`](docs/README.md) |

## License

MIT License — see [`LICENSE`](LICENSE).
