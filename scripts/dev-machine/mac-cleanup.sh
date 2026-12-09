#!/bin/bash
# mac-cleanup.sh: the owner's Mac keeps itself clear of finished Flump worktrees and stale build caches.
#
#   mac-cleanup.sh [--dry-run]   tidy up once; --dry-run only logs what it would do
#
# Runs from launchd every three hours (install-mac-cleanup.sh). Owner's Mac only: it refuses in CI.
#
# Worktrees. A linked worktree of the Flump checkout goes only when every one of these holds:
#   - its PR is merged or closed (looked up by branch, or by commit for a detached HEAD);
#   - its HEAD is on GitHub (on a remote branch, or the PR's own head commit);
#   - it has no tracked changes;
#   - no process has its working directory inside it;
#   - nothing in its git state changed in the last two hours.
# Untracked files that git does not ignore (notes, evidence) are moved to the External drive first;
# when the drive is not mounted the worktree is kept. Ignored files (node_modules, builds) go with it.
# The main checkout is never touched. Its test databases go via scripts/ops/clean-test-dbs.sh.
# More than three worktrees left raises a notification; nothing is removed for that alone.
#
# Caches. Xcode DerivedData folders with nothing changed for a week, Metro and haste-map caches in $TMPDIR
# older than two days, the React Native cache older than a week, and unavailable simulators.
# Simulators and emulators that exist are never deleted, booted or not. Docker data is never touched.
#
# Turn off: launchctl bootout "gui/$(id -u)/dev.flump.mac-cleanup"
set -uo pipefail

REPO="${FLUMP_REPO:-$HOME/personal/flump}"
EXTERNAL="${FLUMP_EXTERNAL:-/Volumes/External}"
ARCHIVE="$EXTERNAL/Dev/flump-worktree-archive"
SELF_DIR="$(cd "$(dirname "$0")" && pwd)"
TEST_DBS="$SELF_DIR/clean-test-dbs.sh"
[ -x "$TEST_DBS" ] || TEST_DBS="$SELF_DIR/../ops/clean-test-dbs.sh"
WORKTREE_CAP=3
QUIET_MINUTES=120
LOW_SPACE_GB=15
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

dry_run=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) dry_run=1 ;;
    *) echo "usage: mac-cleanup.sh [--dry-run]" >&2; exit 2 ;;
  esac
done

if [ -n "${CI:-}${GITHUB_ACTIONS:-}" ] || [ "$(uname -s)" != Darwin ]; then
  echo "mac-cleanup: refusing: this is for the owner's Mac only" >&2
  exit 1
fi

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }
run() {
  if [ "$dry_run" = 1 ]; then log "would: $*"; else "$@"; fi
}
free_gb() { df -g "$HOME" | awk 'NR==2{print $4}'; }
notify() {
  [ "$dry_run" = 1 ] && return
  osascript -e "display notification \"$1\" with title \"Flump clean-up\"" >/dev/null 2>&1 || true
}
external_ready() { [ -d "$EXTERNAL" ] && [ -w "$EXTERNAL" ] && mount | grep -q " on $EXTERNAL "; }

# True when a process has its working directory at or under $1.
in_use() {
  lsof -a -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | grep -qF -- "$1"
}

# True when the worktree's git state (index, HEAD) changed in the last QUIET_MINUTES.
recently_active() {
  local gitdir
  gitdir="$(git -C "$1" rev-parse --absolute-git-dir 2>/dev/null)" || return 0
  [ -n "$(find "$gitdir/index" "$gitdir/HEAD" -mmin "-$QUIET_MINUTES" 2>/dev/null)" ]
}

# Prints "STATE HEADSHA" for the worktree's PR, or nothing when there is none.
pr_for() {
  local wt="$1" branch="$2" sha="$3"
  if [ "$branch" != HEAD ]; then
    (cd "$REPO" && gh pr list --head "$branch" --state all --limit 1 \
      --json state,headRefOid --jq '.[0] | select(.) | "\(.state) \(.headRefOid)"' 2>/dev/null)
  else
    (cd "$REPO" && gh pr list --search "$sha" --state all --limit 1 \
      --json state,headRefOid --jq '.[0] | select(.) | "\(.state) \(.headRefOid)"' 2>/dev/null)
  fi
}

clean_worktree() {
  local wt="$1" branch sha pr state pr_sha untracked name
  [ -d "$wt" ] || return
  branch="$(git -C "$wt" rev-parse --abbrev-ref HEAD 2>/dev/null)" || return
  sha="$(git -C "$wt" rev-parse HEAD 2>/dev/null)" || return
  name="$(basename "$wt")"

  if in_use "$wt"; then log "keep $wt: a process is working in it"; return; fi
  if recently_active "$wt"; then log "keep $wt: active in the last $QUIET_MINUTES minutes"; return; fi
  if [ -n "$(git -C "$wt" status --porcelain --untracked-files=no 2>/dev/null)" ]; then
    log "keep $wt: uncommitted changes"; return
  fi
  pr="$(pr_for "$wt" "$branch" "$sha")"
  state="${pr%% *}"; pr_sha="${pr##* }"
  case "$state" in
    MERGED|CLOSED) ;;
    "") log "keep $wt: no PR found"; return ;;
    *) log "keep $wt: PR is $state"; return ;;
  esac
  if [ "$pr_sha" != "$sha" ] && [ -z "$(git -C "$REPO" branch -r --contains "$sha" 2>/dev/null)" ]; then
    log "keep $wt: HEAD $sha is not on GitHub"; return
  fi

  untracked="$(git -C "$wt" ls-files --others --exclude-standard --directory 2>/dev/null)"
  if [ -n "$untracked" ]; then
    if ! external_ready; then log "keep $wt: untracked files and the External drive is not mounted"; return; fi
    local dest="$ARCHIVE/$name-$(date +%Y%m%d-%H%M%S)"
    log "archive untracked files of $wt to $dest"
    if [ "$dry_run" = 0 ]; then
      mkdir -p "$dest" || { log "keep $wt: could not create $dest"; return; }
      (cd "$wt" && printf '%s\n' "$untracked" | rsync -a -r --files-from=- ./ "$dest/") \
        || { log "keep $wt: archive copy failed"; return; }
    fi
  fi

  log "remove $wt ($branch, PR $state, $(du -sh "$wt" 2>/dev/null | cut -f1))"
  run git -C "$REPO" worktree remove --force "$wt" || { log "could not remove $wt"; return; }
  if [ -x "$TEST_DBS" ]; then
    if [ "$dry_run" = 1 ]; then run "$TEST_DBS" "$wt"; else "$TEST_DBS" "$wt" || true; fi
  fi
}

log "start: $(free_gb) GB free$([ "$dry_run" = 1 ] && echo ', dry run')"

if [ -d "$REPO/.git" ]; then
  main="$(cd "$REPO" && pwd -P)"
  git -C "$REPO" fetch --quiet --prune origin 2>/dev/null || log "fetch failed; judging from local refs"
  git -C "$REPO" worktree list --porcelain | sed -n 's/^worktree //p' | while IFS= read -r wt; do
    [ "$wt" = "$main" ] && continue
    clean_worktree "$wt"
  done
  run git -C "$REPO" worktree prune
  left="$(git -C "$REPO" worktree list --porcelain | grep -c '^worktree ')"
  left=$((left - 1))
  if [ "$left" -gt "$WORKTREE_CAP" ]; then
    log "warning: $left worktrees, more than the cap of $WORKTREE_CAP"
    notify "$left Flump worktrees are open, more than $WORKTREE_CAP."
  fi
else
  log "no checkout at $REPO; skipping worktrees"
fi

# DerivedData may live on the External drive through a symlink: skip it when the target is missing.
dd="$HOME/Library/Developer/Xcode/DerivedData"
if [ -d "$dd/" ]; then
  find "$dd/" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | while IFS= read -r d; do
    [ -n "$(find "$d" -maxdepth 3 -mtime -7 -print -quit 2>/dev/null)" ] && continue
    log "remove stale DerivedData $(basename "$d")"; run rm -rf "$d"
  done
fi
tmp="${TMPDIR:-/tmp}"
find "$tmp" -maxdepth 1 \( -name 'metro-*' -o -name 'haste-map-*' \) -mtime +2 2>/dev/null | while IFS= read -r d; do
  log "remove stale $(basename "$d")"; run rm -rf "$d"
done
rn="$HOME/Library/Caches/ReactNative"
if [ -d "$rn" ] && [ -n "$(find "$rn" -maxdepth 0 -mtime +7 2>/dev/null)" ]; then
  log "remove React Native cache"; run rm -rf "$rn"
fi
if command -v xcrun >/dev/null 2>&1; then run xcrun simctl delete unavailable 2>/dev/null || true; fi
if [ -x "$TEST_DBS" ]; then
  if [ "$dry_run" = 1 ]; then "$TEST_DBS" --dry-run --orphans || true; else "$TEST_DBS" --orphans || true; fi
fi

free="$(free_gb)"
log "done: $free GB free"
if [ "$free" -lt "$LOW_SPACE_GB" ]; then notify "Only $free GB free on the Mac after clean-up."; fi
