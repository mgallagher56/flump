#!/usr/bin/env bash
# Runs check:laws on a pull request merged into main as it is now, and again if main moves while it
# runs. A re-run of the workflow checks out the merge made at the pull request's last push, so the
# merge is made here instead. Needs HEAD_SHA, the pull request's last commit.
# Tested by scripts/repo-rules.test.ts.
set -euo pipefail

fetch_main() {
  # Joined, because set -e does not reach inside $(...): a failed fetch must not pass for no change.
  git fetch --quiet origin +refs/heads/main:refs/remotes/origin/main && git rev-parse origin/main
}

# A function, so that bash has read all of it before git replaces this file.
main() {
  local tested latest
  latest=$(fetch_main)
  while [ "${tested:-}" != "$latest" ]; do
    tested=$latest
    echo "Checking ${HEAD_SHA:0:8} on main at ${tested:0:8}"
    git checkout --quiet --force --detach "$HEAD_SHA"
    # check:laws builds packages, and the types it reads come from a build when there is one. So a
    # build left by the last round, made from an older main, would be checked in place of the code.
    rm -rf packages/*/dist
    if ! git -c user.name=ci -c user.email=ci@localhost merge --quiet --no-edit "$tested"; then
      echo "::error title=Clashes with main::This branch no longer merges into main. Rebase it on main and push."
      exit 1
    fi
    bun install --frozen-lockfile --ignore-scripts
    bun run --filter './apps/*' --filter './packages/*' prepare
    if ! bun run check:laws; then
      echo "::error title=Repo rules::check:laws fails on this branch merged into main at ${tested:0:8}. If it passes on the branch alone, main has moved: rebase on main, then fix it."
      exit 1
    fi
    latest=$(fetch_main)
  done
}

main
exit 0
