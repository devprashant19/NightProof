# Development Guide

## Prerequisites

- **Node.js:** `>= 22.15.0` (uses built-in `node:sqlite`).
- **Python:** `3.11+` only if regenerating ONNX models under `ml/`.
- **Tirion CLI:** Optional for live Stage 3 surgery (`packages/agents/src/tirion-surgeon.ts` degrades cleanly on verification-only hosts).

## Setup & Daily Commands

```bash
npm install
npm run build
npm run typecheck
npm test
```

| Script | Scope |
| :--- | :--- |
| `npm run build` | Builds all 7 npm workspaces (`core`, `reachability`, `agents`, `proof-kernel`, `handover`, `api`, `web`) |
| `npm run typecheck` | Runs strict `tsc --noEmit` across every package `tsconfig.json` |
| `npm test` | Runs full Vitest suite across backend packages, scripts, and web UI |
| `npm run scan:targets` | Scans configured repositories against live OSV.dev + `ts-morph` |
| `npm run shift:run` | Executes one full triage, surgery, proof, dreaming, and handover pass |
| `npm run shift:daemon` | Runs the continuous unattended worker daemon (`scripts/continuous-shift.ts`) |
| `npm run web:export-snapshot` | Exports sanitized SQLite + JSONL telemetry into `packages/web/public/snapshot/` |
| `npm run judge:verify` | Runs Tirion skill/hook checks and cryptographic ledger validation |
| `npm run test:pull-the-plug` | Exercises live `SIGKILL` termination mid-Stage-3 and WAL recovery |
| `npm run dev:api` / `npm run dev:web` | Starts local Fastify API (`:4000`) and Next.js Mission Control (`:3000`) |
