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

# Counts, not `grep -q` on a pipe: that stops at its first match, which fails a writer still sending a
# long list, and pipefail then turned "run it" into "skip it" (PR 1532, 238 files). Only two counts
# of exactly 0 skip the suite, so a grep that fails, and prints nothing, runs it.
beyond=$(grep -Ecv "$unreachable" <<<"$paths" || true)
within=$(grep -Ec "$reachable" <<<"$paths" || true)
if [ "$beyond" = 0 ] && [ "$within" = 0 ]; then
  echo "run=false"
else
  echo "run=true"
fi
