# Environment Variables

Copy `.env.example` to `.env` before running live LLM routing, SonarQube Cloud polls, or GitHub Draft PR creation. Unit tests and static snapshot UI views run with zero keys configured.

| Variable | File Reading It | Role |
| :--- | :--- | :--- |
| `SONAR_TOKEN` | `packages/proof-kernel/src/gatekeeper.ts` | Auth token for SonarCloud Quality Gate checks |
| `SONAR_PROJECT_KEY` | `packages/api/src/telemetry.ts` | Target SonarCloud project key (`devprashant19_NightProof`) |
| `GEMINI_API_KEY` | `packages/core/src/router.ts` | Primary planner/scout & Gemini TTS briefing provider |
| `GROQ_API_KEY` | `packages/core/src/router.ts` | Distinct-lineage verification reviewer & router fallback |
| `OPENROUTER_API_KEY` | `packages/core/src/router.ts` | Secondary failover LLM provider in `modelRouter` |
| `GITHUB_TOKEN` | `packages/reachability/src/advisories.ts` | Live GHSA lookup & remote Draft PR branch push |
| `GH_TOKEN` | `packages/reachability/src/advisories.ts` | Alternate GitHub CLI token accepted by `advisories.ts` |
| `TIRION_BIN` | `packages/agents/src/tirion-surgeon.ts` | Override path to `tirion` executable |
| `NIGHTPROOF_ROOT` | `packages/api/src/index.ts` | Override workspace root directory |
| `NIGHTPROOF_RUNS_DIR` | `packages/api/src/index.ts` | Override `runs/` persistence directory |
| `PORT` | `packages/api/src/index.ts` | Fastify HTTP listen port (default `4000`) |
| `JUDGE_DEMO_TOKEN` | `packages/api/src/index.ts` | Bearer token guarding `/api/approvals/:id/decide` & chaos trigger |
| `NIGHTPROOF_ALLOWED_ORIGIN` | `packages/api/src/server.ts` | Allowed CORS origin for browser mutations |
| `NEXT_PUBLIC_API_URL` | `packages/web/src/lib/api.ts` | Backend base URL baked into Next.js bundle |
| `NIGHTPROOF_REFETCH_ML` | `ml/fetch_datasets.py` | Forces fresh dataset download from EPSS / CISA KEV / OSV |
| `SLACK_WEBHOOK_URL` | `packages/handover/src/notifier.ts` | Optional morning handover webhook URL |
| `DISCORD_WEBHOOK_URL` | `packages/handover/src/notifier.ts` | Optional morning handover webhook URL |

Wait — note `SONAR_ORG`, `FI_API_KEY`, and `FI_SECRET_KEY` remain listed in `.env.example` for Omega/Sonar Cloud CLI workflows.
