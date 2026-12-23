# For Judges — NightProof Verification Guide

> **Team JustCode (`@devprashant19`)** · [3-Min Demo (`2:28`)](https://youtu.be/q8OAeOIBFag) · [7-Min Architecture Walkthrough (`6:41`)](https://youtu.be/DFEhEBZSy24) · [Live Console](https://night-proof.vercel.app) · [X Post](https://x.com/devprashant19/status/2135726834918777208) · [LinkedIn Post](https://lnkd.in/p/gprsyCi8)

**[Submission guide](SUBMISSION.md)** · The demo uses December 21 alert counts. Live totals change as later runs accumulate. The animated terminal at 1:11 illustrates a controlled recovery drill. [Inspect the actual CI run](https://github.com/devprashant19/NightProof/actions/runs/51136072626/job/157919162789).

## Three ways to inspect NightProof

**Historical evidence.** Use Node 22.18+ and Git in a clean checkout. Install and build once, then inspect without sponsor credentials.

```bash
npm ci
npm run build
node judging/check.mjs
node --test judging/evaluation.test.mjs
```

The [index](judging/evidence.json) covers sealed log files and the ledger. The inspector also runs the [benign benchmark](judging/evaluation.mjs). An artifact consistency pass can coexist with classifier errors. The current diagnostic suite still flags two negative fixtures. See [known limits](docs/RELIABILITY.md). An outdated index fails comparison. After reviewing changed inputs, maintainers can run `node judging/check.mjs --generate` and inspect the diff before committing.

**Controlled recovery.** Run `npm run test:pull-the-plug` after building. Inspect the saved stage, first-stage count, recovered job, remote branch list and receipt IDs. Tirion, Git hosting and network dependencies are controlled locally.

**Operational readiness.** Run `npm run judge:verify` with configured tools, then compare the deployed service with [sponsor records](docs/SPONSOR-EVIDENCE.md). Hook trust is workspace-specific. Review changed handlers before enabling them. A present tool cannot prove a historical session ran.

| Criterion | Inspect |
|---|---|
| Tirion and SonarQube | [Session records](docs/tirion-runs.md) and [corrections](docs/SPONSOR-EVIDENCE.md) |
| Omega | [Call sites](docs/omega-map.md) and [historical audit sequences](judging/evidence.json) |
| Joint workflow | [Body-parser job and receipt IDs](docs/SPONSOR-EVIDENCE.md) |
| Team trust | [Recovery scope and benchmark failures](docs/RELIABILITY.md) |
| Demo | [3-min submission demo (`2:28`)](https://youtu.be/q8OAeOIBFag) · [7-min walkthrough (`6:41`)](https://youtu.be/DFEhEBZSy24) · [Recording plan](docs/DEMO-RUNBOOK.md) (feedback form pending final submit) |

---

## 1. Live Deployed Surfaces (Zero Setup)

- **WebGL Story & Mission Control Console:** [https://night-proof.vercel.app](https://night-proof.vercel.app)
- **Live GCP Worker Judge Endpoint:** [https://34.67.249.73.sslip.io/api/judge/verify](https://34.67.249.73.sslip.io/api/judge/verify)
- **Unmodified SonarCloud Quality Gate (`OK`, `0` open issues):** [https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
- **Live Verified Open Draft PRs (`3` real coalesced lockfile-verified PRs) + `1` Honest Quarantine (`fastify@4->5 TS2769`):**
  - `express-typescript-starter` [#5 (`class-validator@0.13.1 -> 0.14.0`)](https://github.com/devprashant19/express-typescript-starter/pull/5), [#6 (`body-parser@1.19.0 -> 1.20.6` coalescing 3 CVEs)](https://github.com/devprashant19/express-typescript-starter/pull/6)
  - `lyricstify` [#3 (`axios@1.6.8 -> 1.15.2` with 12 sibling advisories alongside the primary)](https://github.com/devprashant19/lyricstify/pull/3)
  - `fastify-typescript` (`CVE-2026-84504`, Fastify 4 to 5) was quarantined after `tsc --noEmit` failed at `src/main.ts(18,5)` with TS2769. [Compare the two Fastify versions and the grouped advisory counts](docs/VIDEO-EVIDENCE.md#package-details).

---

## 2. Pull the Plug & Multi-Kill Chaos Verification (Local, Zero API Keys)

Requires Node.js `>=22.15.0` and Git:

```bash
git clone https://github.com/devprashant19/NightProof.git
cd NightProof
npm ci
npm run build
bash scripts/judge-kill.sh --seed 12
npm run test:pull-the-plug
```

`scripts/judge-kill.sh` supports both deterministic offline stand-in runs (`--seed 12`, zero network/keys) and live target verification (`bash scripts/judge-kill.sh --live --repo <owner/name> [--cap 2.0] [--yes]`, requiring explicit confirmation when run interactively).

### Seeded 20-Kill Chaos Soak + Negative Control

NightProof exercises real child-process `SIGKILL` injections across `before`, `during` (after remote write, before local commit), and `after` crash windows using `scripts/chaos-soak.ts`:

```bash
npm run test:chaos-soak     # Writes results/chaos.csv (20 kills -> repeated=0, lost=0)
npm run test:chaos-control  # Negative control (--without-reconcile -> proves duplicates occur without SideEffectGateway)
```

- **Crash-Safe Result (`results/chaos.csv`, `--kills 20 --seed 7`):** `totalRepeated = 0`, `totalLost = 0`.
- **Negative Control (`results/chaos-control.csv`, `--kills 6 --seed 12 --without-reconcile`):** `totalRepeated = 4`, proving the chaos suite detects duplicate remote writes whenever `SideEffectGateway.reconcile()` is bypassed.

---

## 3. Sponsor, Sealed Logs, Cheat-Guards & Ablation Checks

```bash
npm run judge:verify     # Validates .tirion/skills, .tirion/hooks.json, run logs, & 12-entry opr-* hash ledger
npm run night:verify     # Verifies monotonic timestamps & SHA256SUMS over all 1,094 committed JSONL events
npm run test:cheat-guards # Proves 12/12 checks including one allowed patch and 11 adversarial fixtures (skip/only/tautology/sonar-edit) behave deterministically
npm run bench:real       # Recomputes 3-arm ablation (results/bench-ablation.csv) & 5-repo corpus (results/bench-repos.csv)
npm run verify:ledger    # Recomputes SHA-256 chain across runs/evidence/ledger.json
npm run check:run-logs   # Asserts 0 OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT violations
npm run test:redteam     # Prompt-injection & sandbox guard suite
```

See [`docs/omega-map.md`](docs/omega-map.md) for every `@future-agi/omega*` symbol (by exact file & line) and [`docs/EVIDENCE.md`](docs/EVIDENCE.md) for API-generated GitHub Check Runs across all PRs.

On the `Command Center` (`/command`), click **Test Unplug Impact** under **Future AGI Omega**, **Sonar Tirion**, or **SonarQube Cloud** to inspect modeled outcomes when any sponsor tool is removed.

---

## 4. Known Constraints (`docs/deviations.md`)

All environment constraints (Windows host Node `22.15.1` vs. Linux CI `@future-agi/omega` CLI `>=22.18`, SonarCloud Vortex org flag disabled while CI Quality Gate + headless `tirion --mode build --build-provider-profile` remain active) are documented candidly in [`docs/deviations.md`](docs/deviations.md).
