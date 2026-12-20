# Engineering Build Journal

Chronological record of architectural milestones, real defects caught by SonarQube Cloud / CI / live crash tests, and fixes applied during the NightProof build. Every commit referenced below exists in the repository git history.

---

## 1. Core Persistence & Crash-Recovery Spine

- **Embedded SQLite WAL + Atomic JSON (`packages/core/src/db.ts`, `packages/core/src/fsm.ts`, `packages/core/src/atomic.ts`):** Chose Node.js 22 built-in `node:sqlite` (`PRAGMA synchronous=FULL`) paired with write-temp-fsync-rename snapshots in `DurableFsmCheckpointer` instead of an external broker. `npm run test:pull-the-plug` (`scripts/pull-the-plug-drill.mjs`) verifies that crashing mid-Stage 3 with `SIGKILL` resumes with `0` repeated Stage 1 scans and `0` leaked worktrees.
- **Two-Phase Idempotent External Writes (`packages/core/src/effect.ts`, `packages/core/src/effect.kill.test.ts`):** Added `SideEffectGateway` combining `@future-agi/omega-core/harness-os-society-scheduler` (`createSqliteSideEffectLedger`) with SQLite `side_effect_claims` and `isProcessAlive(pid)` dead-owner takeover. When a worker dies mid-`gh pr create`, recovery runs `reconcile()` (`findExistingRemoteDraftPr()`) before re-executing `act()`, preventing duplicate remote PRs (`actInvocations === 0` after `SIGKILL`).

---

## 2. SonarQube Cloud & CI Quality Gate Catches

| Commit / Stage | Real Catch | Root Cause & Verified Fix |
| :--- | :--- | :--- |
| Security Gate (`S4036`) | Child process binary lookup flagged `PATH`-search exposure & shell interpolation risk | Added `resolveSafeExecutable()` in `packages/core/src/exec.ts` using fixed OS system directories and `shell: false` across all agent, git, and `gh` invocations |
| `f4d2ff2` (`S9383`, `S6843`) | SonarCloud flagged unhandled Promise returns and interactive `canvas` accessibility roles in Next.js components | Handled async Promise callbacks explicitly and marked decorative WebGL/Canvas surfaces `aria-hidden="true"` with button focus fallbacks |
| `33a22bf`, `635e320`, `7bf8277` | New-code test coverage dropped below SonarCloud's unmodified `80%` threshold (`79.3%`) | Extracted testable pure views (`MlDashboardView`, `TelemetryDashboardView`) and added SSR, WebGL lifecycle, and interactive state tests; lifted coverage to `83.1%` (`OK` gate) |
| `ea5636b` | Next.js Google Fonts TLS fetch failed inside offline/restricted CI runners | Replaced Google Font network imports in `packages/web/src/app/layout.tsx` with locally bundled `@fontsource/inter`, `@fontsource/plus-jakarta-sans`, and `@fontsource/jetbrains-mono` |
| `1d34945`, `53eadac`, `852f306` | Vitest worker timeouts and pool limits flaked CI runs | Bounded Vitest `minWorkers` / `maxWorkers` and raised subprocess timeouts on Tirion CI watcher tests (`packages/proof-kernel/src/ci-watcher.test.ts`) |
| `55afb82` (`S6825`) | SonarCloud flagged `aria-hidden` directly on interactive `<canvas>` element in `StoryEngine.tsx` | Wrapped WebGL canvas inside `<div className="s-canvas" aria-hidden="true">` without altering rules |
| [PR #1](https://github.com/devprashant19/NightProof/pull/1) (`S7767`, `new_coverage: 33.2%`) | SonarCloud failed PR #1 gate on `| 0` bitwise cast (`S7767`) in `mulberry32` and unmeasured coverage under `scripts/` (`vitest.config.ts`) | Replaced `| 0` with `>>> 0`, moved `runChaosSoak` into `@nightproof/core` (`packages/core/src/chaos-soak.ts`), added `scripts/chaos-soak.ts` to `vitest` coverage + offline/error OTel tests |

---

## 3. Infrastructure, Sandboxing & Prompt-Injection Hardening

- **Container & Caddy Deployment (`3c483b6`–`b2678fe`):**
  - Switched non-root container UID/GID from conflicting defaults to `10001` (`0edfe98`).
  - Copied `.tirion/` and `scripts/` into runtime API image (`59c6b89`), stripped invalid `auto_https` Caddy directive (`63f3503`), and enforced `no-new-privileges` (`b2678fe`).
  - Set `NIGHTPROOF_RUNS_DIR` consistently across shift runners (`b22ecd9`, `d818266`) so Docker/systemd workers persist directly to mounted volumes.
- **Unicode & Base64 Prompt-Injection Defense (`packages/core/src/injection-guard.ts`):** Added `stripInvisibleAndNormalize()` (NFKC normalization + removal of `[\u200B-\u200D\u202A-\u202E\u2060-\u2069\uFEFF\u{E0000}-\u{E007F}]`) and `scanTextForPromptInjection()` with Base64 payload decoding, wired into `.nightproof-brief.md` generation in `packages/agents/src/tirion-surgeon.ts`.
- **Child Environment Hygiene & Run-Log Gate (`packages/core/src/omega-cli.ts`, `scripts/check-run-logs.mjs`):** Added `buildSanitizedChildEnv()` stripping `FI_*`, `OTEL_*`, `SONAR_*`, `GITHUB_TOKEN`, `GH_TOKEN`, and LLM API keys before invoking `SubagentSupervisor`, plus CI enforcement (`npm run check:run-logs`) failing on any `OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT` diagnostic in `runs/`.

---

## 4. UI Refactor, Live Telemetry Sync & Real Draft PR Publication

- **WebGL Overview & Pre-Hydration Fixes (`9c8bd52`–`2abfcba`):** Ported orbital aperture Three.js stage and GSAP/Lenis chapter transitions, eliminated pre-hydration FOUC on non-hero layers (`e77de3e`), removed `/health` CORS noise (`852f306`), added interactive diff previews (`1752228`), and synced `661`-event (`15.5h`) GCP VM logs (`2abfcba`).
- **Real GitHub Draft PR Publication (`packages/proof-kernel/src/approvals.ts`):** Updated `publishDraftPrAndWaitNode()` and `publishDraftPrIdempotent()` so idempotent `SideEffectGateway` runs sync real GitHub PR URLs back into both `approval_gates` and `cve_jobs`, pushing verified fixes across `devprashant19/express-typescript-starter`, `devprashant19/fastify-typescript`, and `devprashant19/lyricstify`.
