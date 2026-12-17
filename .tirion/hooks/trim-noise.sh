#!/usr/bin/env bash
set -euo pipefail

# PostToolUse log noise trimmer (reduces token bloat from progress bars & ANSI codes)
INPUT="$(cat)"
printf '%s' "$INPUT" | sed -E 's/\x1B\[[0-9;]*[mK]//g' | head -c 12000
exit 0
