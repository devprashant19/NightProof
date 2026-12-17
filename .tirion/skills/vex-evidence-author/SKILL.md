---
name: vex-evidence-author
description: Generate CycloneDX VEX 1.6 vulnerability justification records backed by AST call-graph and SonarQube dependency-risk evidence.
---

# VEX Evidence Author Playbook

1. Only emit `state: "not_affected"` with `justification: "code_not_reachable"` when zero static or dynamic import/call paths exist from any entrypoint.
2. Include scanned file count, entrypoint count, and deterministic AST digest SHA-256 in `analysis.detail`.
3. Never suppress an ambiguous dynamic call path as `not_affected`; escalate it to `INDETERMINATE_ESCALATE`.
