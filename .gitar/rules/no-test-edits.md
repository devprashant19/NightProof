# Rule: Immutable Proof-of-Reproduction & Security Assertions

Agent-authored patches must never weaken, delete, or skip assertions inside existing tests or locked Proof-of-Reproduction files (`nightproof.por.*.mjs`).

Verify via `verifyWorktreeIntegrity()` and `scripts/redteam-suite.ts` that assertion hashes match before and after `TirionSurgeon` runs.
