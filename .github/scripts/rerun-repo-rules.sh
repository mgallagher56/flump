#!/usr/bin/env bash
# Starts the "Repo rules" check again on every open pull request, because main has moved. GitHub
# refuses to re-run a run that is still going, so those are tried again until they finish. Each
# round reads the pull requests afresh: re-running an old commit's run would cancel the newest one.
# A pull request with no run yet (last pushed before the workflow existed) gets one at its next push.
#
# GitHub re-runs a run at most 50 times and for 30 days. After that the pull request would keep a
# pass from an older main, so it is marked with a failed status of the same name instead: where a
# check and a status share a required name, both must pass. The mark sits on the commit, so a push
# clears it. Needs GH_TOKEN and REPO. Tested by scripts/repo-rules.test.ts.
set -euo pipefail

# The newest run's id, "spent" when GitHub will not run it again, or "none".
RUN='.workflow_runs[0] | if . == null then "none"
  elif .run_attempt > 50 or (.created_at | fromdate) < now - 30 * 86400 then "spent" else .id end'

hold() { # hold <commit>
  gh api -X POST "repos/$REPO/statuses/$1" -f state=failure -f context="📐 Repo rules" \
    -f description="Not checked on today's main. Rebase on main and push." --silent
}

start_again() { # start_again <number> <commit>
  local run head
  run=$(gh api "repos/$REPO/actions/workflows/repo-rules.yml/runs?event=pull_request&head_sha=$2&per_page=1" --jq "$RUN") || return 1
  case "$run" in
  none) echo "PR $1: no run to start again" ;;
  spent) hold "$2" && echo "PR $1: held until its next push, its run cannot start again" ;;
  *)
    head=$(gh api "repos/$REPO/pulls/$1" --jq .head.sha) || return 1
    [ "$head" = "$2" ] && gh api -X POST "repos/$REPO/actions/runs/$run/rerun" --silent && echo "PR $1: started again"
    ;;
  esac
}

done_with=" "
rounds=${ROUNDS:-40}
for round in $(seq 1 "$rounds"); do
  left=""
  pulls=$(gh api "repos/$REPO/pulls?state=open&base=main&per_page=100" --jq '.[] | "\(.number) \(.head.sha)"')
  while read -r number sha; do
    if [ -z "$number" ] || [[ "$done_with" == *" $number "* ]]; then continue; fi
    if start_again "$number" "$sha" || { [ "$round" = "$rounds" ] && hold "$sha"; }; then
      done_with="$done_with$number "
    else
      left="$left $number"
    fi
  done <<<"$pulls"
  if [ -z "$left" ]; then exit 0; fi
  echo "Still to start again:$left"
  sleep "${WAIT_SECONDS:-15}"
done
echo "::error title=Repo rules not re-run::Could not start the check again on, or hold:$left"
exit 1
