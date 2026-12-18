# Testing & Judge Evaluation Guide

Written for hackathon judges and security reviewers who want to verify NightProof from zero setup up to live fault injection. Measured metrics and test totals live in [README](README.md#what-is-verified-and-what-is-not).

## Quick Evaluation Tiers

| Level | Setup Needed | What It Proves |
| :--- | :--- | :--- |
| **Level 1 · Live Browser** | None | Inspect live GCP VM telemetry, sponsor unplug tests, ONNX curves, and `/api/judge/verify` on `https://night-proof.vercel.app` |
| **Level 2 · Local Suite** | Node `>= 22.15`, `npm install` | Runs offline TypeScript checks, unit/integration suites, hash-ledger verification, and live `SIGKILL` recovery |
| **Level 3 · Live Shift** | Node + Tirion + API keys | Scans public repos against live OSV.dev + `ts-morph`, runs sandboxed Tirion surgery, exports snapshots |

## Five Minutes That Show the Point

1. Open `https://night-proof.vercel.app/command` and verify the top banner reads `TELEMETRY: LIVE FASTIFY API + SQLITE WAL + SSE`.
2. In **Load-Bearing Sponsor Symbiosis (Unplug Test)**, click **Test Unplug Impact** on Omega, Tirion, and SonarQube Cloud to see the exact fail-closed stage halts.
3. Open `/reachability` to filter unreachable `CycloneDX VEX 1.6` artifacts vs reachable CVEs queued for surgery.
4. Open `/resilience` and click **Inspect Last SIGKILL Trace** to view WAL recovery with zero repeated Stage 1 scans.
5. Locally, run the automated chaos drill (`npm run test:pull-the-plug`) to observe a real `kill -9` mid-Stage-3 followed by clean session resumption.

## Automated Verification Suites

- **Unit & UI Suites:** `npm test` (Vitest across all packages and web views).
- **Type Safety & Build:** `npm run typecheck` and `npm run build`.
- **8-Layer Matrix:** `npm run test:unit`, `npm run test:integration`, `npm run test:omega`, `npm run test:tirion`, `npm run test:pull-the-plug`, `npm run test:proof-kernel`, `npm run test:redteam`, and `npm run test:multinode`.
- **Ledger Integrity:** `npm run verify:ledger` verifies SHA-256 `prev_hash` chaining on `runs/evidence/ledger.json`.

## Known Limits

- **No GitHub Token by Default:** Without `GITHUB_TOKEN`, remote fork Draft PR pushes are skipped cleanly (`prUrl: null`) and commits stay on local isolated `.worktrees/` branches.
- **Linux Sandbox vs Windows Dev:** OS namespace isolation (`bubblewrap`) targets Ubuntu `systemd` workers; Windows local runs rely on `.tirion/hooks.json` (`exit 2`) and workspace guards.
- **WebGL Under Headless CI:** WebGL unit tests mock Three.js post-processing passes (`StageGL.test.ts`), while headless Chrome CDP validates rendered UI controls.
