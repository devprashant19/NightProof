# NightProof Automated PR Review Crew (Gitar)

When reviewing any Pull Request opened against `devprashant19/NightProof`:

1. Verify every changed TypeScript file passes `npm run typecheck`, `npm run build`, and `npx vitest run`.
2. Enforce distinct producer lineage between coder (`TirionSurgeon`) and verifier (`GatekeeperVerifier`) — block any PR sharing model lineage in `GatekeeperVerifier`.
3. Enforce command execution safety (`resolveSafeExecutable()` in `packages/core/src/exec.ts`; zero `shell: true` spawns).
4. Enforce secret hygiene (`createMemoryWriteGate()` on memory writes; zero committed credentials in `.env` or logs).
5. Confirm `docs/tirion-runs.md` records real executed `tirion` sessions cleanly with zero fabricated history.
