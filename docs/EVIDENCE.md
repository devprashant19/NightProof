# NightProof Evidence: GitHub Check Runs & Live Target Draft PRs

- **Team:** JustCode (`@devprashant19`)
- **3-Min Submission Demo (`2:28`):** [https://youtu.be/q8OAeOIBFag](https://youtu.be/q8OAeOIBFag)
- **7-Min Architecture Walkthrough (`6:41`):** [https://youtu.be/DFEhEBZSy24](https://youtu.be/DFEhEBZSy24)
- **Social Showcase (`#NightShift`):** [X Post](https://x.com/devprashant19/status/2135726834918777208) · [LinkedIn Post](https://lnkd.in/p/gprsyCi8)

Generated automatically on `2026-12-22T14:46:46.088Z` directly from the GitHub Check Runs API for [`devprashant19/NightProof`](https://github.com/devprashant19/NightProof) and its target repositories.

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
| [#9](https://github.com/devprashant19/NightProof/pull/9) | feat(hero,docs): center live Sonar Tirion + Future AGI Omega product pipeline in Hero and sync EVIDENCE.md | MERGED | `2997777` | SonarCloud Code Analysis: success; SonarCloud Analysis: success; Runtime Matrix (Node 24): success; Runtime Matrix (Node 22): success |
| [#10](https://github.com/devprashant19/NightProof/pull/10) | fix(api,web,provenance): add /api/telemetry alias, Next.js /api rewrite, and POSIX provenance sync | MERGED | `0eade4e` | SonarCloud Code Analysis: success; Runtime Matrix (Node 24): success; Runtime Matrix (Node 22): success; SonarCloud Analysis: success |
| [#11](https://github.com/devprashant19/NightProof/pull/11) | fix(gatekeeper,surgeon,judge): enforce fail-closed Sonar, Tirion & reviewer gates, LF checksums & E2E drill | MERGED | `e0f46a9` | SonarCloud Code Analysis: success; Runtime Matrix (Node 22): success; SonarCloud Analysis: success; Runtime Matrix (Node 24): success |

## 2. Tirion & SonarQube Development Trace (Verified Commits & Sessions)

| PR / Commit | SonarQube / CI Catch | Tirion Session (`result-json`) | Fix Commit | Final Gate |
| :--- | :--- | :--- | :--- | :--- |
| `f4d2ff2` | `S9383` unhandled Promise & `S6843` canvas aria | Built & remediated with Tirion rules | `f4d2ff2` | Passed |
| `33a22bf`, `635e320`, `7bf8277` | New-code coverage `79.3%` (< `80%` threshold) | View extraction + SSR/WebGL coverage (`83.1%`) | `7bf8277` | Passed |
| [#1](https://github.com/devprashant19/NightProof/pull/1) | `S7767` bitwise cast & `33.2%` script coverage | [`sess_cb2bc06fb7b28655`](tirion-runs.md) (turn 1 + `--resume`) | `68b6210` | `SonarCloud Analysis: success` |
| [#6](https://github.com/devprashant19/NightProof/pull/6) | `S4036` unsafe PATH lookup in `generate-evidence.ts` | [`sess_86075dacb7f8d845`](tirion-runs.md) | `a188ee1` | `SonarCloud Analysis: success` |
| [#7](https://github.com/devprashant19/NightProof/pull/7) | SemVer downgrade + fake lockfile + missing `tsc` check | [`sess_a9864e4e88570da0`](tirion-runs.md) (turns 1–3 `--resume`) | `69c3bff` | `SonarCloud Analysis: success` |
| [#8](https://github.com/devprashant19/NightProof/pull/8) | Nullish router cost guard in `tirion-surgeon.ts` | [`sess_f8a8524766e5413d`](tirion-runs.md) | `abdfaa7` | `SonarCloud Analysis: success` |
| [#9](https://github.com/devprashant19/NightProof/pull/9) | Hero sponsor workflow framing & live evidence sync | [`sess_e081dff71d1f83d2`](tirion-runs.md) | `8263c67` | `SonarCloud Analysis: success` |
| [#10](https://github.com/devprashant19/NightProof/pull/10) | `/api/telemetry` alias & Next.js `/api/*` rewrite parity | [`sess_bad48e090c7cbd21`](tirion-runs.md) | `f90b45b` | `SonarCloud Analysis: success` |
| [#11](https://github.com/devprashant19/NightProof/pull/11) | Fail-closed Sonar/Tirion/reviewer gates & E2E drill | [`sess_dfcbf9679c79d3ec`](tirion-runs.md) (turn 1 + `--resume`) | `3bde8fd` | `SonarCloud Analysis: success` |

## 3. Live Autonomous Remediation Draft PRs & Target SonarCloud Projects

| Draft PR | CVE Fix Title | Worktree Branch | Status |
| :--- | :--- | :--- | :--- |
| [devprashant19/express-typescript-starter#6](https://github.com/devprashant19/express-typescript-starter/pull/6) | fix(security): resolve CVE-2026-12590 (body-parser) | `nightproof/job-cve-2026-12590-08ef679da2405dd5` | DRAFT |
| [devprashant19/express-typescript-starter#5](https://github.com/devprashant19/express-typescript-starter/pull/5) | fix(security): resolve CVE-2019-18413 (class-validator) | `nightproof/job-cve-2019-18413-ee002eea1d857345` | DRAFT |
| devprashant19/fastify-typescript | Breaking upgrade quarantined safely before PR push (tsc TS2769) | `STAGE_5B_QUARANTINED` | QUARANTINED |
| [devprashant19/lyricstify#3](https://github.com/devprashant19/lyricstify/pull/3) | fix(security): resolve CVE-2026-42264 (axios) | `nightproof/job-cve-2026-42264-016e144604153a14` | DRAFT |

Target SonarCloud Quality Gate Projects:
- [`devprashant19_express-typescript-starter`](https://sonarcloud.io/project/overview?id=devprashant19_express-typescript-starter)
- [`devprashant19_fastify-typescript`](https://sonarcloud.io/project/overview?id=devprashant19_fastify-typescript)
- [`devprashant19_lyricstify`](https://sonarcloud.io/project/overview?id=devprashant19_lyricstify)

## 4. Verifiable Tirion Sessions & Sealed Logs

- All executed headless `tirion` sessions (`--format result-json` & `--resume`) are indexed in [`docs/tirion-runs.md`](tirion-runs.md).
- Continuous GCP VM JSONL logs (`8.22h` overall / `6h 22m` final continuous sequence on `2026-12-20` + `2026-12-21` `fiExport=200`) are SHA-256 sealed in [`runs/SHA256SUMS`](../runs/SHA256SUMS) (`npm run night:verify`).
- Empirical 3-arm ablation results (`Arm-A` vs `Arm-B` vs `Arm-C`) live in [`results/bench-ablation.csv`](../results/bench-ablation.csv) (`npm run bench:real`).
