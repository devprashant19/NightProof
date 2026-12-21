# Tirion Sessions & Build Trace

Verified `tirion --format result-json` runs executed against NightProof on headless profiles and `--resume` recovery. Earlier commit-level SonarQube catches and fixes across `main` are documented in [`docs/build-journal.md`](build-journal.md).

| Date (UTC) | Session ID | Action / Scope | Provider & Model | Outcome | Notes / Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-12-20 18:13 | `sess_45cc88ab4abde34d` | Headless provider profile verification (`--build-provider-profile google`) | `google` / `gemini-2.5-flash` | `completed` (`exit 0`) | 12,101 in / 2 out tokens (`$0.003635`) |
| 2026-12-20 19:08 | `sess_cb2bc06fb7b28655` (turn 1) | Review of `scripts/chaos-soak.ts`, `packages/core/src/otel.ts`, and `JUDGES.md` (`--mode build --max-model-requests 4`) | `google` / `gemini-2.5-flash` | `incomplete` (`step_limit`, resumed next turn) | 70,803 in (47,073 cached) / 144 out tokens (`$0.008888`) |
| 2026-12-20 19:10 | `sess_cb2bc06fb7b28655` (turn 2, `--resume`) | Continued review via `tirion --resume sess_cb2bc06fb7b28655` | `google` / `gemini-2.5-flash` | `completed` (`exit 0`) | 45,862 in (21,032 cached) / 532 out tokens (`$0.009408`) |
| 2026-12-21 | `sess_1722da4eef12d822` | Review of `packages/core/src/judge-kill.ts`, `scripts/judge-kill.ts`, and `scripts/judge-kill.sh` | `google` / `gemini-2.5-flash` | `completed` (`exit 0`) | 41,346 in / 564 out tokens (`$0.007769`) |
| 2026-12-21 | `sess_8fdded2eca849b83` (turn 1 + `--resume` turn 2) | Coverage suite review (`routes.test.tsx`, `db.test.ts`, `approvals.test.ts`, `commander.test.ts`, `chaos-soak.test.ts`); recovered from `gemini-4-neon` free-tier limit via `--resume --build-base-model gemini-2.5-flash` | `google` / `gemini-2.5-flash` | `completed` (`exit 0`) | 67,400 in (25,063 cached) / 283 out tokens (`$0.014662`) |
| 2026-12-21 | `sess_0aec3af0651ecb10` (turn 1 + `--resume` turn 2) | Review of `.gitar/*`, `.github/workflows/sonar.yml` Node `22`/`24` matrix, `README.md`, and `packages/agents/src/tirion-surgeon.ts` | `google` / `gemini-2.5-flash` | `completed` (`exit 0`) | 105,844 in (12,483 cached) / 494 out tokens (`$0.029614`) |
| 2026-12-21 | `sess_edb2be01bd78c509` | Review of `packages/core/src/night-stats.ts`, `packages/proof-kernel/src/cheat-guards.ts`, and `packages/proof-kernel/src/gatekeeper.ts` | `google` / `gemini-2.5-flash` | `completed` (`exit 0`) | 30,449 in (12,224 cached) / 364 out tokens (`$0.006742`) |
| 2026-12-21 | `sess_86075dacb7f8d845` | Review of `packages/api/src/ablation.ts`, `scripts/bench-real.ts`, `scripts/generate-evidence.ts`, `docs/omega-map.md`, and `HackathonProofsGallery.tsx` | `google` / `gemini-2.5-flash` | `completed` (`exit 0`) | 32,506 in (12,245 cached) / 388 out tokens (`$0.007413`) |
