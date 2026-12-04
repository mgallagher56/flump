#!/usr/bin/env bash
# Runs the Android Maestro flows on your own machine, against the e2e fixture server. Android e2e is
# not in CI (owner, 4 December 2026): this is the one way to run it. From the repo root:
#
#   bun run test:e2e:android [light|dark|both] [full|smoke|<flow>,<flow>...] [--rebuild]
#
# Defaults: light, full. "both full" is what CI used to run on main. --rebuild prebuilds the native
# project even when nothing native changed. Needs an Android emulator already booted (Android
# Studio's Device Manager), ANDROID_HOME set to the Android SDK, its adb on PATH and a JDK 17.
# Maestro is installed at the pinned version on first use if it is not on PATH.
#
# What it does, in order: builds the shared packages, prebuilds the Android project when something
# native changed (prebuild-android.sh), checks the
# backup rules leave out the secure store, builds the debug APK for the emulator's CPU, stops any
# Metro on port 8081 (a debug build always loads from 8081, so a Metro with the real settings would
# win), starts the fixture server and a Metro that reads no .env file, then runs every flow with
# run-android-flows.sh. Screenshots, JUnit reports and logs go to E2E_OUT (default: a new temporary
# folder, printed at the end). The fixture server and Metro are stopped when it exits.
set -euo pipefail

usage="usage: run-local.sh [light|dark|both] [full|smoke|<flow>,<flow>...] [--rebuild]"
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
  full | smoke) ;;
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
if [ "$(adb get-state 2>/dev/null || true)" != "device" ]; then
  echo "No booted emulator: start one in Android Studio's Device Manager, then run this again." >&2
  echo "With more than one device attached, choose the emulator with ANDROID_SERIAL (see adb devices)." >&2
  exit 1
fi

# A fixture server left over from an earlier run would answer in place of this run's.
if [ -n "$(lsof -nP -ti tcp:8787 -sTCP:LISTEN 2>/dev/null || true)" ]; then
  echo "Something already listens on port 8787 (an old fixture server?): stop it, then run this again." >&2
  exit 1
fi

if ! command -v maestro >/dev/null 2>&1; then
  maestro_dir="${XDG_CACHE_HOME:-$HOME/.cache}/flump/maestro-cli"
  if [ ! -x "$maestro_dir/maestro/bin/maestro" ]; then
    bash apps/mobile/e2e/install-maestro.sh "$maestro_dir"
  fi
  export PATH="$maestro_dir/maestro/bin:$PATH"
fi

out="${E2E_OUT:-$(mktemp -d "${TMPDIR:-/tmp}/flump-mobile-e2e.XXXXXX")}"
mkdir -p "$out/logs"

# The fixture server's own made-up values (E12 S2a), the same as eas.json's e2e profile. No real
# WorkOS id or address. EXPO_NO_DOTENV keeps your .env.local out of this Metro.
export EXPO_NO_DOTENV=1
export EXPO_PUBLIC_API_URL=http://10.0.2.2:8787
export EXPO_PUBLIC_WORKOS_API_URL=http://10.0.2.2:8787
export EXPO_PUBLIC_WORKOS_CLIENT_ID=client_e2e_fixture
export EXPO_PUBLIC_MARKETING_URL=https://flump.example
export EXPO_PUBLIC_WEB_APP_URL=https://app.flump.example

echo "Building the shared packages"
bunx turbo run build --filter=@flump/mobile^...

bash apps/mobile/e2e/prebuild-android.sh apps/mobile ${rebuild:+"$rebuild"}

# Storage design (E12 S2a): Auto Backup and device transfer must leave out the secure store.
bun scripts/check-android-backup.ts apps/mobile/android

abi="$(adb shell getprop ro.product.cpu.abi | tr -d '\r')"
echo "Building the debug APK for ${abi}"
(cd apps/mobile/android && ./gradlew :app:assembleDebug -PreactNativeArchitectures="$abi")
apk="$root/apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk"

# Stops whatever listens on port 8081. Metro's children outlive the bunx that started them. Only
# the listener: adb reverse, the emulator and DevTools hold client connections to 8081 too.
stop_port_8081() {
  local on_port
  on_port="$(lsof -nP -ti tcp:8081 -sTCP:LISTEN 2>/dev/null || true)"
  if [ -n "$on_port" ]; then
    # shellcheck disable=SC2086 # one process id per word
    kill $on_port 2>/dev/null || true
    sleep 1
  fi
}

pids=()
cleanup() {
  for pid in ${pids[@]+"${pids[@]}"}; do kill "$pid" 2>/dev/null || true; done
  stop_port_8081
}
trap cleanup EXIT

if [ -n "$(lsof -nP -ti tcp:8081 -sTCP:LISTEN 2>/dev/null || true)" ]; then
  echo "Stopping the Metro already on port 8081"
  stop_port_8081
fi

bun apps/mobile/e2e/fixture-server/main.ts > "$out/logs/fixture-server.log" 2>&1 &
pids+=("$!")
(cd apps/mobile && CI=1 exec bunx expo start --port 8081 --clear) > "$out/logs/metro.log" 2>&1 &
pids+=("$!")

up=0
for _ in $(seq 1 90); do
  if curl -fsS http://127.0.0.1:8787/v1/app/client-policy > /dev/null 2>&1 \
    && curl -fsS http://127.0.0.1:8081/status 2>/dev/null | grep -q packager-status:running; then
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
