#!/usr/bin/env bash
set -euo pipefail

CALLS_ONE_RELEASE_NEEDS=300

header() {
  tr -d '\r' <<<"$2" | awk -v name="x-ratelimit-$1:" 'tolower($1) == name && !found++ { print $2 }'
}

read_limit() {
  local answer remaining reset
  answer=$(gh api -i "$@" 2>/dev/null || true)
  if [ -z "$(header remaining "$answer")" ]; then
    sleep 10
    answer=$(gh api -i "$@" 2>/dev/null || true)
  fi
  if grep -qE '^HTTP/[0-9.]+ 401' <<<"$answer"; then
    echo "::error title=GitHub limit::GitHub refused the release account's token. It may have expired: renew RELEASE_PLEASE_TOKEN."
    exit 1
  fi
  remaining=$(header remaining "$answer")
  reset=$(header reset "$answer")
  if [ -z "$remaining" ] || [ -z "$reset" ]; then
    echo "::error title=GitHub limit::GitHub did not say how many calls the release account has left."
    exit 1
  fi
  echo "$(header resource "$answer"): $(header used "$answer") of $(header limit "$answer") calls used, $remaining left"
  if [ "$remaining" -lt "$CALLS_ONE_RELEASE_NEEDS" ] && [ "$reset" -gt "$starts_again" ]; then
    starts_again=$reset
  fi
}

read_limits() {
  starts_again=0
  read_limit "repos/$GITHUB_REPOSITORY"
  read_limit graphql -f 'query={viewer{login}}'
}

read_limits
if [ "$starts_again" -eq 0 ]; then exit 0; fi

until_reset=$((starts_again - $(date +%s)))
if [ "$until_reset" -lt 0 ]; then until_reset=0; fi
apart_from_other_waiting_runs=$((RANDOM % 180))
seconds=$((until_reset + 5 + apart_from_other_waiting_runs))
echo "::warning title=Release waits for GitHub::The release account has used up its GitHub calls. Waiting $seconds seconds for the limit to start again."
sleep "$seconds"

read_limits
if [ "$starts_again" -eq 0 ]; then exit 0; fi
echo "::error title=GitHub limit::The release account is still short of GitHub calls after its limit started again. Every tool signed in as the owner shares that limit. Find what uses it, then re-run this job."
exit 1
