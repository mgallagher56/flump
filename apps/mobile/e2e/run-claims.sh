#!/usr/bin/env bash
# Claims for one local flow run, sourced by run-local.sh and run-local-ios.sh, so several runs (from
# one checkout or several) can share this computer: each run holds its own device and its own pair
# of ports, and no run can take what another holds.
#
# A claim is a folder under E2E_CLAIMS (default ~/.cache/flump/e2e-claims, the same for every
# checkout) whose owner file holds the claiming run's process id and start time. The owner file is
# what is won: bash creates it with noclobber (open with O_EXCL), which only one process can win. A
# claim whose run has gone (killed, computer restarted) is taken over. Every claim this run made is
# removed by release_claims, which the runners call on exit.
#
# mkdir's exit status is not used to decide a claim: the Rust coreutils mkdir (uutils, the default
# mkdir from Ubuntu 25.10, and on GitHub's ubuntu-26.04 runners) before 0.11 checks for the folder
# and then makes it, and reports success when another process made it in between, so two runs could
# both win one claim (uutils/coreutils#13970).
#
#   claim_device android|ios <wanted-id> <booted-id>...   prints the device it claimed
#   claim_ports                                           sets METRO_PORT and FIXTURE_PORT
#   claim_build                                           waits for this checkout's build lock
#   release_claims

claims_root="${E2E_CLAIMS:-${XDG_CACHE_HOME:-$HOME/.cache}/flump/e2e-claims}"
claims_made=()
# The run that owns the claims: the runner's own shell, not a subshell such as $(claim_device).
claims_owner="$$"

# Who holds a claim, as "<pid> <start time>": a pid alone could be reused by a later process.
# On Linux the start time is the clock ticks since boot in /proc/<pid>/stat (field 22, counted after
# the command name, which may hold spaces), fixed when the process starts. ps's lstart is not used
# there: ps adds it to a boot time worked out from the wall clock, which moves by a second when the
# clock is adjusted (as on CI virtual machines), so a live run's claim could read as gone and be
# taken over. Elsewhere (macOS) lstart is stored with the process; it is read in one locale and time
# zone, so runs started from different shells agree on it.
claims_identity() {
  local start=""
  if [ -r "/proc/$1/stat" ]; then
    start="$(sed 's/.*) //' "/proc/$1/stat" 2> /dev/null | cut -d ' ' -f 20 || true)"
  else
    start="$(LC_ALL=C TZ=UTC0 ps -o lstart= -p "$1" 2> /dev/null | tr -s ' ' || true)"
  fi
  echo "$1 $start"
}

# With E2E_CLAIMS_TRACE set to a file, every claim decision is added to it as one line (time, this
# run, the subshell, the claim and what was seen), so a test that sees two runs win one claim can
# show how. Off by default; the runners never set it.
claims_trace() {
  if [ -n "${E2E_CLAIMS_TRACE:-}" ]; then
    { echo "$(date +%s.%N 2> /dev/null || date +%s) run=$claims_owner shell=${BASHPID:-?} $*" >> "$E2E_CLAIMS_TRACE"; } 2> /dev/null || true
  fi
  return 0
}

# True when the claim held by $1 ("<pid> <start>", as written by claims_identity) is still held:
# its process exists, and is the same process. A start that cannot be read (ps or /proc gave
# nothing, then or now) counts as the same, so a failed read never hands a live run's claim to
# another. (The cost: a claim written without a start, whose pid a later long-lived process reuses,
# stays held until that one exits.)
claims_alive() {
  local pid="${1%% *}" started now
  started="${1#* }"
  case "$pid" in '' | *[!0-9]*)
    claims_trace "alive? holder='$1' bad pid"
    return 1
    ;;
  esac
  if ! kill -0 "$pid" 2> /dev/null && ! ps -p "$pid" > /dev/null 2>&1; then
    claims_trace "alive? holder='$1' no such process"
    return 1
  fi
  now="$(claims_identity "$pid")"
  now="${now#* }"
  claims_trace "alive? holder='$1' started='$started' now='$now'"
  [ -z "$now" ] || [ -z "$started" ] || [ "$now" = "$started" ]
}

# True when the folder $1 was last changed over a minute ago.
claims_old() {
  [ -n "$(find "$1" -maxdepth 0 -mmin +1 2> /dev/null)" ]
}

# Creates the file $1 holding $2, failing if it already exists, whoever made it. Done by bash
# itself (noclobber opens with O_EXCL), so no outside tool's idea of "already exists" can let two
# processes both create it.
claims_create() {
  (
    set -o noclobber
    printf '%s\n' "$2" > "$1"
  ) 2> /dev/null
}

# Takes the claim named $1, or fails if a run that is still alive holds it.
claims_take() {
  local dir="$claims_root/$1"
  mkdir -p "$dir" 2> /dev/null || true
  if claims_create "$dir/owner" "$(claims_identity "$claims_owner")"; then
    claims_trace "$1 made owner='$(cat "$dir/owner" 2> /dev/null || true)'"
    return 0
  fi
  # Taking over a claim whose holder has gone is done under a second lock, so two runs that both
  # saw the same dead holder cannot both win it. A takeover lock left by a run killed inside this
  # step is cleared after a minute.
  if ! claims_create "$dir.takeover" "$claims_owner"; then
    # Renamed first, so the lock removed is almost always the old one this run looked at.
    if claims_old "$dir.takeover" && mv "$dir.takeover" "$dir.takeover.old.$claims_owner" 2> /dev/null; then
      rm -rf "$dir.takeover.old.$claims_owner"
      claims_trace "$1 cleared an old takeover lock"
    fi
    claims_trace "$1 takeover lock busy"
    return 1
  fi
  # stale=0: the owner file names a run that has gone, so this run removes it before its create.
  local holder taken=1 stale=1
  holder="$(cat "$dir/owner" 2> /dev/null || true)"
  if [ ! -e "$dir/owner" ]; then
    # Let go of (or its folder removed) since this run looked: free, but a fresh claim (which takes
    # no takeover lock) may win the owner file at any moment, so nothing is removed: only the
    # create below decides.
    taken=0
  elif [ -z "$holder" ]; then
    # The owner file is created before its contents are written: an empty owner is a claim being
    # made now, unless it is over a minute old (its run was killed between the two).
    claims_old "$dir/owner" && taken=0 && stale=0
  elif ! claims_alive "$holder"; then
    taken=0
    stale=0
  fi
  claims_trace "$1 takeover holder='$holder' take=$([ "$taken" = 0 ] && echo yes || echo no)"
  if [ "$taken" = 0 ]; then
    # A fresh claim cannot replace a stale owner file, only follow its removal here. (Still open, as
    # before this change: a holder that lets go, then exits, while this run checks it, after a
    # fresh claim won the file, has that fresh claim removed.)
    if [ "$stale" = 0 ]; then rm -f "$dir/owner"; fi
    mkdir -p "$dir" 2> /dev/null || true
    if claims_create "$dir/owner" "$(claims_identity "$claims_owner")"; then
      claims_trace "$1 took over owner='$(cat "$dir/owner" 2> /dev/null || true)'"
    else
      taken=1
      claims_trace "$1 lost the remake"
    fi
  fi
  rm -rf "$dir.takeover"
  return "$taken"
}

# True when this run holds the claim named $1. The pid alone decides it: while this run is alive no
# other process has its pid, and a claim left under that pid by an earlier, dead run is free anyway.
claims_mine() {
  local holder
  holder="$(cat "$claims_root/$1/owner" 2> /dev/null || true)"
  [ "${holder%% *}" = "$claims_owner" ]
}

claims_holder() {
  cut -d ' ' -f 1 "$claims_root/$1/owner" 2> /dev/null || true
}

# Claims a device for this run and prints its id. With a wanted id (ANDROID_SERIAL or IOS_UDID),
# claims that one or fails if another run holds it; otherwise the first booted one no run holds.
claim_device() {
  local platform="$1" wanted="$2"
  shift 2
  local id
  if [ -n "$wanted" ]; then
    if claims_take "${platform}-${wanted}"; then
      echo "$wanted"
      return 0
    fi
    echo "${wanted} is in use by another flow run (process $(claims_holder "${platform}-${wanted}")): choose another device, or wait for it to finish." >&2
    return 1
  fi
  for id in "$@"; do
    if claims_take "${platform}-${id}"; then
      echo "$id"
      return 0
    fi
  done
  echo "Every booted ${platform} device is in use by another flow run: boot another one, then run this again." >&2
  return 1
}

# Port slots: slot n is Metro on 8082+n and the fixture server on 8788+n, never 8081 or 8787, the
# ports of a Metro or fixture server started by hand. A slot is skipped while anything listens on
# either port.
claim_ports() {
  local n
  for n in $(seq 0 49); do
    if claims_take "ports-${n}"; then
      METRO_PORT=$((8082 + n))
      FIXTURE_PORT=$((8788 + n))
      if [ -z "$(lsof -nP -ti "tcp:${METRO_PORT}" -sTCP:LISTEN 2> /dev/null || true)" ] \
        && [ -z "$(lsof -nP -ti "tcp:${FIXTURE_PORT}" -sTCP:LISTEN 2> /dev/null || true)" ]; then
        claims_made+=("ports-${n}")
        export METRO_PORT FIXTURE_PORT
        return 0
      fi
      rm -rf "${claims_root:?}/ports-${n}"
    fi
  done
  echo "No free pair of ports for Metro and the fixture server (8082 to 8131, 8788 to 8837)." >&2
  return 1
}

# Runs from one checkout share its build outputs (packages' dist folders, the android folder and its
# APK), so their build steps take turns. Waits up to 30 minutes for the checkout's build lock.
claim_build() {
  local name
  name="build-$(printf '%s' "$1" | cksum | cut -d ' ' -f 1)"
  local waited=0
  until claims_take "$name"; do
    if [ "$waited" = 0 ]; then
      echo "Waiting for another flow run to finish building in this checkout (process $(claims_holder "$name"))"
    fi
    waited=$((waited + 2))
    if [ "$waited" -gt 1800 ]; then
      echo "Still waiting for the build lock after 30 minutes" >&2
      return 1
    fi
    sleep 2
  done
  claims_made+=("$name")
}

release_build() {
  local name kept=()
  name="build-$(printf '%s' "$1" | cksum | cut -d ' ' -f 1)"
  if claims_mine "$name"; then rm -rf "${claims_root:?}/${name}"; fi
  for claim in ${claims_made[@]+"${claims_made[@]}"}; do
    [ "$claim" = "$name" ] || kept+=("$claim")
  done
  claims_made=(${kept[@]+"${kept[@]}"})
}

# A device claimed in a $(...) subshell is recorded by the caller with this.
claims_record_device() {
  claims_made+=("$1-$2")
}

release_claims() {
  local claim
  for claim in ${claims_made[@]+"${claims_made[@]}"}; do
    if claims_mine "$claim"; then rm -rf "${claims_root:?}/${claim}"; fi
  done
  claims_made=()
}

# Fails if anything listens on the claimed ports: checked again just before the servers start,
# since a Metro started by hand could have taken one while the run was building.
claims_ports_free() {
  local port
  for port in "$METRO_PORT" "$FIXTURE_PORT"; do
    if [ -n "$(lsof -nP -ti "tcp:${port}" -sTCP:LISTEN 2> /dev/null || true)" ]; then
      echo "Port ${port} was taken while this run was building: run this again." >&2
      return 1
    fi
  done
}

# Stops whatever listens on port $1 that was started by process $2 (Metro's children outlive the
# bunx that started them), and nothing else: a listener that is not this run's is left alone.
stop_own_listener() {
  local port="$1" root="$2" pid ancestor
  for pid in $(lsof -nP -ti "tcp:${port}" -sTCP:LISTEN 2> /dev/null || true); do
    ancestor="$pid"
    while [ -n "$ancestor" ] && [ "$ancestor" -gt 1 ]; do
      if [ "$ancestor" = "$root" ]; then
        kill "$pid" 2> /dev/null || true
        break
      fi
      ancestor="$(ps -o ppid= -p "$ancestor" 2> /dev/null | tr -d ' ' || true)"
    done
  done
}
