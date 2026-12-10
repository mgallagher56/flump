#!/usr/bin/env bash
# Runs the Maestro flows on the iPhone simulator, against the e2e fixture server: the iOS twin of
# run-local.sh. From the repo root:
#
#   bun run test:e2e:ios [light|dark|both] [full|smoke|<flow>,<flow>...]
#
# Defaults: light, full. Needs a booted iPhone simulator (IOS_UDID chooses one when several are
# booted) with the Flump development build already installed (`bunx expo run:ios`, or xcodebuild
# and `xcrun simctl install`): this never builds the native app and never boots, creates or erases
# a device. Maestro is installed at the pinned version on first use if it is not on PATH.
#
# What it does, in order: builds the shared packages, stops any Metro on port 8081 (a development
# build always loads from 8081), starts the fixture server and a Metro that reads no .env file,
# both pointed at localhost, then runs every flow with run-ios-flows.sh. Screenshots, JUnit reports
# and logs go to E2E_OUT (default: a new temporary folder, printed at the end). The fixture server
# and Metro are stopped when it exits.
set -euo pipefail

usage="usage: run-local-ios.sh [light|dark|both] [full|smoke|<flow>,<flow>...]"
theme_arg="${1:-light}"
flow_set="${2:-full}"
case "$theme_arg" in
  light | dark) themes="$theme_arg" ;;
  both) themes="light dark" ;;
  *) echo "Unknown theme ${theme_arg}. ${usage}" >&2; exit 2 ;;
esac
# Flow names joined by commas run just those flows, checked here so a misspelt name stops before
# the build (run-ios-flows.sh checks again).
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

command -v xcrun > /dev/null 2>&1 || {
  echo "xcrun is not on PATH: install Xcode and its command line tools." >&2
  exit 1
}
if [ -z "${IOS_UDID:-}" ] && ! xcrun simctl list devices booted | grep -q "(Booted)"; then
  echo "No booted iPhone simulator: boot one in Xcode's Device Hub, then run this again." >&2
  exit 1
fi

# A fixture server left over from an earlier run would answer in place of this run's.
if [ -n "$(lsof -nP -ti tcp:8787 -sTCP:LISTEN 2> /dev/null || true)" ]; then
  echo "Something already listens on port 8787 (an old fixture server?): stop it, then run this again." >&2
  exit 1
fi

if ! command -v maestro > /dev/null 2>&1; then
  maestro_dir="${XDG_CACHE_HOME:-$HOME/.cache}/flump/maestro-cli"
  if [ ! -x "$maestro_dir/maestro/bin/maestro" ]; then
    bash apps/mobile/e2e/install-maestro.sh "$maestro_dir"
  fi
  export PATH="$maestro_dir/maestro/bin:$PATH"
fi

out="${E2E_OUT:-$(mktemp -d "${TMPDIR:-/tmp}/flump-mobile-e2e-ios.XXXXXX")}"
mkdir -p "$out/logs"

# The fixture server's own made-up values, as run-local.sh, with the host the iOS simulator reaches
# the Mac by: it shares the Mac's network, so localhost (Android's 10.0.2.2 goes nowhere there).
# FIXTURE_PLATFORM gives the fixture server the same host (`appHost` in fixture-server/server.ts).
# EXPO_NO_DOTENV keeps your .env.local out of this Metro.
export EXPO_NO_DOTENV=1
export EXPO_PUBLIC_API_URL=http://localhost:8787
export EXPO_PUBLIC_WORKOS_API_URL=http://localhost:8787
export EXPO_PUBLIC_WORKOS_CLIENT_ID=client_e2e_fixture
export EXPO_PUBLIC_MARKETING_URL=https://flump.example
export EXPO_PUBLIC_WEB_APP_URL=https://app.flump.example
export FIXTURE_PLATFORM=ios

echo "Building the shared packages"
bunx turbo run build --filter=@flump/mobile^...

# Stops whatever listens on port 8081. Metro's children outlive the bunx that started them.
stop_port_8081() {
  local on_port
  on_port="$(lsof -nP -ti tcp:8081 -sTCP:LISTEN 2> /dev/null || true)"
  if [ -n "$on_port" ]; then
    # shellcheck disable=SC2086 # one process id per word
    kill $on_port 2> /dev/null || true
  fi
  # The next Metro needs the port: poll until nothing listens on it, for up to 10 s, else stop.
  local polls=0
  while [ -n "$(lsof -nP -ti tcp:8081 -sTCP:LISTEN 2> /dev/null || true)" ]; do
    polls=$((polls + 1))
    if [ "$polls" -gt 50 ]; then
      echo "Port 8081 is still in use 10 s after stopping what listened on it" >&2
      return 1
    fi
    sleep 0.2
  done
}

pids=()
cleanup() {
  for pid in ${pids[@]+"${pids[@]}"}; do kill "$pid" 2> /dev/null || true; done
  stop_port_8081
}
trap cleanup EXIT

if [ -n "$(lsof -nP -ti tcp:8081 -sTCP:LISTEN 2> /dev/null || true)" ]; then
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
    && curl -fsS http://127.0.0.1:8081/status 2> /dev/null | grep -q packager-status:running; then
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
bash apps/mobile/e2e/run-ios-flows.sh "$out" "$themes" "$flow_set" || status=$?
echo "Screenshots, reports and logs: ${out}"
exit "$status"
