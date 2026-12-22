#!/usr/bin/env bash
# Prints tested=true when the code just pushed to main is, file for file, what a pull request's
# green CI Pipeline run already tested, and tested=false otherwise (22 Dec 2026).
#
# The Build job of every pull request run uploads a tiny artifact named after the git tree it
# checked out: the pull request merged into main as main was then. If main did not move before the
# merge, the pushed commit has that same tree. If main moved, the trees differ and everything runs:
# that is where two green pull requests break each other.
#
# The artifact counts only when it comes from this repository's own branch (a fork's run could
# upload any name), from the CI Pipeline workflow on a pull request, and that whole run succeeded.
# E2E, story screenshots and mobile checks pass without running when a pull request's own diff
# cannot reach them, so a green run alone does not prove them: a docs-only pull request opened on a
# broken main would turn it green. Each is printed as true only when that run holds the artifact
# the suite uploads after really running.
# A changed bun.lock always runs: runs on main save the browser cache every pull request reads.
# Any error prints tested=false, so a GitHub fault costs minutes, never a check.
# Needs GH_TOKEN, REPO, REPO_ID, BEFORE and SHA. Tested by scripts/already-tested.test.ts.
set -uo pipefail

run_everything() {
  echo "Running everything: $1" >&2
  echo "tested=false"
  exit 0
}

lock_sha() { gh api "repos/$REPO/contents/bun.lock?ref=$1" --jq .sha; }

tree=$(gh api "repos/$REPO/git/commits/$SHA" --jq .tree.sha) || run_everything "could not read the pushed commit"
[[ "$tree" =~ ^[0-9a-f]{40}$ ]] || run_everything "unexpected tree '$tree'"

before_lock=$(lock_sha "$BEFORE") || run_everything "could not read bun.lock before the push"
after_lock=$(lock_sha "$SHA") || run_everything "could not read bun.lock after the push"
[ -n "$after_lock" ] && [ "$before_lock" = "$after_lock" ] || run_everything "bun.lock changed"

runs=$(gh api "repos/$REPO/actions/artifacts?name=tested-tree-$tree&per_page=20" \
  --jq ".artifacts[].workflow_run | select(.repository_id == $REPO_ID and .head_repository_id == $REPO_ID) | .id") ||
  run_everything "could not list artifacts"

for run in $runs; do
  verdict=$(gh api "repos/$REPO/actions/runs/$run" --jq '[.path, .event, .status, .conclusion] | join(" ")') || continue
  if [ "$verdict" = ".github/workflows/ci-pipeline.yml pull_request completed success" ]; then
    echo "Tree $tree passed in https://github.com/$REPO/actions/runs/$run" >&2
    echo "tested=true"
    names=$(gh api "repos/$REPO/actions/runs/$run/artifacts?per_page=100" --jq '.artifacts[].name') || names=""
    for suite in e2e stories mobile; do
      if grep -qx "tested-suite-$suite" <<<"$names"; then echo "$suite=true"; else echo "$suite=false"; fi
    done
    exit 0
  fi
done
run_everything "no green pull request run tested tree $tree"
