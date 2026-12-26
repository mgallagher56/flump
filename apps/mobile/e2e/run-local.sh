#!/usr/bin/env bash
# Runs the Android Maestro flows on your own machine, against the e2e fixture server. Android e2e is
# not in CI (owner, 4 December 2026): this is the one way to run it. From the repo root:
#
#   bun run test:e2e:android [light|dark|both] [full|tablet|site|smoke|<flow>,<flow>...] [--rebuild]
#
# Defaults: light, full. "both full" is what CI used to run on main. --rebuild prebuilds the native
# project even when nothing native changed. Needs an Android emulator already booted (Android
# Studio's Device Manager), ANDROID_HOME set to the Android SDK, its adb on PATH and a JDK 17.
# Maestro is installed at the pinned version on first use if it is not on PATH.
#
# Several runs can go at once, from one checkout or several (run-claims.sh): each claims a booted
# emulator no other run holds (ANDROID_SERIAL picks one) and its own ports for Metro and the fixture
# server, so a run never stops or answers for another. A Metro you started by hand on 8081 is left
# alone.
#
# What it does, in order: claims the emulator and ports; then, taking turns with any other run in
# this checkout, builds the shared packages, prebuilds the Android project when something native
# changed (prebuild-android.sh), checks the backup rules leave out the secure store and builds the
# debug APK for the emulator's CPU, copied into the run's folder. It starts the fixture server and a
# Metro that reads no .env file on the claimed ports, then runs every flow with
# run-android-flows.sh. Screenshots, JUnit reports and logs go to E2E_OUT (default: a new temporary
# folder, printed at the end). The fixture server and Metro are stopped and the claims let go when
# it exits.
set -euo pipefail

usage="usage: run-local.sh [light|dark|both] [full|tablet|site|smoke|<flow>,<flow>...] [--rebuild]"
rebuild=""
positional=()
for arg in "$@"; do
  if [ "$arg" = --rebuild ]; then rebuild=--rebuild; else positional+=("$arg"); fi
done
theme_arg="${positional[0]:-light}"
flow_set="${positional[1]:-full}"
case "$theme_arg" in
  light | dark) themes="$theme_arg" ;;
  both) themes="light dark" ;;
  *) echo "Unknown theme ${theme_arg}. ${usage}" >&2; exit 2 ;;
esac
# Flow names joined by commas run just those flows. Each must be a flow, checked here so a
# misspelt name stops before minutes of building (run-android-flows.sh checks again).
case "$flow_set" in
  full | tablet | site | smoke) ;;
  *)
    IFS=, read -ra flow_names <<< "$flow_set"
    flows_dir="$(cd "$(dirname "$0")" && pwd)/flows"
    [ "${#flow_names[@]}" -gt 0 ] || flow_names=("")
    for name in "${flow_names[@]}"; do
      if [[ ! $name =~ ^[a-z0-9-]+$ ]] || [ ! -f "$flows_dir/${name}.yaml" ]; then
        echo "Unknown flow set ${flow_set}. ${usage}" >&2
        exit 2
      fi
    done
    ;;
esac

root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"

command -v adb >/dev/null 2>&1 || {
  echo "adb is not on PATH: add the Android SDK's platform-tools (Android Studio installs it)." >&2
  exit 1
}
# Gradle finds the SDK through ANDROID_HOME (or a local.properties that prebuild --clean removes):
# without it the build fails minutes in with "SDK location not found".
if [ -z "${ANDROID_HOME:-}" ] || [ ! -d "${ANDROID_HOME}" ]; then
  echo "ANDROID_HOME is not set to the Android SDK folder: export ANDROID_HOME=\"\$HOME/Library/Android/sdk\"" >&2
  echo "(Android Studio's default on a Mac; Settings > Languages & Frameworks > Android SDK shows yours)." >&2
  exit 1
fi
# shellcheck source=apps/mobile/e2e/run-claims.sh
source apps/mobile/e2e/run-claims.sh
pids=()
metro_pid=""
cleanup() {
  # Metro's children outlive the bunx that started them: stop what this run's Metro started, while
  # they can still be traced back to it, then the servers themselves.
  if [ -n "$metro_pid" ]; then stop_own_listener "$METRO_PORT" "$metro_pid"; fi
  for pid in ${pids[@]+"${pids[@]}"}; do kill "$pid" 2>/dev/null || true; done
  release_claims
}
trap cleanup EXIT

# The reader takes all its input (no early exit): under pipefail a reader that stops early can kill
# adb with SIGPIPE.
booted=()
while IFS= read -r serial; do booted+=("$serial"); done < <(
  adb devices | tr -d '\r' | awk '$1 ~ /^emulator-/ && $2 == "device" { print $1 }'
)
if [ "${#booted[@]}" = 0 ]; then
  echo "No booted emulator: start one in Android Studio's Device Manager, then run this again." >&2
  exit 1
fi
if [ -n "${ANDROID_SERIAL:-}" ] && [[ " ${booted[*]} " != *" ${ANDROID_SERIAL} "* ]]; then
  echo "ANDROID_SERIAL ${ANDROID_SERIAL} is not a booted emulator (see adb devices)." >&2
  exit 1
fi
ANDROID_SERIAL="$(claim_device android "${ANDROID_SERIAL:-}" "${booted[@]}")"
claims_record_device android "$ANDROID_SERIAL"
# Every adb call from here on, this script's and run-android-flows.sh's, goes to this emulator.
export ANDROID_SERIAL
claim_ports
echo "Running on ${ANDROID_SERIAL}, Metro on port ${METRO_PORT}, fixture server on ${FIXTURE_PORT}"

if ! command -v maestro >/dev/null 2>&1; then
  maestro_dir="${XDG_CACHE_HOME:-$HOME/.cache}/flump/maestro-cli"
  if [ ! -x "$maestro_dir/maestro/bin/maestro" ]; then
    bash apps/mobile/e2e/install-maestro.sh "$maestro_dir"
  fi
  export PATH="$maestro_dir/maestro/bin:$PATH"
fi

out="${E2E_OUT:-$(mktemp -d "${TMPDIR:-/tmp}/flump-mobile-e2e.XXXXXX")}"
mkdir -p "$out/logs" "$out/tmp"

# The fixture server's own made-up values (E12 S2a), as eas.json's e2e profile but on this run's
# port. No real WorkOS id or address. EXPO_NO_DOTENV keeps your .env.local out of this Metro.
export EXPO_NO_DOTENV=1
export EXPO_PUBLIC_API_URL="http://10.0.2.2:${FIXTURE_PORT}"
export EXPO_PUBLIC_WORKOS_API_URL="http://10.0.2.2:${FIXTURE_PORT}"
export EXPO_PUBLIC_WORKOS_CLIENT_ID=client_e2e_fixture
export EXPO_PUBLIC_MARKETING_URL=https://flump.example
export EXPO_PUBLIC_WEB_APP_URL=https://app.flump.example

claim_build "$root"
echo "Building the shared packages"
bunx turbo run build --filter=@flump/mobile^...

bash apps/mobile/e2e/prebuild-android.sh apps/mobile ${rebuild:+"$rebuild"}

# Storage design (E12 S2a): Auto Backup and device transfer must leave out the secure store.
bun scripts/check-android-backup.ts apps/mobile/android

abi="$(adb shell getprop ro.product.cpu.abi | tr -d '\r')"
# A debug build loads its JavaScript from 10.0.2.2 (the computer, from the emulator) on the port it
# is built with, 8081 unless told: the user build an emulator runs lets no adb call change either,
# so the APK is built with this run's Metro port. The emulator can then reach no other run's Metro.
echo "Building the debug APK for ${abi}, loading from Metro on port ${METRO_PORT}"
(cd apps/mobile/android && ./gradlew :app:assembleDebug -PreactNativeArchitectures="$abi" \
  -PreactNativeDevServerPort="$METRO_PORT")
# This run's own copy: another run's build in this checkout may replace the original.
apk="$out/app-debug.apk"
cp "$root/apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk" "$apk"
release_build "$root"

# Metro keeps its cache in the system temporary folder and --clear empties it: each run gets its
# own, so one run's start cannot empty the cache another Metro is reading.
claims_ports_free
bun apps/mobile/e2e/fixture-server/main.ts > "$out/logs/fixture-server.log" 2>&1 &
fixture_pid="$!"
pids+=("$fixture_pid")
(cd apps/mobile && CI=1 TMPDIR="$out/tmp" exec bunx expo start --port "$METRO_PORT" --clear) > "$out/logs/metro.log" 2>&1 &
metro_pid="$!"
pids+=("$metro_pid")

up=0
for _ in $(seq 1 90); do
  # Only this run's servers count: if either has exited, whatever answers on its port is not ours.
  if ! kill -0 "$fixture_pid" 2> /dev/null || ! kill -0 "$metro_pid" 2> /dev/null; then
    break
  fi
  if curl -fsS "http://127.0.0.1:${FIXTURE_PORT}/v1/app/client-policy" > /dev/null 2>&1 \
    && curl -fsS "http://127.0.0.1:${METRO_PORT}/status" 2>/dev/null | grep -q packager-status:running; then
    up=1
    break
  fi
  sleep 2
done
if [ "$up" != 1 ]; then
  echo "The fixture server or Metro did not start; see ${out}/logs" >&2
  exit 1
fi

status=0
bash apps/mobile/e2e/run-android-flows.sh "$apk" "$out" "$themes" "$flow_set" || status=$?
echo "Screenshots, reports and logs: ${out}"
exit "$status"
