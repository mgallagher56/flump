#!/usr/bin/env bash
# Prints tested=true (and e2e, stories, mobile) when a release pull request changes nothing but
# version numbers and changelogs, and tested=false otherwise (22 Dec 2026).
#
# release-please rewrites its pull request after every merge, often twice, and each rewrite ran
# every check on code main's own run was already testing: 18% of a busy afternoon's minutes. The
# release pull request leaves no tested-tree artifact, so its merge runs everything on main, and
# Railway waits for that run before it deploys.
#
# So this pull request being green says nothing about main: look at main's own run before merging it.
#
# Any other file, any other changed line, a cut-off diff or any error prints tested=false.
# Needs GH_TOKEN, REPO and PR. Tested by scripts/release-only.test.ts.
set -uo pipefail

verdict=$(gh api "repos/$REPO/pulls/$PR/files?per_page=100" --jq '
  def versions_only: . as $file | (.patch // "+") | split("\n") | map(select(test("^[+-]")))
    | length == $file.changes and length > 0
      and all(test("^[+-] +\"(version|(apps|packages)/[a-z0-9-]+)\": \"[0-9]+\\.[0-9]+\\.[0-9]+\",?$"));
  length > 0 and length < 100 and all(.[];
    .status == "modified" and (
      (.filename | test("^(apps|packages)/[a-z0-9-]+/CHANGELOG\\.md$")) or
      ((.filename | test("^(\\.release-please-manifest\\.json|bun\\.lock|(apps|packages)/[a-z0-9-]+/package\\.json)$")) and versions_only)))
') || verdict=false

if [ "$verdict" = "true" ]; then
  printf '%s=true\n' tested e2e stories mobile
else
  echo "Running everything: more than versions and changelogs changed, or the files could not be read" >&2
  echo "tested=false"
fi
