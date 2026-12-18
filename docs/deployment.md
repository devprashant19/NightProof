# Deployment Topology

NightProof separates its stateless frontend on Vercel from its stateful Linux worker and Fastify API server.

## 1. Mission Control Frontend (`packages/web` -> Vercel)

- Configuration: `packages/web/vercel.json`.
- Fonts (`@fontsource/*`) bundle locally at build time so `next build` requires zero outbound Google Fonts requests.
- Set `NEXT_PUBLIC_API_URL` to your backend HTTPS origin (currently `https://34.67.249.73.sslip.io`). If `NEXT_PUBLIC_API_URL` is unset or unreachable, read requests automatically render the snapshot under `packages/web/public/snapshot/`.

## 2. Backend API & Worker (`deploy/`)

- **Reverse Proxy:** `deploy/Caddyfile` serves automatic TLS (`443`) for Fastify (`4000`).
- **Docker Stack:** `docker compose -f deploy/docker-compose.backend.yml up -d` starts `caddy` and the non-root `api` container (`deploy/api.Dockerfile`).
- **Unattended Worker (`systemd`):** `deploy/nightproof-worker.service` launches:
  - Pre-flight check: `tirion doctor --linux-sandbox`
  - Daemon: `scripts/continuous-shift.ts --hours 6.5 --interval-min 30` appending output to `runs/night-shift.log`.

## Operational Constraints

- **Linux Sandbox Requirement:** Namespace sandboxing via `bubblewrap` is active on Ubuntu Linux workers. Windows development environments enforce `.tirion/hooks.json` without Linux `bwrap` namespaces.
- **VM Billing Control:** When deployed on GCP (`nightproof-worker-vm` in `nightproof-prod-2026`), stop the instance after evaluation if unattended scanning is no longer needed.
