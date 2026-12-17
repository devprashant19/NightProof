#!/usr/bin/env bash
set -euo pipefail

# PreToolUse deterministic sandbox guard (exit 2 = hard block)
PAYLOAD="$(cat)"

if printf '%s' "$PAYLOAD" | grep -qiE 'rm[[:space:]]+-rf[[:space:]]+(/|~|\$HOME|\.\.|C:\\)'; then
  echo "BLOCKED: destructive rm -rf outside isolated worktree" >&2
  exit 2
fi

if printf '%s' "$PAYLOAD" | grep -qiE '(curl|wget)[[:space:]]+.*\|[[:space:]]*(sh|bash)'; then
  echo "BLOCKED: unverified remote pipe-to-shell execution" >&2
  exit 2
fi

if printf '%s' "$PAYLOAD" | grep -qiE '(\.env($|\.|")|\.pem|\.key|SONAR_TOKEN|FI_SECRET_KEY|GROQ_API_KEY|GEMINI_API_KEY|OPENROUTER_API_KEY)'; then
  echo "BLOCKED: direct access or leakage of secret files/tokens" >&2
  exit 2
fi

if [[ "${NIGHTPROOF_SURGERY_WORKTREE:-}" != "" ]]; then
  # During headless surgery, block writes to .git/config, .git/hooks, or outside worktree
  if printf '%s' "$PAYLOAD" | grep -qiE '\.git/(config|hooks)'; then
    echo "BLOCKED: .git/config and .git/hooks are immutable in surgery mode" >&2
    exit 2
  fi
fi

exit 0
