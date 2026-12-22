#!/usr/bin/env bash
# Keeps the commit status "Main is green" on the open release pull request (22 Dec 2026). That pull
# request skips the suites main already runs, so without this its green tick would say nothing about
# the code being released, which is main's latest commit whether or not the branch holds it yet.
#
#   release-ready.sh start    a run on main began: pending
#   release-ready.sh end      that run's jobs are done: success or failure, from RESULTS
#   release-ready.sh rewrite  release-please rewrote the pull request: copy main's mark, or pending
#
# `end` marks the main commit as well, so `rewrite` never has to guess whether a run has finished.
# A run on an older commit marks only that commit. Any GitHub error fails the job and marks nothing.
# Needs GH_TOKEN and REPO; start and end need SHA; end needs RESULTS (its job results, as JSON).
# Tested by scripts/release-ready.test.ts.
set -euo pipefail

post() { # post <commit> <state>
  local text="CI Pipeline has not finished on main at ${main:0:8}"
  if [ "$2" = "success" ]; then text="CI Pipeline passed on main at ${main:0:8}"; fi
  if [ "$2" = "failure" ]; then text="CI Pipeline did not pass on main at ${main:0:8}"; fi
  echo "$1 $2: $text"
  gh api -X POST "repos/$REPO/statuses/$1" -f state="$2" -f context="Main is green" -f description="$text" \
    -f target_url="https://github.com/$REPO/actions/workflows/ci-pipeline.yml?query=branch%3Amain" --silent
}

latest=$(gh api "repos/$REPO/commits/main" --jq .sha)
main=${SHA:-$latest}

case "$1" in
start) state=pending ;;
end)
  state=failure
  if jq -e 'length > 0 and all(. == "success" or . == "skipped")' <<<"$RESULTS" >/dev/null; then state=success; fi
  post "$main" "$state"
  ;;
rewrite)
  state=$(gh api "repos/$REPO/commits/$main/status" --jq '[.statuses[] | select(.context == "Main is green") | .state][0] // "pending"')
  ;;
*) exit 2 ;;
esac

if [ "$main" != "$latest" ]; then
  echo "Main has moved on to ${latest:0:8}, whose own run marks the release pull request"
  exit 0
fi
head=$(gh api "repos/$REPO/pulls?state=open&base=main&head=${REPO%%/*}:release-please--branches--main" --jq '.[0].head.sha // ""')
if [ -z "$head" ]; then
  echo "No release pull request is open"
  exit 0
fi
post "$head" "$state"
