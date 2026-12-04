#!/usr/bin/env bash
# Reads changed paths (one per line) on stdin and prints run=true or run=false for the E2E smoke
# shards. run=false only when every path is one the smoke suite cannot reach: docs (not
# docs/brand, which the marketing build serves), the mobile app, Markdown at the root, repo
# scripts (not check-launch-placeholders.ts or scripts/lib, which the web and marketing builds
# run) and workflows other than ci-pipeline.yml. No paths at all also runs. Tested by
# scripts/ci-config.test.ts.
set -euo pipefail

paths=$(grep -v '^[[:space:]]*$' || true)
if [ -z "$paths" ]; then
  echo "run=true"
  exit 0
fi

unreachable='^(docs/|apps/mobile/|[^/]+\.md$|scripts/|\.github/workflows/)'
reachable='^(docs/brand/|scripts/check-launch-placeholders\.ts$|scripts/lib/|\.github/workflows/ci-pipeline\.yml$)'

if printf '%s\n' "$paths" | grep -Ev "$unreachable" | grep -q . ||
  printf '%s\n' "$paths" | grep -Eq "$reachable"; then
  echo "run=true"
else
  echo "run=false"
fi
