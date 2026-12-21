# NightProof Evidence: GitHub Check Runs & Live Target Draft PRs

Generated automatically on `2026-12-21T19:43:36.739Z` directly from the GitHub Check Runs API for [`devprashant19/NightProof`](https://github.com/devprashant19/NightProof) and its target repositories.

## 1. Repository Pull Requests & Quality Gate Checks

| PR | Scope | State | Commit | Observed GitHub & SonarCloud Check Runs |
| :--- | :--- | :--- | :--- | :--- |
| [#1](https://github.com/devprashant19/NightProof/pull/1) | feat: multi-kill SIGKILL chaos soak, Future AGI OTLP export & 84.2% test coverage | MERGED | `68b6210` | SonarCloud Code Analysis: success; SonarCloud Analysis: success |
| [#2](https://github.com/devprashant19/NightProof/pull/2) | feat(chaos): standalone scripts/judge-kill.sh with --seed & --live --repo | MERGED | `6e3c143` | SonarCloud Code Analysis: success; SonarCloud Analysis: success |
| [#3](https://github.com/devprashant19/NightProof/pull/3) | test(coverage): lift suite coverage to 93.73% across Next routes, DB, approvals, and saga paths | MERGED | `a6fbfa2` | SonarCloud Code Analysis: success; SonarCloud Analysis: success |
| [#4](https://github.com/devprashant19/NightProof/pull/4) | chore(ci,review): add .gitar PR rules, Node 22/24 matrix, and 94.48% V8 coverage | MERGED | `06461e9` | SonarCloud Code Analysis: success; Runtime Matrix (Node 22): success; SonarCloud Analysis: success; Runtime Matrix (Node 24): success |
| [#5](https://github.com/devprashant19/NightProof/pull/5) | feat(verify,security): sealed VM runs (SHA256SUMS) + 12-case cheat-patch guards | MERGED | `5025b47` | SonarCloud Code Analysis: success; Runtime Matrix (Node 22): success; SonarCloud Analysis: success; Runtime Matrix (Node 24): success |
| [#6](https://github.com/devprashant19/NightProof/pull/6) | feat(eval,docs,ui): 3-arm CVE ablation CSV, GitHub API EVIDENCE.md, Omega map & live UI sync | MERGED | `acae9b7` | SonarCloud Code Analysis: success; Runtime Matrix (Node 22): success; SonarCloud Analysis: success; Runtime Matrix (Node 24): success |
| [#7](https://github.com/devprashant19/NightProof/pull/7) | fix(reachability,surgeon,gatekeeper): non-downgrade SemVer, real npm lockfile install, worktree tsc/test gate & CVE batching | MERGED | `13a3fc4` | SonarCloud Code Analysis: success; Runtime Matrix (Node 24): success; Runtime Matrix (Node 22): success; SonarCloud Analysis: success |
| [#8](https://github.com/devprashant19/NightProof/pull/8) | feat(shift,eval,gatekeeper): live shift-2026-12-21 with Honest Hall of Shame, /api/ablation & multi-repo OSV evaluation | MERGED | `c6c12ff` | SonarCloud Code Analysis: success; SonarCloud Analysis: success; Runtime Matrix (Node 24): success; Runtime Matrix (Node 22): success |

## 2. Live Autonomous Remediation Draft PRs (Stopped at Recipe 35 Wait Nodes)

| Draft PR | CVE Fix Title | Worktree Branch | Status |
| :--- | :--- | :--- | :--- |
| [devprashant19/express-typescript-starter#6](https://github.com/devprashant19/express-typescript-starter/pull/6) | fix(security): resolve CVE-2026-12590 (body-parser) | `nightproof/job-cve-2026-12590-08ef679da2405dd5` | DRAFT |
| [devprashant19/express-typescript-starter#5](https://github.com/devprashant19/express-typescript-starter/pull/5) | fix(security): resolve CVE-2019-18413 (class-validator) | `nightproof/job-cve-2019-18413-ee002eea1d857345` | DRAFT |
| devprashant19/fastify-typescript | Breaking upgrade quarantined safely before PR push (tsc TS2769) | `STAGE_5B_QUARANTINED` | QUARANTINED |
| [devprashant19/lyricstify#3](https://github.com/devprashant19/lyricstify/pull/3) | fix(security): resolve CVE-2026-42264 (axios) | `nightproof/job-cve-2026-42264-016e144604153a14` | DRAFT |

## 3. Verifiable Tirion Sessions & Sealed Logs

- All executed headless `tirion` sessions (`--format result-json` & `--resume`) are indexed in [`docs/tirion-runs.md`](tirion-runs.md).
- Continuous GCP VM JSONL logs (`8.22h` uninterrupted `2026-12-20` + `2026-12-21` `fiExport=200`) are SHA-256 sealed in [`runs/SHA256SUMS`](../runs/SHA256SUMS) (`npm run night:verify`).
- Empirical 3-arm ablation results (`Arm-A` vs `Arm-B` vs `Arm-C`) live in [`results/bench-ablation.csv`](../results/bench-ablation.csv) (`npm run bench:real`).
