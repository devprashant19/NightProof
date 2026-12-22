#!/usr/bin/env bash
set -euo pipefail

# Stop hook: prevent turn completion if an active CVE worktree fails its PoR repro check
if [[ -n "${NIGHTPROOF_POR_TEST_CMD:-}" ]]; then
  if [[ ! "$NIGHTPROOF_POR_TEST_CMD" =~ ^node\ (nightproof\.por\.[a-zA-Z0-9_-]+\.mjs)$ ]]; then
    echo "Unexpected proof test command" >&2
    exit 2
  fi
  node -- "${BASH_REMATCH[1]}"
fi
exit 0
