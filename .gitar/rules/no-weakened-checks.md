# Rule: No Weakened CI, Hook, or Producer-Lineage Checks

1. Keep `GatekeeperVerifier` on a separate model provider/lineage from `TirionSurgeon` (`ProducerLineageConflictError` must remain fail-closed).
2. Keep `.tirion/hooks.json` pre-tool blockers intact (`exit 2` on `.env` or test assertion edits).
3. Keep `npm run check:run-logs`, `npm run judge:verify`, and `npm run verify:ledger` mandatory before PR merge.
