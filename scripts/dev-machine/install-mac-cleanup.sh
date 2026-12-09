#!/bin/bash
# install-mac-cleanup.sh: schedule mac-cleanup.sh on the owner's Mac with launchd.
#
#   install-mac-cleanup.sh             install or update, then run it once
#   install-mac-cleanup.sh --uninstall stop it and remove the job
#
# Copies mac-cleanup.sh and scripts/ops/clean-test-dbs.sh to ~/Library/Application Support/flump-cleanup,
# so the job does not depend on any worktree, and loads a LaunchAgent that runs every three hours
# and at login. Log: ~/Library/Logs/flump-cleanup.log.
set -euo pipefail

LABEL="dev.flump.mac-cleanup"
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/Library/Application Support/flump-cleanup"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/flump-cleanup.log"
DOMAIN="gui/$(id -u)"

launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
if [ "${1:-}" = "--uninstall" ]; then
  rm -f "$PLIST"
  rm -rf "$DEST"
  echo "flump clean-up job removed"
  exit 0
fi

mkdir -p "$DEST" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cp "$HERE/mac-cleanup.sh" "$HERE/../ops/clean-test-dbs.sh" "$DEST/"
chmod +x "$DEST/mac-cleanup.sh" "$DEST/clean-test-dbs.sh"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$DEST/mac-cleanup.sh</string></array>
  <key>StartInterval</key><integer>10800</integer>
  <key>RunAtLoad</key><true/>
  <key>LowPriorityIO</key><true/>
  <key>Nice</key><integer>10</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST

launchctl bootstrap "$DOMAIN" "$PLIST"
echo "flump clean-up job installed: every three hours and at login, log at $LOG"
