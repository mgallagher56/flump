#!/usr/bin/env bash
# Runs the visual regression suite in the pinned Playwright image (linux/amd64), with its own
# throwaway Postgres and the repo's Bun version, so screenshots are the same on every machine.
# Works on a Mac (OrbStack or Docker Desktop, emulating amd64) and on a Linux host with Docker.
#
#   bun run test:visual:docker                 compare with the committed baselines
#   bun run test:visual:docker:update          rewrite baselines that differ or are missing
#   bun run test:visual:docker -- --grep marketing-home   extra arguments go to Playwright
#
# It copies the working tree (tracked and untracked files, minus .gitignore'd ones) into a
# throwaway container, so the checkout's own node_modules and build output are never touched.
# Afterwards the report and diffs land in apps/e2e/playwright-report-visual and
# apps/e2e/test-results-visual; with --update the changed baselines land in
# apps/e2e/visual/__screenshots__. It removes only the containers and network it created
# (named flump-visual-*), never any other container or volume. Two labelled cache volumes,
# flump-visual-bun-cache and flump-visual-turbo-cache, are kept between runs to make them faster;
# `docker volume rm` them to reclaim the space. See apps/e2e/README.md "Visual regression".
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"
IMAGES="apps/e2e/visual/visual.Dockerfile"

UPDATE=0
PW_ARGS=()
for arg in "$@"; do
  case "$arg" in
    --update) UPDATE=1 ;;
    -h | --help)
      sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) PW_ARGS+=("$arg") ;;
  esac
done

if ! docker info >/dev/null 2>&1; then
  echo "visual-docker: Docker is not running. Start Docker Desktop (or dockerd) and try again." >&2
  exit 1
fi

# The pinned images (Renovate keeps them current) and the repo's Bun version.
PW_IMAGE="$(awk '/^FROM .* AS runner$/ {print $2}' "$IMAGES")"
PG_IMAGE="$(awk '/^FROM .* AS postgres$/ {print $2}' "$IMAGES")"
BUN_VERSION="$(grep -Eo '"packageManager": *"bun@[^"]+"' package.json | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+')"
if [[ -z "$PW_IMAGE" || -z "$PG_IMAGE" || -z "$BUN_VERSION" ]]; then
  echo "visual-docker: could not read the images from $IMAGES or Bun from package.json" >&2
  exit 1
fi
# Baselines are Linux x64 only (font rendering differs on arm64), so emulate amd64 on Apple Silicon.
PLATFORM="linux/amd64"

ensure_image() {
  local ref="$1" mirror="${2:-}"
  if docker image inspect "$ref" >/dev/null 2>&1; then
    echo "$ref"
    return
  fi
  if docker pull --platform "$PLATFORM" "$ref" >&2; then
    echo "$ref"
    return
  fi
  # Docker Hub rate-limits anonymous pulls; the same digest is on Google's mirror.
  if [[ -n "$mirror" ]] && docker pull --platform "$PLATFORM" "$mirror" >&2; then
    echo "$mirror"
    return
  fi
  echo "visual-docker: could not pull $ref" >&2
  exit 1
}

PG_REF="$(ensure_image "$PG_IMAGE" "mirror.gcr.io/library/${PG_IMAGE}")"

# The runner image: CI's Playwright image plus faketime, unzip and Bun, built once and kept as a
# local tag so later runs start straight away. The tag changes whenever an input changes.
RUNNER_TAG="flump-visual-runner:$(printf '%s %s' "$PW_IMAGE" "$BUN_VERSION" | shasum -a 256 | cut -c1-12)"

ID="$$-$RANDOM"
RUN_NAME="flump-visual-run-$ID"
PG_NAME="flump-visual-pg-$ID"
NET_NAME="flump-visual-net-$ID"
SETUP_NAME="flump-visual-setup-$ID"
CREATED_NET=0
# AGENTS.md section 18: test containers carry these labels, so clean-test-dbs.sh can find leftovers.
LABELS=(--label flump.purpose=test-db --label "flump.worktree=$ROOT")

cleanup() {
  docker rm -fv "$RUN_NAME" "$PG_NAME" "$SETUP_NAME" >/dev/null 2>&1 || true
  if [[ "$CREATED_NET" == 1 ]]; then
    docker network rm "$NET_NAME" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

# Behind a proxy on this host's loopback (a cloud agent session), the containers share the host's
# network so they can reach it, and the proxy's CA is trusted inside. Elsewhere they get their own
# network.
PROXY="${HTTPS_PROXY:-${https_proxy:-}}"
CA_FILE="${NODE_EXTRA_CA_CERTS:-${SSL_CERT_FILE:-}}"
NET_ARGS=()
PROXY_ENV=()
CA_ARGS=()
if [[ "$PROXY" =~ ://(127\.0\.0\.1|localhost)[:/] ]]; then
  HOST_NET=1
  NET_ARGS=(--network host)
  PG_HOST="127.0.0.1"
  PG_PORT="${VISUAL_PG_PORT:-55432}"
  # Keep clear of anything already listening on the suite's default ports on this host.
  PORT_ENV=(-e E2E_BACKEND_PORT=4190 -e E2E_WEB_PORT=3190 -e E2E_MARKETING_PORT=3191)
else
  HOST_NET=0
  docker network create "$NET_NAME" >/dev/null
  CREATED_NET=1
  NET_ARGS=(--network "$NET_NAME")
  PG_HOST="$PG_NAME"
  PG_PORT=5432
  PORT_ENV=()
fi
if [[ -n "$PROXY" ]]; then
  PROXY_ENV=(-e "HTTPS_PROXY=$PROXY" -e "https_proxy=$PROXY" -e "NO_PROXY=${NO_PROXY:-${no_proxy:-}}" -e "no_proxy=${NO_PROXY:-${no_proxy:-}}")
fi
if [[ -n "$PROXY" && -n "$CA_FILE" && -f "$CA_FILE" ]]; then
  CA_ARGS=(-v "$CA_FILE:/opt/proxy-ca.crt:ro" -e NODE_EXTRA_CA_CERTS=/opt/proxy-ca.crt)
fi

if ! docker image inspect "$RUNNER_TAG" >/dev/null 2>&1; then
  echo "visual-docker: building the runner image $RUNNER_TAG (once)"
  PW_REF="$(ensure_image "$PW_IMAGE")"
  docker run --platform "$PLATFORM" --name "$SETUP_NAME" "${NET_ARGS[@]}" ${PROXY_ENV[@]+"${PROXY_ENV[@]}"} ${CA_ARGS[@]+"${CA_ARGS[@]}"} \
    -e DEBIAN_FRONTEND=noninteractive -e BUN_VERSION="$BUN_VERSION" "$PW_REF" bash -euo pipefail -c '
      if [[ -n "${HTTPS_PROXY:-}" ]]; then
        # The proxy only tunnels HTTPS, so fetch Ubuntu packages over HTTPS through it.
        if [[ -f /opt/proxy-ca.crt ]]; then
          cp /opt/proxy-ca.crt /usr/local/share/ca-certificates/visual-proxy-ca.crt
          update-ca-certificates >/dev/null 2>&1
        fi
        sed -i "s#http://#https://#g" /etc/apt/sources.list.d/ubuntu.sources
        echo "Acquire::https::Proxy \"$HTTPS_PROXY\";" > /etc/apt/apt.conf.d/90visual-proxy
      fi
      # Only the Ubuntu archive: other sources in the image are not needed here.
      find /etc/apt/sources.list.d -type f ! -name ubuntu.sources -delete
      apt-get update -qq
      apt-get install -y -qq unzip faketime >/dev/null
      rm -f /etc/apt/apt.conf.d/90visual-proxy
      rm -rf /var/lib/apt/lists/*
      npm install -g --silent "bun@$BUN_VERSION"
      bun --version
    '
  docker commit "$SETUP_NAME" "$RUNNER_TAG" >/dev/null
  docker rm "$SETUP_NAME" >/dev/null
fi

echo "visual-docker: starting Postgres ($PG_NAME)"
PG_CMD=()
if [[ "$HOST_NET" == 1 ]]; then
  PG_CMD=(postgres -p "$PG_PORT" -c listen_addresses=127.0.0.1)
fi
# Throwaway database; the password is a literal for this disposable container, as in CI.
docker run -d --platform "$PLATFORM" --name "$PG_NAME" "${NET_ARGS[@]}" "${LABELS[@]}" \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=flump_e2e \
  "$PG_REF" ${PG_CMD[@]+"${PG_CMD[@]}"} >/dev/null

for vol in flump-visual-bun-cache flump-visual-turbo-cache; do
  docker volume inspect "$vol" >/dev/null 2>&1 ||
    docker volume create --label flump.purpose=visual-cache "$vol" >/dev/null
done

docker run -d --platform "$PLATFORM" --name "$RUN_NAME" "${NET_ARGS[@]}" ${PROXY_ENV[@]+"${PROXY_ENV[@]}"} ${CA_ARGS[@]+"${CA_ARGS[@]}"} "${LABELS[@]}" \
  ${PORT_ENV[@]+"${PORT_ENV[@]}"} \
  -e CI=true -e E2E_FREEZE_CLOCK=1 \
  -e "E2E_DATABASE_URL=postgres://postgres:postgres@$PG_HOST:$PG_PORT/flump_e2e" \
  -v flump-visual-bun-cache:/root/.bun/install/cache \
  -v flump-visual-turbo-cache:/work/.turbo/cache \
  -w /work "$RUNNER_TAG" sleep infinity >/dev/null

echo "visual-docker: copying the working tree"
# Tracked and untracked files, without ignored ones (node_modules, build output) or deleted ones.
git ls-files -z --cached --others --exclude-standard |
  while IFS= read -r -d '' f; do [[ -e "$f" ]] && printf '%s\0' "$f"; done |
  COPYFILE_DISABLE=1 tar --null -T - -cf - |
  docker exec -i "$RUN_NAME" tar -xf - -C /work

for _ in $(seq 1 60); do
  if docker exec "$PG_NAME" pg_isready -h 127.0.0.1 -p "$PG_PORT" -U postgres -d flump_e2e >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

PW_CMD=(bun run test:visual)
if [[ "$UPDATE" == 1 ]]; then
  PW_CMD+=(--update-snapshots=changed)
fi
PW_CMD+=(${PW_ARGS[@]+"${PW_ARGS[@]}"})
printf -v PW_LINE '%q ' "${PW_CMD[@]}"

# The same steps as the CI job and .github/actions/bun-setup.
set +e
docker exec "$RUN_NAME" bash -euo pipefail -c "
  bun install --frozen-lockfile --ignore-scripts
  bun run --filter './apps/*' --filter './packages/*' prepare
  bun run build
  $PW_LINE
"
STATUS=$?
set -e

E2E="$ROOT/apps/e2e"
for dir in playwright-report-visual test-results-visual; do
  rm -rf "${E2E:?}/$dir"
  docker cp "$RUN_NAME:/work/apps/e2e/$dir" "$E2E/$dir" >/dev/null 2>&1 || true
done
if [[ "$UPDATE" == 1 ]]; then
  docker cp "$RUN_NAME:/work/apps/e2e/visual/__screenshots__/." "$E2E/visual/__screenshots__/" >/dev/null
  echo "visual-docker: baselines written to apps/e2e/visual/__screenshots__. Look at the changed images (git status) before committing."
fi
if [[ "$STATUS" != 0 ]]; then
  echo "visual-docker: the run failed. Diffs: apps/e2e/test-results-visual. Report: bunx playwright show-report apps/e2e/playwright-report-visual"
fi
exit "$STATUS"
