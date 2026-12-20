# Runtime Deviations & Platform Constraints

Honest engineering log of where local development or external SDK behavior differs from idealized documentation, what failed when tested directly, and how NightProof handles each constraint.

---

## 1. `@future-agi/omega` CLI vs. Host Node.js Version (`packages/core/src/omega-cli.ts`)

- **Observed Behavior:** Running the pinned local CLI launcher (`node_modules/@future-agi/omega/omega-launch.cjs`) on Windows under Node.js `v22.15.1` exits non-zero (`exitCode: 1`) with:
  `omega requires Node.js 22.18 or later (this is v22.15.1).`
- **Impact & Handling:**
  - Direct Node.js SDK imports (`@future-agi/omega-core`, `@future-agi/omega-memory`, `@future-agi/omega-sdk`) work cleanly under Node `>=22.15.0` and pass all Vitest and shift runs.
  - `probeOmegaCli()` in `packages/core/src/omega-cli.ts` inspects the pinned `@future-agi/omega/package.json` binary directly (`status: "requires_node_22_18"` on Node `22.15.1`, `"ok"` on GitHub Actions Linux `node-version: "22"` where Node `22.21+` runs `omega validate`, `omega eval`, `omega simulate`, and `omega contract` cleanly).

## 2. `@future-agi/omega-core` Subpath Exports

- **Observed Behavior:** In `@future-agi/omega-core@1.4.2`, `createSqliteSideEffectLedger` is exported from `@future-agi/omega-core/harness-os-society-scheduler` rather than the top-level package barrel.
- **Impact & Handling:** `packages/core/src/effect.ts` imports `createSqliteSideEffectLedger` directly from that subpath and layers SQLite `side_effect_claims` with PID-liveness fencing on top so `SIGKILL` recovery reclaims stalled claims immediately without waiting for fixed TTL expiration.

## 3. Linux `bubblewrap` Namespaces vs. Windows Workstations

- **Observed Behavior:** OS-level namespace isolation via `bwrap` (`deploy/nightproof-worker.service`) runs natively on Ubuntu Linux (including the GCP VM), whereas native Windows lacks Linux user namespaces (`tirion doctor --linux-sandbox --json` reports unsupported OS on Windows).
- **Impact & Handling:** NightProof enforces `.tirion/hooks.json` (`exit 2` blocking `package-lock.json`, `.env`, and protected assertions) plus `assertCapability()` in `packages/core/src/firewall.ts` on both Windows and Linux, and delegates unattended `bwrap` execution exclusively to the Linux worker unit.

## 4. Local Next.js Build on Windows (`@next/swc-win32-x64-msvc`)

- **Observed Behavior:** `npm ci` / `npm install` on Windows can leave `@next/swc` inside Next.js's fallback directory (`node_modules/next/next-swc-fallback/@next/swc-win32-x64-msvc`), or fail if workspaces hoist inconsistently.
- **Impact & Handling:** Running the workspace build requires `@nightproof/web`'s local `@next/swc-win32-x64-msvc` resolution on Windows, while Linux CI (`ubuntu-latest`) installs standard Linux SWC binaries via `npm ci`. See [Troubleshooting](troubleshooting.md).

## 5. Offline `@fontsource/*` Bundling & Static Vercel Snapshots

- **Observed Behavior:** Using Google Fonts via `next/font/google` caused nondeterministic CI build failures under restricted TLS environments (`ea5636b`). Additionally, if the live GCP Fastify backend (`https://34.67.249.73.sslip.io`) is unreachable or CORS-blocked, judges inspecting Vercel still need full real-data visibility.
- **Impact & Handling:** `packages/web/src/app/layout.tsx` imports `@fontsource/inter`, `@fontsource/plus-jakarta-sans`, and `@fontsource/jetbrains-mono` offline packages directly (`AGENTS.md` invariant 4). `scripts/export-static-snapshot.ts` snapshots real SQLite WAL rows and live verification telemetry into `packages/web/public/snapshot/*.json` as a deterministic read-only fallback.

## 6. Target Repository Eligibility During Real Draft PR Runs

- **Observed Behavior:** During initial scanning against four candidate repositories (`devprashant19/express-typescript-starter`, `devprashant19/fastify-typescript`, `devprashant19/lyricstify`, and `devprashant19/leetcode-clone-youtube`), `devprashant19/leetcode-clone-youtube` returned `Repository not found` on `git ls-remote`, preventing remote `gh pr create --draft` for its two local worktrees.
- **Impact & Handling:** NightProof now targets only verified existing repositories (`express-typescript-starter`, `fastify-typescript`, and `lyricstify`) and skips any repo failing `git ls-remote`, ensuring `6` of `6` waiting approval gates (`100%`) map to live GitHub Draft PRs with zero `null` links.

## 7. Tirion Vortex Organization Entitlement vs. Headless Build & SonarCloud CI Gate

- **Observed Behavior:** Running `tirion vortex setup --cloud eu --organization devprashant19 --project devprashant19_NightProof` returns `{"command":"vortex.setup","error":{"kind":"state","message":"Vortex is not enabled for the organization \"devprashant19\""}}`, so `tirion vortex status --json` reports `phase: "disabled"` locally.
- **Impact & Handling:** `TirionSurgeon` still executes headless `tirion --mode build --build-provider-profile google|groq --format result-json` directly through Omega's `SubagentSupervisor`, and `ProofKernel` treats `GatekeeperVerifier`'s live SonarCloud Quality Gate cryptographic receipt (`opr-*` on `strong` tier) as the non-bypassable promotion gate alongside local `vitest` / PoR execution receipts.
