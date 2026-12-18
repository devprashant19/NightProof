# UI & Visual System

`packages/web` implements two linked surfaces: a WebGL + GSAP scroll narrative (`/`) and an 11-route Next.js Mission Control dashboard.

## Visual & Font Tokens

- **Fonts (`packages/web/src/styles/nightproof-theme.css`):** `Outfit` display, `IBM Plex Sans` UI copy, `IBM Plex Mono` telemetry/hashes, and `Caveat` diagram notes — all bundled via `@fontsource/*`.
- **Palette:** Deep Obsidian Void `#04070f`, Surface `#0b111e`, Ice Cyan `#38bdf8`, Verification Emerald `#34f5a5`, Hazard Rose `#fb5678`.

## Screen Map

| Route | View Module | Purpose |
| :--- | :--- | :--- |
| `/` | `packages/web/src/story/StoryHome.tsx` | 7-scene WebGL scroll narrative with live `/api/state` & `/api/judge/verify` metrics |
| `/command` | `packages/web/src/components/CommandCenterView.tsx` | Command Center, Benchmark Scorecard, and **Load-Bearing Sponsor Unplug Test** |
| `/handover` | `packages/web/src/components/HandoverView.tsx` | Alert funnel, 45s radio briefing, 4-panel SVG comic, Draft PR impact diffs |
| `/reachability` | `packages/web/src/components/ReachabilityView.tsx` | `ts-morph` call-graph flow, VEX filter, CycloneDX 1.6 inspector, SARIF/VEX exports |
| `/surgery` | `packages/web/src/components/SurgeryView.tsx` | Isolated worktrees, SHA-256 PoR lock diffs, Vortex audits, forged tools |
| `/proofs` | `packages/web/src/app/proofs/page.tsx` | Interactive 1-byte hash-chain tamper drill, `opr-*` receipt inspector |
| `/resilience` | `packages/web/src/app/resilience/page.tsx` | `SIGKILL` atomic recovery sawtooth chart and WAL trace inspector |
| `/ml` | `packages/web/src/components/MlDashboardView.tsx` | Held-out 2025-2026 ROC-AUC/PR-AUC/ECE calibration & SHAP feature attributions |
| `/telemetry` | `packages/web/src/components/TelemetryDashboardView.tsx` | W3C OTLP latency waterfall, multi-node tenant leases, CI watcher |
| `/memory` | `packages/web/src/app/memory/page.tsx` | `@future-agi/omega-memory` lessons, Dreaming receipts, blocked secrets |
| `/governance` | `packages/web/src/app/governance/page.tsx` | `.tirion/hooks.json`, 4 validated skills, 41 cost strategies, capability firewall |
| `/approvals` | `packages/web/src/app/approvals/page.tsx` | Recipe 35 morning Draft PR Wait Nodes with impact preview and sign-off |

UI evidence screenshots live in [ui/](evidence/ui).
