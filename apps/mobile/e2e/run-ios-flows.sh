#!/usr/bin/env bash
# Runs Maestro flows on a booted iPhone simulator, once per theme: the iOS twin of
# run-android-flows.sh. Called by run-local-ios.sh (bun run test:e2e:ios) once the fixture server
# and Metro are up. The Flump development build must already be installed on the simulator; this
# never boots, creates or erases a device.
#
#   bash apps/mobile/e2e/run-ios-flows.sh <output-dir> <themes> <flow-set>
#
# <themes> is "light", "dark" or "light dark"; <flow-set> is "full" (every flow), "tablet"
# (the flows in flows-tablet, for an iPad or Android tablet; never part of "full"), "smoke"
# (engine-check and sign-in) or flow names joined by commas, such as "budget,debt".
#
# METRO_PORT and FIXTURE_PORT are the run's Metro and fixture server on this computer
# (run-local-ios.sh claims them; 8081 and 8787 when unset).
#
# Flake policy: no retries. A failed flow fails the run; screenshots and Maestro's logs are in
# <output-dir> to read why.
set -euo pipefail

usage="usage: run-ios-flows.sh <output-dir> <themes> <flow-set>"
out="${1:?$usage}"
themes="${2:?$usage}"
flow_set="${3:?$usage}"
flows="$(cd "$(dirname "$0")" && pwd)/flows"

for theme in $themes; do
  case "$theme" in light | dark) ;; *) echo "Unknown theme ${theme}" >&2; exit 2 ;; esac
done
if [ -z "${themes// /}" ]; then echo "No theme given" >&2; exit 2; fi
case "$flow_set" in
  full) run_flows=("$flows"/*.yaml) ;;
  tablet) run_flows=("${flows}-tablet"/*.yaml) ;;
  smoke) run_flows=("$flows/engine-check.yaml" "$flows/sign-in.yaml") ;;
  *)
    run_flows=()
    IFS=, read -ra names <<< "$flow_set"
    for name in ${names[@]+"${names[@]}"}; do
      if [[ ! $name =~ ^[a-z0-9-]+$ ]] || [ ! -f "$flows/${name}.yaml" ]; then
        echo "Unknown flow set ${flow_set}" >&2
        exit 2
      fi
      run_flows+=("$flows/${name}.yaml")
    done
    if [ "${#run_flows[@]}" = 0 ]; then echo "Unknown flow set ${flow_set}" >&2; exit 2; fi
    ;;
esac

export MAESTRO_CLI_NO_ANALYTICS=1
export MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
# Maestro runs on Java. A Mac with Android Studio has its bundled JDK; a JAVA_HOME already set wins.
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
# Maestro builds and starts its XCUITest driver on the simulator before the first flow. That takes
# longer than Maestro's 120 s default on a simulator that has just booted or had its driver removed
# (9 December 2026), which is a start-up cost, not a flow waiting on the app.
export MAESTRO_DRIVER_STARTUP_TIMEOUT="${MAESTRO_DRIVER_STARTUP_TIMEOUT:-240000}"

# The simulator: IOS_UDID when set, otherwise the first booted one. Always passed with --device, so
# a booted Android emulator cannot take the run.
udid="${IOS_UDID:-}"
if [ -z "$udid" ]; then
  udid="$(xcrun simctl list devices booted | sed -n 's/.*(\([0-9A-F-]\{36\}\)) (Booted).*/\1/p' | head -n 1)"
fi
if [ -z "$udid" ]; then
  echo "No booted iPhone simulator: boot one, or set IOS_UDID" >&2
  exit 1
fi
app_id=app.flump.mobile
if ! xcrun simctl get_app_container "$udid" "$app_id" > /dev/null 2>&1; then
  echo "The Flump development build is not installed on ${udid}: build and install it first" >&2
  exit 1
fi

metro_port="${METRO_PORT:-8081}"
fixture_port="${FIXTURE_PORT:-8787}"

# React Native's debug build asks for its JavaScript at localhost:8081 unless the RCT_jsLocation
# default names another address. Every simulator shares the Mac's network, so without it every
# simulator would reach the one Metro on port 8081. It is set in the simulator's global domain, not
# the app's: each flow's clearState empties the app's own preferences. The simulator's appearance
# and this default are put back as they were when the run ends, even after a failure.
saved_appearance="$(xcrun simctl ui "$udid" appearance)"
saved_js_location="$(xcrun simctl spawn "$udid" defaults read -g RCT_jsLocation 2> /dev/null || true)"
# A value on a run's port range was left by a run that was killed before it could put it back.
if [[ $saved_js_location =~ ^localhost:(808[2-9]|809[0-9]|81[0-2][0-9]|813[01])$ ]]; then saved_js_location=""; fi
# Flows open flump:// links with Maestro's openLink, which on iOS is `xcrun simctl openurl`. iOS
# asks "Open in Flump?" the first time a sender opens a scheme, and that sender here is the
# simulator's bridge, not the app or a person. The answer is kept in the simulator's
# launchservices.schemeapproval preferences; Expo writes it when it opens a link itself, so a
# simulator used with `expo run:ios` never asks, but one that only had the build installed does,
# and the alert stays up over every later flow. The runner gives the approval itself, as Expo
# does, and puts the setting back at the end.
approval_domain=com.apple.launchservices.schemeapproval
approval_key="com.apple.CoreSimulator.CoreSimulatorBridge-->flump"
saved_approval="$(xcrun simctl spawn "$udid" defaults read "$approval_domain" "$approval_key" 2> /dev/null || true)"
restore_simulator() {
  if [ -n "$saved_approval" ]; then
    xcrun simctl spawn "$udid" defaults write "$approval_domain" "$approval_key" "$saved_approval" || true
  else
    xcrun simctl spawn "$udid" defaults delete "$approval_domain" "$approval_key" 2> /dev/null || true
  fi
  case "$saved_appearance" in
    light | dark) xcrun simctl ui "$udid" appearance "$saved_appearance" || true ;;
  esac
  if [ -n "$saved_js_location" ]; then
    xcrun simctl spawn "$udid" defaults write -g RCT_jsLocation "$saved_js_location" || true
  else
    xcrun simctl spawn "$udid" defaults delete -g RCT_jsLocation 2> /dev/null || true
  fi
}
trap restore_simulator EXIT
xcrun simctl spawn "$udid" defaults write -g RCT_jsLocation "localhost:${metro_port}"
xcrun simctl spawn "$udid" defaults write "$approval_domain" "$approval_key" "$app_id"

mkdir -p "$out"
failed=0

# Each flow's launchApp stops the app itself; stopping it here first means a flow that failed
# midway (an alert left up, a sheet open) hands nothing to the next one. `terminate` fails when the
# app is not running, which is the state wanted.
stop_app() {
  xcrun simctl terminate "$udid" "$app_id" 2> /dev/null || true
}

for theme in $themes; do
  stop_app
  xcrun simctl ui "$udid" appearance "$theme"
  # The theme is set before any flow starts; a mismatch is a runner fault, not a flaky flow.
  if [ "$(xcrun simctl ui "$udid" appearance)" != "$theme" ]; then
    echo "Appearance did not switch to ${theme}" >&2
    exit 1
  fi
  mkdir -p "$out/$theme"
  # One flow at a time. A failed flow does not stop the others: the run still fails once they have
  # all run.
  for flow in "${run_flows[@]}"; do
    name="${flow##*/}"; name="${name%.yaml}"
    stop_app
    # takeScreenshot writes to the working directory.
    if ! (cd "$out/$theme" && maestro --device "$udid" test \
      --format junit --output "$out/$theme/${name}.xml" \
      --test-output-dir "$out/$theme" -e THEME="$theme" -e FIXTURE_PORT="$fixture_port" "$flow"); then
      echo "Flow ${name} failed in ${theme}" >&2
      failed=1
    fi
  done
  # Every takeScreenshot in a flow that ran must have left its file, as on Android.
  written=$'\n'
  while IFS= read -r path; do written+="${path##*/}"$'\n'; done < <(find "$out/$theme" -name "*-${theme}.png")
  for shot in $(sed -n 's/^- takeScreenshot: \(.*\)-\${THEME}$/\1/p' "${run_flows[@]}"); do
    if [[ $written != *$'\n'"${shot}-${theme}.png"$'\n'* ]]; then
      echo "Missing screenshot ${shot}-${theme}.png" >&2
      failed=1
    fi
  done
done

exit "$failed"
