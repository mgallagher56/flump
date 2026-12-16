#!/usr/bin/env bash
# Runs the Maestro flows on the iPhone simulator, against the e2e fixture server: the iOS twin of
# run-local.sh. From the repo root:
#
#   bun run test:e2e:ios [light|dark|both] [full|tablet|smoke|<flow>,<flow>...]
#
# Defaults: light, full. Needs a booted iPhone simulator (IOS_UDID chooses one) with the Flump
# development build already installed (`bunx expo run:ios`, or xcodebuild and `xcrun simctl
# install`): this never builds the native app and never boots, creates or erases a device. Maestro
# is installed at the pinned version on first use if it is not on PATH.
#
# Several runs can go at once, from one checkout or several (run-claims.sh): each claims a booted
# simulator no other run holds and its own ports for Metro and the fixture server, so a run never
# stops or answers for another. A Metro you started by hand on 8081 is left alone.
#
# What it does, in order: claims the simulator and ports, builds the shared packages (taking turns
# with any other run in this checkout), starts the fixture server and a Metro that reads no .env
# file on the claimed ports, both pointed at localhost, then runs every flow with run-ios-flows.sh.
# Screenshots, JUnit reports and logs go to E2E_OUT (default: a new temporary folder, printed at
# the end). The fixture server and Metro are stopped and the claims let go when it exits.
set -euo pipefail

usage="usage: run-local-ios.sh [light|dark|both] [full|tablet|smoke|<flow>,<flow>...]"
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
  full | tablet | smoke) ;;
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
# Booted simulators with the Flump development build installed: one without it cannot run the flows.
booted=()
while IFS= read -r udid; do
  if [ -n "${IOS_UDID:-}" ] || xcrun simctl get_app_container "$udid" app.flump.mobile < /dev/null > /dev/null 2>&1; then
    booted+=("$udid")
  fi
done < <(
  xcrun simctl list devices booted | sed -n 's/.*(\([0-9A-F-]\{36\}\)) (Booted).*/\1/p'
)
if [ "${#booted[@]}" = 0 ]; then
  echo "No booted iPhone simulator with the Flump development build: boot one in Xcode's Device Hub and install the build, then run this again." >&2
  exit 1
fi
if [ -n "${IOS_UDID:-}" ] && [[ " ${booted[*]} " != *" ${IOS_UDID} "* ]]; then
  echo "IOS_UDID ${IOS_UDID} is not a booted simulator (see xcrun simctl list devices booted)." >&2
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

IOS_UDID="$(claim_device ios "${IOS_UDID:-}" "${booted[@]}")"
claims_record_device ios "$IOS_UDID"
export IOS_UDID
claim_ports
echo "Running on ${IOS_UDID}, Metro on port ${METRO_PORT}, fixture server on ${FIXTURE_PORT}"

if ! command -v maestro > /dev/null 2>&1; then
  maestro_dir="${XDG_CACHE_HOME:-$HOME/.cache}/flump/maestro-cli"
  if [ ! -x "$maestro_dir/maestro/bin/maestro" ]; then
    bash apps/mobile/e2e/install-maestro.sh "$maestro_dir"
  fi
  export PATH="$maestro_dir/maestro/bin:$PATH"
fi

out="${E2E_OUT:-$(mktemp -d "${TMPDIR:-/tmp}/flump-mobile-e2e-ios.XXXXXX")}"
mkdir -p "$out/logs" "$out/tmp"

# The fixture server's own made-up values, as run-local.sh, with the host the iOS simulator reaches
# the Mac by: it shares the Mac's network, so localhost (Android's 10.0.2.2 goes nowhere there).
# FIXTURE_PLATFORM gives the fixture server the same host (`appHost` in fixture-server/server.ts).
# EXPO_NO_DOTENV keeps your .env.local out of this Metro.
export EXPO_NO_DOTENV=1
export EXPO_PUBLIC_API_URL="http://localhost:${FIXTURE_PORT}"
export EXPO_PUBLIC_WORKOS_API_URL="http://localhost:${FIXTURE_PORT}"
export EXPO_PUBLIC_WORKOS_CLIENT_ID=client_e2e_fixture
export EXPO_PUBLIC_MARKETING_URL=https://flump.example
export EXPO_PUBLIC_WEB_APP_URL=https://app.flump.example
export FIXTURE_PLATFORM=ios

claim_build "$root"
echo "Building the shared packages"
bunx turbo run build --filter=@flump/mobile^...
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
    && curl -fsS "http://127.0.0.1:${METRO_PORT}/status" 2> /dev/null | grep -q packager-status:running; then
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
# React Native drops RCT_jsLocation when that Metro does not answer its status check within a few
# seconds and falls back to localhost:8081, where a Metro started by hand (with real settings) may
# be. A run whose own Metro served no iOS bundle did not test this checkout: fail it.
if ! grep -q "iOS Bundled" "$out/logs/metro.log"; then
  echo "This run's Metro served no iOS bundle: the app loaded from somewhere else (see ${out}/logs)." >&2
  status=1
fi
echo "Screenshots, reports and logs: ${out}"
exit "$status"
