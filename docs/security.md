# Security & Threat Model

NightProof treats untrusted third-party advisories, upstream migration guides, and autonomous coding agent tool calls as adversarial inputs.

## Core Controls

- **Test-Assertion Immutability Lock:** Before Stage 3 surgery begins, `ReproArchitect` (`packages/agents/src/repro-architect.ts`) hashes failing proof-of-reachability test assertions (`repro_hash`). Any agent edit modifying test assertions or `.env` paths triggers exit code `2` via `.tirion/hooks.json` and fails `GatekeeperVerifier`.
- **Distinct Producer Lineage (`producer-lineage-conflict`):** `packages/proof-kernel/src/gatekeeper.ts` prohibits any single actor or model lineage from issuing both a patch and its verification receipt.
- **Secret Memory Gate (`createMemoryWriteGate`):** `packages/core/src/memory.ts` scans memory writes for GitHub PATs, AWS keys, and PEM blocks, rejecting matches with `MEMORY_WRITE_BLOCKED`.
- **Default-Deny Capability Firewall:** `packages/core/src/firewall.ts` enforces role-scoped capabilities per agent, blocking shell injection and wildcard writes.
- **Allowlisted Executables:** `packages/core/src/exec.ts` resolves fixed binary locations with `shell: false`.
- **Protected Mutations:** `POST /api/approvals/:id/decide` and `POST /api/chaos/pull-the-plug` require `JUDGE_DEMO_TOKEN` Bearer auth; automated merges to `main` never exist in code.
