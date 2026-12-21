# For Judges — NightProof Verification Guide

Verify NightProof end-to-end in under 2 minutes without guessing: every claim below maps directly to runnable local checks, committed CI logs, and live HTTPS endpoints.

---

## 1. Live Deployed Surfaces (Zero Setup)

- **WebGL Story & Mission Control Console:** [https://night-proof.vercel.app](https://night-proof.vercel.app)
- **Live GCP Worker Judge Endpoint:** [https://34.67.249.73.sslip.io/api/judge/verify](https://34.67.249.73.sslip.io/api/judge/verify)
- **Unmodified SonarCloud Quality Gate (`OK`, `0` open issues):** [https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof](https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof)
- **Live Open GitHub Draft PRs (`6/6` real targets):**
  - `express-typescript-starter` [#1](https://github.com/devprashant19/express-typescript-starter/pull/1), [#2](https://github.com/devprashant19/express-typescript-starter/pull/2), [#3](https://github.com/devprashant19/express-typescript-starter/pull/3), [#4](https://github.com/devprashant19/express-typescript-starter/pull/4)
  - `fastify-typescript` [#1](https://github.com/devprashant19/fastify-typescript/pull/1)
  - `lyricstify` [#2](https://github.com/devprashant19/lyricstify/pull/2)

---

## 2. Pull the Plug & Multi-Kill Chaos Verification (Local, Zero API Keys)

Requires Node.js `>=22.15.0` and Git:

```bash
git clone https://github.com/devprashant19/NightProof.git
cd NightProof
npm install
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
npm run night:verify     # Verifies monotonic timestamps & SHA256SUMS over all 993 committed JSONL events
npm run test:cheat-guards # Proves 12/12 adversarial cheat-patch fixtures (skip/only/tautology/sonar-edit) behave deterministically
npm run bench:real       # Recomputes 3-arm empirical ablation (Arm-A vs B vs C) -> results/bench-ablation.csv
npm run verify:ledger    # Recomputes SHA-256 chain across runs/evidence/ledger.json
npm run check:run-logs   # Asserts 0 OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT violations
npm run test:redteam     # Prompt-injection & sandbox guard suite
```

See [`docs/omega-map.md`](docs/omega-map.md) for every `@future-agi/omega*` symbol (by exact file & line) and [`docs/EVIDENCE.md`](docs/EVIDENCE.md) for API-generated GitHub Check Runs across all PRs.

On the `Command Center` (`/command`), click **Test Unplug Impact** under **Future AGI Omega**, **Sonar Tirion**, or **SonarQube Cloud** to inspect the exact fail-closed runtime halts when any sponsor tool is removed.

---

## 4. Known Constraints (`docs/deviations.md`)

All environment constraints (Windows host Node `22.15.1` vs. Linux CI `@future-agi/omega` CLI `>=22.18`, SonarCloud Vortex org flag disabled while CI Quality Gate + headless `tirion --mode build --build-provider-profile` remain active) are documented candidly in [`docs/deviations.md`](docs/deviations.md).
