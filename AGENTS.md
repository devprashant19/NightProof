# NightProof Agent Instructions (`AGENTS.md`)

Operational rules and codebase map for coding agents working in this repository.

## 1. Repository Ownership & Processes

- **API Server:** `packages/api/src/server.ts` (Fastify on port `4000`, zero-buffer SSE stream, SQLite WAL reader).
- **Commander & Subagents:** `packages/agents/src/commander.ts`, `packages/agents/src/tirion-surgeon.ts`, `packages/agents/src/repro-architect.ts`.
- **Proof Kernel & Wait Nodes:** `packages/proof-kernel/src/kernel.ts`, `packages/proof-kernel/src/gatekeeper.ts`, `packages/proof-kernel/src/approvals.ts`.
- **AST Reachability & VEX:** `packages/reachability/src/ast-tracer.ts`, `packages/reachability/src/advisories.ts`, `packages/reachability/src/vex-exporter.ts`.
- **ML Pipeline & ONNX Inference:** `ml/train_priority_model.py`, `ml/train_breakage_model.py`, `packages/core/src/ml-inference.ts`.
- **Frontend Console & Story:** `packages/web/src/app/`, `packages/web/src/story/`, `packages/web/src/components/`.

## 2. Rules That Are Easy to Break

1. **Never bypass independent producer lineage.** `GatekeeperVerifier` in `packages/proof-kernel/src/gatekeeper.ts` throws `ProducerLineageConflictError` whenever the reviewer shares model lineage with the patcher. Keep coder (`TirionSurgeon`) and verifier (`GatekeeperVerifier`) on separate providers.
2. **Never execute shell commands with `shell: true`.** Use `resolveSafeExecutable()` in `packages/core/src/exec.ts` so SonarCloud rule `S4036` and injection guards stay green.
3. **Never write raw tokens into Omega memory.** Pass writes through `createMemoryWriteGate()` in `packages/core/src/memory.ts`.
4. **Never rely on online Google Fonts in Next.js.** `packages/web/src/app/layout.tsx` bundles offline `@fontsource/*` packages so CI builds succeed deterministically.
5. **Preserve local-only planning ignores.** Keep `.gitignore` exclusions for `phases/`, `memory.md`, `*.mkv`, and `.env` intact.

## 3. Verification Commands

Run these before committing code changes:

- `npm run typecheck`
- `npm run build`
- `npx vitest run`
- `npm run judge:verify`
