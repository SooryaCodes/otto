#!/usr/bin/env bash
# Fails if a tracked file holds a phone-shaped number that is not a placeholder (+9110000000xx).
# Run before every commit and in CI. Real people's data never goes into this repo.
set -euo pipefail
hits=$(git ls-files -z -- ':!*.png' ':!*.jpg' ':!*.jpeg' ':!*.webp' ':!*.pdf' ':!*.ttf' ':!*.woff2' ':!*.jar' ':!pnpm-lock.yaml' \
  | xargs -0 grep -nIE '(^|[^0-9A-Za-z_/=.-])(\+?91[ -]?)?[6-9][0-9]{9}([^0-9]|$)' 2>/dev/null \
  | grep -vE '\+?91[ -]?10{6,}[0-9]{0,3}|1000000000|https?://|[a-f0-9]{16,}' || true)
if [ -n "$hits" ]; then
  echo "Phone-shaped numbers found. Replace them with placeholders like +911000000000:"
  echo "$hits"
  exit 1
fi
echo "Privacy check passed."
