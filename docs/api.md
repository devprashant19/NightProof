# API Reference

Implemented in `packages/api/src/server.ts` (Fastify on port `4000`). Mutations require `Authorization: Bearer <JUDGE_DEMO_TOKEN>`. When offline, `packages/web/src/lib/api.ts` falls back on read `GET` requests to static snapshots under `packages/web/public/snapshot/`.

## Health & Discovery

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/healthz` | Liveness check returning status JSON |
| `GET` | `/readyz` | Readiness check verifying SQLite connectivity |
| `GET` | `/llms.txt` | Machine-readable repository and API map for judge agents |
| `GET` | `/api/provenance.json` | Run manifest linking shift targets, VEX paths, and Dreaming ID |
| `GET` | `/api/judge/verify` | Consolidated verification JSON (`ledger`, `sonarGate`, `omegaSpecs`, `mlMetrics`, `telemetry`) |

## Telemetry, Triage & Compliance

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/state` | Current shift state, funnel counts, ledger summary, events, cost entries, capabilities |
| `GET` | `/api/metrics/summary` | Severity histogram, noise reduction rate, and per-repo breakdown |
| `GET` | `/api/benchmark` | Computed PR readiness, token savings, and zero-repeat recovery scorecard |
| `GET` | `/api/handover` | Draft PRs, Hall of Shame quarantines, briefing script, comic & WAV URLs |
| `GET` | `/api/handover/comic` | Generated 4-panel SVG comic (`runs/handover-comic.svg`) |
| `GET` | `/api/handover/audio` | Generated 45s WAV voice briefing (`runs/handover-briefing.wav`) |
| `GET` | `/api/reachability` | Scanned CVEs, AST reachability verdicts, debates, SHA-256-checksummed CycloneDX VEX documents |
| `GET` | `/api/surgery` | Reachable worktree jobs, Sonar Vortex audits, forged tools, replay diffs |
| `GET` | `/api/sarif` | SARIF 2.1.0 JSON report |
| `GET` | `/api/vex/bundle` | Aggregated CycloneDX VEX 1.6 compliance bundle |
| `GET` | `/api/ml` | Held-out calibration curves, feature importances, ONNX predictions |
| `GET` | `/api/telemetry/spans` | W3C OpenTelemetry stage latency spans, cluster leases, CI watch status |
| `GET` | `/api/stream` | Zero-buffer Server-Sent Events (SSE) stream of live WAL telemetry |

## Proof Kernel, Memory, Governance & Mutations

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/ledger` | Proof receipt chain JSON (`runs/evidence/ledger.json`) |
| `GET` | `/api/ledger/verify` | Live hash-chain & Merkle root verification output |
| `GET` | `/api/memory` | Stored bi-temporal lessons, Dreaming receipts, blocked secret write log |
| `POST` | `/api/memory/search` | Lexical BM25 recall search (`{ query, limit }`) |
| `GET` | `/api/governance` | `.tirion/hooks.json`, validated skills, cost savings, capability matrix |
| `GET` | `/api/approvals` | Recipe 35 Wait Node approval gates |
| `POST` | `/api/approvals/:id/decide` | Bearer-protected human decision (`approved` or `rejected`) |
| `POST` | `/api/chaos/pull-the-plug` | Bearer-protected live `SIGKILL` chaos injection trigger |
