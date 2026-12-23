# NightProof

> **NightProof spends the night proving which vulnerabilities matter, fixing the ones it can, and leaving developers verified pull requests and an honest report by morning.**

*Built with **Sonar Tirion** + **SonarQube Cloud** · Run on **Future AGI Omega***

[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=devprashant19_NightProof&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
[![Coverage](https://img.shields.io/badge/Sonar_coverage-90.3%25_overall_/_90.8%25_new-16a34a)](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
[![ONNX Corpus](https://img.shields.io/badge/ONNX_holdout_AUC-0.9699-0ea5e9)](#what-is-verified-and-what-is-not)
[![Unattended Shift](https://img.shields.io/badge/unattended_log-1094_events_/_6h22m_seq-16a34a)](runs/night-shift-2026-12-20.jsonl)
[![License: MIT](https://img.shields.io/badge/license-MIT-64748b)](LICENSE)

- **Live console (Vercel + GCP VM live telemetry):** [night-proof.vercel.app](https://night-proof.vercel.app)
- **Live judge verification endpoint:** [night-proof.vercel.app/api/judge/verify](https://night-proof.vercel.app/api/judge/verify) · [34.67.249.73.sslip.io/api/judge/verify](https://34.67.249.73.sslip.io/api/judge/verify)
- **SonarQube Cloud project:** [sonarcloud.io/summary/new_code?id=devprashant19_NightProof](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
- **Sealed overnight run logs (`1,094` events, `SHA256SUMS`):** [`runs/night-shift-2026-12-20.jsonl`](runs/night-shift-2026-12-20.jsonl) · [`runs/night-shift-2026-12-21.jsonl`](runs/night-shift-2026-12-21.jsonl) · [`runs/SHA256SUMS`](runs/SHA256SUMS)
- **Sponsor evidence & Omega map:** [`docs/EVIDENCE.md`](docs/EVIDENCE.md) · [`docs/omega-map.md`](docs/omega-map.md) · [`docs/tirion-runs.md`](docs/tirion-runs.md)
- **Demo video (< 3 min · 2:28):** [youtu.be/q8OAeOIBFag](https://youtu.be/q8OAeOIBFag) · **Full walkthrough (6:41):** [youtu.be/DFEhEBZSy24](https://youtu.be/DFEhEBZSy24) · **Team:** JustCode (`@devprashant19`)
- **Social posts (`#NightShift`):** [X Post](https://x.com/devprashant19/status/2135726834918777208) · [LinkedIn Post](https://lnkd.in/p/gprsyCi8)

## Inspect the evidence

**[Submission guide](SUBMISSION.md)** · The demo uses December 21 alert counts. Live totals change as later runs accumulate. The animated terminal at 1:11 illustrates a controlled recovery drill. [Inspect the actual CI run](https://github.com/devprashant19/NightProof/actions/runs/51136072626/job/157919162789).

[Offline check](JUDGES.md) · [Trace a draft PR](docs/SPONSOR-EVIDENCE.md) · [Reproduce the benchmark](docs/RELIABILITY.md) · [Recording guide](docs/DEMO-RUNBOOK.md)

The [December 20 audit sequence](judging/evidence.json) spans 6h 22m. The [December 21 handover](https://github.com/devprashant19/NightProof/blob/e0f46a92197b8c82c7d1ff0d87441ed2b4be03f1/packages/web/public/snapshot/handover.json) lists three drafts and one quarantine. The 41 of 60 suppression count describes classifier decisions. The 17-case diagnostic suite found all nine positives, escalated three unknowns and raised two false alarms.

**Jump to:** [For judges (`JUDGES.md`)](JUDGES.md) · [Run it](#run-it-in-2-minutes) · [What it looks like](#what-it-looks-like) · [Why Tirion + Omega](#why-tirion--omega-are-load-bearing) · [Architecture](#architecture) · [What is verified](#what-is-verified-and-what-is-not) · [Docs](docs/README.md) · [Testing guide](TESTING.md)

> **Start here**
>
> - **The problem:** In the demo’s opening scenario, dependency bots open 80 pull requests at 2:00 AM without checking whether your application ever imports the vulnerable symbol. Blind LLM autofixers either burn overnight tokens chasing unreachable packages or rewrite failing assertions to report a false green build.
> - **What NightProof does:** Omega schedules overnight reviews. Static analysis classifies dependency alerts and ONNX models prioritize work. Tirion proposes changes in isolated Git worktrees. The current verifier checks test integrity, independent review and the proposed revision’s SonarQube gate before handing drafts to a human. [Compare the recorded results with the current checks](docs/VIDEO-EVIDENCE.md).
> - **What it is not:** A self-merging dependency bot. Zero patches push directly to `main`; every verified branch stops at an Omega Recipe 35 Wait Node.
> - **Evidence:** The [sealed index](judging/evidence.json) covers 1,094 events across four logs. The [ledger](runs/evidence/ledger.json) contains 14 receipts across seven jobs. The recorded handover shows three drafts and a Fastify upgrade held for TypeScript error TS2769.

**If you have 60 seconds:**

1. Open [night-proof.vercel.app](https://night-proof.vercel.app) (hero telemetry synced from the live GCP worker VM).
2. Open [`/command`](https://night-proof.vercel.app/command) and click **Test Unplug Impact** under Omega, Tirion, and SonarQube Cloud to inspect the fail-closed halts.
3. Open [`/handover`](https://night-proof.vercel.app/handover) (07:00 AM funnel, [briefing audio with fallback chime](docs/VIDEO-EVIDENCE.md#morning-handover), and 4-panel SVG telemetry comic).
4. Or verify locally in one command: `npm run judge:verify`.

**At a glance**

| The result | The work behind it | How you can check it |
| :--- | :--- | :--- |
| **41 of 60** real CVE alerts silenced (`68.3%`) via VEX 1.6 | Static `ts-morph` call-graph tracing across 3 live repos plus `strictAbstention` for `eval()` / dynamic imports | [Reachability Explorer](https://night-proof.vercel.app/reachability) or [`runs/vex/`](runs/vex/devprashant19_fastify-typescript-shift-2026-12-21.cdx.json) |
| **3 coalesced Draft PRs** + **1 honest `fastify@5` quarantine** | Distinct-lineage `GatekeeperVerifier` validates `npm` tarballs & `tsc --noEmit` (`TS2769` halted) + `14` `opr-*` proofs | [`/handover`](https://night-proof.vercel.app/handover) & [`/proofs`](https://night-proof.vercel.app/proofs) |
| **0 repeated Stage 1 scans** across `kill -9` termination | Real bare-remote worktree crash drill (`pull-the-plug-drill.mjs`) resumes Stage 2->5A into one local Git branch + receipts + 0 leaks | [`/resilience`](https://night-proof.vercel.app/resilience) or `npm run test:pull-the-plug` |
| **1,094 sealed events** (**6h 22m** continuous cycles 1-20 sequence) | `nightproof-worker.service` spanning `8h 13m` on Dec 20 (`maxGap 26m 35s`; `13` `fiExport=200`, `7` `fiExport=offline`, `5` omitted) | [`runs/night-shift-2026-12-20.jsonl`](runs/night-shift-2026-12-20.jsonl) · [`docs/omega-map.md`](docs/omega-map.md) |
| **ONNX `0.969918` ROC-AUC** + **5-Repo & 3-Arm Ablation** | LightGBM + Isotonic calibration on `387,557` CVEs; `Arm-C` (`68.3%` VEX cut, `11/11` cheats blocked) + [`results/bench-repos.csv`](results/bench-repos.csv) | [`/ml`](https://night-proof.vercel.app/ml) · [`results/bench-ablation.csv`](results/bench-ablation.csv) |
| **6 of 6** SonarCloud new-code conditions **OK** (`90.3%` overall / `90.8%` new-code coverage) | Unmodified Quality Gate enforced on CI across Node 22 & 24 LTS (`0` issues, `S4036`, `S9383` clean) | [SonarCloud Project](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof) · [`docs/EVIDENCE.md`](docs/EVIDENCE.md) |

---

## For judges

Built by Team **JustCode** (`@devprashant19`) for the **WeMakeDevs Night Shift Hackathon** (sponsored by **Sonar** and **Future AGI**). **Sonar Tirion**, **SonarQube Cloud**, and **Future AGI Omega** are load-bearing core dependencies: unplugging any one halts pipeline promotion cleanly rather than degrading into mocked approvals.

| Criterion | How NightProof satisfies it | Where to inspect |
| :--- | :--- | :--- |
| **Tirion & SonarQube (25 pts)** | Written iteratively across PRs with `.tirion/hooks.json` (`exit 2`), 4 validated `.tirion/skills/`, headless `tirion --format result-json --resume`, `tirion pr watch`, 41 listed strategies (`23.56%` estimated input tokens saved on `shift-2026-12-21`), `12/12` checks (11 blocked, one allowed), and unmodified SonarCloud Gate `OK`. | [Command Unplug Test](https://night-proof.vercel.app/command), [`docs/EVIDENCE.md`](docs/EVIDENCE.md), [`docs/tirion-runs.md`](docs/tirion-runs.md) |
| **Future AGI Omega (25 pts)** | Uses `@future-agi/omega-core`, `@future-agi/omega-sdk`, and `@future-agi/omega-memory`: `defineHarness`, `SubagentSupervisor`, Mailbox leases, `runVerifiedTaskTree`, `RuntimeToolForge`, `createMemoryWriteGate()`, `DreamingEngine`, and OTLP (`fiExport=200`). | [`/telemetry`](https://night-proof.vercel.app/telemetry), [`docs/omega-map.md`](docs/omega-map.md), `omega.agent.json` |
| **Both Tools Together (20 pts — Tie-Break)** | Omega dispatches headless Tirion in isolated worktrees as a formal worker, feeds SonarQube & CI failures back via `--resume`, and blocks promotion unless an independent-lineage gate passes SonarCloud's live Quality Gate. | `packages/proof-kernel/src/gatekeeper.ts`, [`/surgery`](https://night-proof.vercel.app/surgery) |
| **Would a real team leave it running? (20 pts)** | Strictly zero auto-merges; deterministic VEX silence proof before tokens spend; hard dollar cap (`$0.0066` spent vs `$8.00` ceiling); `SIGKILL` survival; red-team prompt-injection defense; honest quarantine. | `TESTING.md`, `docs/security.md`, [`/approvals`](https://night-proof.vercel.app/approvals) |
| **Unattended Log + Pull-the-Plug + Handover Bonus** | Sealed `runs/` logs (`1,094` events, `8h 13m` Dec 20 span w/ `6h 22m` uninterrupted sequence, `npm run night:verify`), seeded `judge-kill.sh`, 07:00 AM funnel, [briefing audio with fallback chime](docs/VIDEO-EVIDENCE.md#morning-handover), 4-panel SVG comic, and 1-click Wait Node sign-off. | `runs/SHA256SUMS`, `npm run test:pull-the-plug`, [`/handover`](https://night-proof.vercel.app/handover) |

---

## Run it in 2 minutes

> For full step-by-step evaluation from zero install to live fault injection, see [`TESTING.md`](TESTING.md).

**Prerequisites:** Node.js `>= 22.15.0` (built-in `node:sqlite`), Git. API keys (`.env.example`) are optional for local verification and snapshot UI replay.

```bash
git clone https://github.com/devprashant19/NightProof.git
cd NightProof
npm install
tirion hooks list  # Inspect each command and its script before granting trust
tirion hooks trust REVIEWED_HOOK_ID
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

`npm run judge:verify` evaluates four explicit states (`PASS`, `DEGRADED`, `FAIL`, `UNVERIFIED`), verifying installed binaries, active trusted hooks (`tirion hooks list`), LF + raw byte `SHA256SUMS`, and ledger receipts without silently green-washing missing components:

```json
{
  "verdict": "PASS | DEGRADED | FAIL | UNVERIFIED",
  "checks": {
    "tirionSkills": { "exitCode": 0, "output": "4 ok, 0 warned, 0 errored, 4 total" },
    "tirionHooks": { "exitCode": 0, "output": "warnings=0, failures=0, untrustedCount=0" },
    "proofLedger": { "valid": true, "totalEntries": 14, "reason": "Verified 14 hash-chained Omega Proof Receipts" }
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
| [**Morning Handover (`/handover`)**](https://night-proof.vercel.app/handover) — `116 alerts / 71 classified unreachable / 45 remaining / 3 drafts (December 23)` alert reduction funnel, [briefing audio with fallback chime](docs/VIDEO-EVIDENCE.md#morning-handover), Draft PR impact diff toggles, and 4-panel SVG telemetry comic. | [![Morning Engineering Handover showing VEX noise reduction funnel and audio briefing](docs/evidence/ui/handover.jpg)](https://night-proof.vercel.app/handover) |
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

**Verified on the current repository and live GCP VM:**

| Check | Measured Outcome | Command or Link |
| :--- | :--- | :--- |
| TypeScript strict compilation | Passed across all 7 packages (`exit 0`) | `npm run typecheck` |
| Automated unit & view suite | Vitest suite (`61` files, `119` tests, `90.8%` SonarCloud new-code coverage) including labeled ground-truth AST reachability validation | `npm test` |
| Production Next.js build | 16/16 routes built with bundled `@fontsource/*` fonts + `/api/*` proxy rewrites | `npm run build` |
| GitHub Actions CI (`main`) | Build, run-logs, native `omega validate`, V8 coverage, and SonarCloud scan across Node 22 & 24 | [`sonar.yml`](.github/workflows/sonar.yml) |
| SonarCloud Quality Gate (Public) | `OK` (`6/6` conditions, `90.3%` overall / `90.8%` new-code coverage, `0.1%` duplication, `0` bugs/vulnerabilities/smells) | [SonarCloud Project](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof) |
| Unattended overnight runs (sealed) | `1,094` JSONL events (`8h 13m` Dec 20 total / `6h 22m` uninterrupted sequence; LF-normalized `SHA256SUMS` portable via `.gitattributes`) | [`runs/night-shift-2026-12-20.jsonl`](runs/night-shift-2026-12-20.jsonl) · `npm run night:verify` |
| `SIGKILL` recovery & chaos soak | End-to-end bare-remote drill crashes mid-Stage-3 and resumes into 1 PR branch + 2 receipts + 0 repeated Stage 1 scans | `npm run test:pull-the-plug` · [`results/chaos.csv`](results/chaos.csv) |
| Adversarial cheat-patch guards | `12/12` fixtures enforced inside fail-closed `GatekeeperVerifier` (strict `sonarGate === 'OK'`, explicit `VERDICT: APPROVE`, completed Tirion session) | `npm run test:cheat-guards` |
| Three-arm comparison with modeled baselines and a separate five-repo scan | `Arm-C` (`68.3%` VEX silence, `11/11` cheats blocked, `0` SIGKILL dupes, `$0.0066`) + [`results/bench-repos.csv`](results/bench-repos.csv) | `npm run bench:real` · [`results/bench-ablation.csv`](results/bench-ablation.csv) |
| Future AGI OTLP cloud tracing | Live `fiExport=200` confirmed on VM cycles; Dec 20 run transparently records `13` `fiExport=200`, `7` `fiExport=offline`, `5` omitted | `packages/core/src/otel.ts` |
| Ledger verification | 14 hash-chained entries across seven jobs. Metadata varies by receipt generation. | `npm run verify:ledger` |
| Live GitHub Draft PRs & Quarantine | **3 open coalesced Draft PRs** (`express#5` class-validator, `express#6` body-parser, `lyricstify#3` axios) + **1 honest `fastify` quarantine** (`TS2769`) | [`express-typescript-starter#5`](https://github.com/devprashant19/express-typescript-starter/pull/5), [`#6`](https://github.com/devprashant19/express-typescript-starter/pull/6), [`lyricstify#3`](https://github.com/devprashant19/lyricstify/pull/3) |
| 8-Layer security & soak suite | Unit, integration, Omega specs, Tirion, red-team, multi-node passed | `npm run test:redteam` & `npm run test:multinode` |

**What is not verified, and honest engineering limits:**

1. **WeMakeDevs feedback & submission form:** Both demo videos are published ([2:28 submission demo](https://youtu.be/q8OAeOIBFag) & [6:41 deep dive](https://youtu.be/DFEhEBZSy24)); the submitted form includes both sponsor feedback sections.
2. **External Production Org Diversity & VEX Precision Ceiling:** Target repositories (`express-typescript-starter`, `fastify-typescript`, `lyricstify`) are self-owned TypeScript repositories under `devprashant19` rather than multi-language external orgs; the `41/60` real-target unreachable VEX classifications rely on static `ts-morph` rules verified against our 7-case labeled unit corpus rather than external manual triage across third-party repos.
3. **Target Repo SonarCloud Binding & Fail-Closed Quarantine:** `devprashant19_NightProof` passes SonarCloud live, while separate target repos without an active SonarCloud project (`devprashant19_express-typescript-starter`, etc.) resolve to `NONE` unless configured via `SONAR_TARGET_PROJECTS_JSON`—and `GatekeeperVerifier` now strictly fails closed whenever `sonar.status !== 'OK'`, `tirionCompleted === false`, or reviewer output is `'UNRESOLVED'`.
4. **Linux `bubblewrap` namespaces on Windows hosts & Hook Trust:** OS namespace sandboxing (`deploy/nightproof-worker.service`) runs on Ubuntu Linux; after cloning or modifying `.tirion/hooks.json`, run `tirion hooks trust` so all 3 hooks remain active.
5. **Removed 404 target (`devprashant19/leetcode-clone-youtube`):** Pruned from live remote PR targets after `git ls-remote` returned `Repository not found` (retained only in lockfile-only `bench-repos.csv` scan). See [`docs/deviations.md`](docs/deviations.md).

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
├── runs/              # 1,094-event overnight logs, SHA-256-checksummed CycloneDX VEX files, 14-entry proof ledger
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
