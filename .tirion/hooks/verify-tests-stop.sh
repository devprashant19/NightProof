#!/usr/bin/env bash
set -euo pipefail

# Stop hook: prevent turn completion if an active CVE worktree fails its PoR repro check
if [[ -n "${NIGHTPROOF_POR_TEST_CMD:-}" ]]; then
  eval "$NIGHTPROOF_POR_TEST_CMD"
fi
exit 0
