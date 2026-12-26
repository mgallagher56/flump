#!/usr/bin/env bash
# Runs Maestro flows on the booted Android emulator, once per theme (E12 S2c).
# Called by run-local.sh (bun run test:e2e:android) once the emulator, fixture server and Metro are up.
#
#   bash apps/mobile/e2e/run-android-flows.sh <debug-apk> <output-dir> <themes> <flow-set>
#
# <themes> is "light", "dark" or "light dark"; <flow-set> is "full" (every flow), "tablet"
# (the flows in flows-tablet, for an iPad or Android tablet; never part of "full"), "site" (the
# website's phone pictures, flows-site; never part of "full"), "smoke"
# (engine-check and sign-in) or flow names joined by commas, such as "budget,debt" (to rerun the
# flows a change touches without the whole set).
#
# The emulator is ANDROID_SERIAL, or the first booted one from `adb devices`, exported so every adb
# call goes to it. FIXTURE_PORT is the run's fixture server on this computer (run-local.sh claims
# it; 8787 when unset).
#
# Flake policy: no retries. A failed flow fails the job; screenshots and Maestro's logs are in
# <output-dir> to read why.
set -euo pipefail

usage="usage: run-android-flows.sh <debug-apk> <output-dir> <themes> <flow-set>"
apk="${1:?$usage}"
out="${2:?$usage}"
themes="${3:?$usage}"
flow_set="${4:?$usage}"
flows="$(cd "$(dirname "$0")" && pwd)/flows"

for theme in $themes; do
  case "$theme" in light | dark) ;; *) echo "Unknown theme ${theme}" >&2; exit 2 ;; esac
done
if [ -z "${themes// /}" ]; then echo "No theme given" >&2; exit 2; fi
case "$flow_set" in
  full) run_flows=("$flows"/*.yaml) ;;
  tablet) run_flows=("${flows}-tablet"/*.yaml) ;;
  site) run_flows=("${flows}-site"/*.yaml) ;;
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

# One emulator for the whole run, Maestro and every adb call alike: with two devices attached, adb
# with no serial refuses ("more than one device"), and Maestro without --device could pick an iOS
# simulator or another run's emulator.
if [ -z "${ANDROID_SERIAL:-}" ]; then
  # The reader takes all its input (no early `exit` or `grep -q`): under pipefail a reader that
  # stops early can kill the writer with SIGPIPE, and the pipeline then fails with 141.
  ANDROID_SERIAL="$(adb devices | tr -d '\r' | awk '$1 ~ /^emulator-/ && $2 == "device" && !found { found = $1 } END { print found }')"
fi
if [ -z "$ANDROID_SERIAL" ]; then
  echo "No booted emulator: boot one, or set ANDROID_SERIAL" >&2
  exit 1
fi
export ANDROID_SERIAL
fixture_port="${FIXTURE_PORT:-8787}"

# Android's three animation scales at 0 for the run (Developer options, "Remove animations"), put
# back as they were when it ends. React Native reads a transition scale of 0 as Reduce motion, so
# the page titles' drifting orbs stand still. While they drifted the screen never settled, and
# Maestro waits up to about 10 s for it to settle after every swipe and tap: the long Budget, Debt
# and Mortgage pages got one or two swipes into a 15 s scrollUntilVisible and timed out with the
# element on screen (4 December 2026). No flow checks motion; Jest covers it.
animation_scales=(window_animation_scale transition_animation_scale animator_duration_scale)
saved_scales=()
for scale in "${animation_scales[@]}"; do
  saved_scales+=("$(adb shell settings get global "$scale" | tr -d '\r')")
done
restore_setting() {
  # Android answers "null" for a setting never set; nothing at all is treated the same.
  if [ "$2" = null ] || [ -z "$2" ]; then
    adb shell settings delete global "$1" > /dev/null || true
  else
    adb shell settings put global "$1" "$2" || true
  fi
}
restore_scales() {
  local i
  for i in "${!animation_scales[@]}"; do
    restore_setting "${animation_scales[$i]}" "${saved_scales[$i]}"
  done
}
# Sign-in opens the fixture server's authorize page in Chrome, at an address on the local network
# (10.0.2.2). A Chrome built for Android 17 asks for a permission first: the Play Store updated an
# emulator's Chrome from 149 to 159 on its own on 22 December 2026, and every sign-in then stopped
# at ERR_LOCAL_NETWORK_PERMISSION_MISSING. The runner gives it, and takes it back at the end.
chrome_id=com.android.chrome
local_network=android.permission.ACCESS_LOCAL_NETWORK
chrome_granted=0
# The website's pictures show the same status bar whatever the emulator's clock and signal say.
demo_status_bar() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" > /dev/null; }
saved_demo_allowed="$(adb shell settings get global sysui_demo_allowed | tr -d '\r')"
restore_emulator() {
  restore_scales
  if [ "$flow_set" = site ]; then
    demo_status_bar exit || true
    restore_setting sysui_demo_allowed "$saved_demo_allowed"
    adb shell cmd statusbar send-disable-flag none || true
  fi
  if [ "$chrome_granted" = 1 ]; then adb shell pm revoke "$chrome_id" "$local_network" || true; fi
}
trap restore_emulator EXIT
# The first line is the Chrome in use; an update's factory version is listed after it.
chrome_state="$(adb shell dumpsys package "$chrome_id" | tr -d '\r' | sed -n "s/.*${local_network}: granted=\([a-z]*\).*/\1/p" | sed -n 1p)"
if [ "$chrome_state" = false ]; then
  adb shell pm grant "$chrome_id" "$local_network"
  chrome_granted=1
fi
for scale in "${animation_scales[@]}"; do
  adb shell settings put global "$scale" 0
  if [ "$(adb shell settings get global "$scale" | tr -d '\r')" != 0 ]; then
    echo "Could not turn off the emulator's ${scale}" >&2
    exit 1
  fi
done

if [ "$flow_set" = site ]; then
  adb shell settings put global sysui_demo_allowed 1
  demo_status_bar enter
  demo_status_bar clock -e hhmm 0941
  demo_status_bar battery -e level 100 -e plugged false
  demo_status_bar network -e wifi show -e level 4 -e fully true
  demo_status_bar network -e mobile hide
  demo_status_bar notifications -e visible false
  # Android 17's demo mode leaves notification icons beside the clock ("Set a screen lock").
  adb shell cmd statusbar send-disable-flag notification-icons
fi

mkdir -p "$out"
app_id=io.flump.app
failed=0

# Stops the app and waits until Android has destroyed its screens. Every flow starts with
# clearState (pm clear). On an app whose screen is still live, pm clear removes the task and waits
# for the screen to be destroyed; when that wait times out about a second later, Android kills the
# app's process again, which by then is the one the flow has just launched: a black screen for
# 3 minutes (CI runs 45649031045 and 45656969886, two different flows). With the app stopped and
# its screens gone first, there is nothing for that removal to wait on. So the runner calls this
# before every flow and every theme switch. Not a retry: if the screens are still there after 10 s,
# the run fails.
stop_app_and_settle() {
  adb shell am force-stop "$app_id"
  # SETTLE_TRIES is for the script's own test only; real runs use the default.
  for _ in $(seq 1 "${SETTLE_TRIES:-20}"); do
    if ! adb shell dumpsys activity activities | grep "ActivityRecord{[^}]* ${app_id}/" > /dev/null; then
      return 0
    fi
    sleep 0.5
  done
  echo "The app's screens were still alive 10 s after a force-stop" >&2
  exit 1
}

# The app is stopped before the install too. Android starts an app again when its APK is replaced
# while it is in front, as an earlier run leaves it, and that start lands after the first
# force-stop: the screens it brings back then failed the run (22 December 2026).
stop_app_and_settle
# The debug build loads its JavaScript from 10.0.2.2 (the computer, from the emulator) on the port
# it was built with: run-local.sh builds it with the run's Metro port.
adb install -r "$apk"

for theme in $themes; do
  stop_app_and_settle
  if [ "$theme" = dark ]; then adb shell cmd uimode night yes; else adb shell cmd uimode night no; fi
  # The theme is set before any flow starts; a mismatch is a runner fault, not a flaky flow.
  want=$([ "$theme" = dark ] && echo yes || echo no)
  if ! adb shell cmd uimode night | grep "Night mode: ${want}" > /dev/null; then
    echo "Night mode did not switch to ${want}" >&2
    exit 1
  fi
  mkdir -p "$out/$theme"
  # One flow at a time, so the app is stopped and settled before each flow's clearState. A failed
  # flow does not stop the others: the run still fails once they have all run.
  for flow in "${run_flows[@]}"; do
    name="${flow##*/}"; name="${name%.yaml}"
    stop_app_and_settle
    # takeScreenshot writes to the working directory.
    if ! (cd "$out/$theme" && maestro --device "$ANDROID_SERIAL" test \
      --format junit --output "$out/$theme/${name}.xml" \
      --test-output-dir "$out/$theme" -e THEME="$theme" -e FIXTURE_PORT="$fixture_port" "$flow"); then
      echo "Flow ${name} failed in ${theme}" >&2
      failed=1
    fi
  done
  # A screenshot that was not written is a failure, not a silent gap in the artifact: every
  # takeScreenshot in a flow that ran must have left its file. One listing of what was written, so
  # each name is checked without a process of its own.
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
