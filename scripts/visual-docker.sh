#!/usr/bin/env bash
# Runs the visual regression suite in the pinned Playwright image (linux/amd64), with its own
# throwaway Postgres and the repo's Bun version, so screenshots are the same on every machine.
# Works on a Mac (OrbStack or Docker Desktop, emulating amd64) and on a Linux host with Docker.
#
#   bun run test:visual:docker                 compare with the committed baselines
#   bun run test:visual:docker:update          rewrite baselines that differ or are missing, delete
#                                              story baselines no story takes any more
#   bun run test:visual:docker -- --stories    only the story screenshots (Vitest, quick)
#   bun run test:visual:docker -- --pages      only the full-page screenshots (Playwright)
#   bun run test:visual:docker -- --pages --grep marketing-home   other arguments go to Playwright
#
# It copies the working tree (tracked and untracked files, minus .gitignore'd ones) into a
# throwaway container, so the checkout's own node_modules and build output are never touched.
# Afterwards page diffs land in apps/e2e/test-results-visual (report: playwright-report-visual) and
# story diffs in apps/e2e/test-results-stories; with --update the changed baselines land in
# apps/e2e/visual/__screenshots__ and __stories__. It removes only the containers and network it created
# (named flump-visual-*), never any other container or volume. It keeps a runner image
# (flump-visual-runner:<hash>) and two cache volumes for this worktree between runs; see
# apps/e2e/README.md "Visual regression" for how to remove them.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"
IMAGES="apps/e2e/visual/visual.Dockerfile"

UPDATE=0
STORIES=1
PAGES=1
PW_ARGS=()
for arg in "$@"; do
  case "$arg" in
    --update) UPDATE=1 ;;
    --stories) PAGES=0 ;;
    --pages) STORIES=0 ;;
    -h | --help)
      sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) PW_ARGS+=("$arg") ;;
  esac
done

if [[ "$STORIES" == 0 && "$PAGES" == 0 ]]; then
  echo "visual-docker: --stories and --pages together run nothing; pass one, or neither for both" >&2
  exit 1
fi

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

# True when the image is already here for amd64 (an arm64 copy would give the wrong pixels).
have_amd64() {
  [[ "$(docker image inspect --format '{{.Architecture}}' "$1" 2>/dev/null)" == "amd64" ]]
}

ensure_image() {
  local ref="$1" mirror="${2:-}"
  if have_amd64 "$ref"; then
    echo "$ref"
    return
  fi
  if [[ -n "$mirror" ]] && have_amd64 "$mirror"; then
    echo "$mirror"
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
sha12() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum; else shasum -a 256; fi | cut -c1-12
}
RUNNER_TAG="flump-visual-runner:$(printf '%s %s' "$PW_IMAGE" "$BUN_VERSION" | sha12)"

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
trap cleanup EXIT
trap 'cleanup; exit 130' INT TERM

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
  docker run --platform "$PLATFORM" --name "$SETUP_NAME" "${NET_ARGS[@]}" "${LABELS[@]}" ${PROXY_ENV[@]+"${PROXY_ENV[@]}"} ${CA_ARGS[@]+"${CA_ARGS[@]}"} \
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

# Caches kept between runs, one pair per worktree and labelled like the containers (AGENTS.md
# section 18), so clean-test-dbs.sh removes them with the worktree.
CACHE_ID="$(printf '%s' "$ROOT" | sha12)"
BUN_CACHE="flump-visual-bun-cache-$CACHE_ID"
TURBO_CACHE="flump-visual-turbo-cache-$CACHE_ID"
for vol in "$BUN_CACHE" "$TURBO_CACHE"; do
  docker volume inspect "$vol" >/dev/null 2>&1 ||
    docker volume create "${LABELS[@]}" "$vol" >/dev/null
done

docker run -d --platform "$PLATFORM" --name "$RUN_NAME" "${NET_ARGS[@]}" ${PROXY_ENV[@]+"${PROXY_ENV[@]}"} ${CA_ARGS[@]+"${CA_ARGS[@]}"} "${LABELS[@]}" \
  ${PORT_ENV[@]+"${PORT_ENV[@]}"} \
  -e CI=true -e E2E_FREEZE_CLOCK=1 \
  -e "E2E_DATABASE_URL=postgres://postgres:postgres@$PG_HOST:$PG_PORT/flump_e2e" \
  -v "$BUN_CACHE:/root/.bun/install/cache" \
  -v "$TURBO_CACHE:/work/.turbo/cache" \
  -w /work "$RUNNER_TAG" sleep infinity >/dev/null

echo "visual-docker: copying the working tree"
# Tracked and untracked files, without ignored ones (node_modules, build output) or deleted ones.
git ls-files -z --cached --others --exclude-standard |
  while IFS= read -r -d '' f; do if [[ -e "$f" ]]; then printf '%s\0' "$f"; fi; done |
  COPYFILE_DISABLE=1 tar --null -T - -cf - |
  docker exec -i "$RUN_NAME" tar -xf - -C /work

PG_READY=0
for _ in $(seq 1 60); do
  if docker exec "$PG_NAME" pg_isready -h 127.0.0.1 -p "$PG_PORT" -U postgres -d flump_e2e >/dev/null 2>&1; then
    PG_READY=1
    break
  fi
  sleep 1
done
if [[ "$PG_READY" != 1 ]]; then
  echo "visual-docker: Postgres did not become ready in 60 seconds" >&2
  docker logs --tail 20 "$PG_NAME" >&2 || true
  exit 1
fi

PW_CMD=(bun run test:visual)
if [[ "$UPDATE" == 1 ]]; then
  PW_CMD+=(--update-snapshots=changed)
fi
PW_CMD+=(${PW_ARGS[@]+"${PW_ARGS[@]}"})
printf -v PW_LINE '%q ' "${PW_CMD[@]}"

VT_UPDATE=""
if [[ "$UPDATE" == 1 ]]; then
  VT_UPDATE="--update"
fi

# Install as CI does (.github/actions/bun-setup), then the story shots (Vitest browser mode, one
# run per theme), then the page shots (Playwright, against the built apps).
docker exec "$RUN_NAME" bash -euo pipefail -c "
  bun install --frozen-lockfile --ignore-scripts
  bun run --filter './apps/*' --filter './packages/*' prepare
"
STATUS=0
if [[ "$STORIES" == 1 ]]; then
  # The stories import the built workspace packages, as test:storybook's ^build does in CI.
  docker exec "$RUN_NAME" bunx turbo run build --filter='@flump/web^...' --filter='marketing^...' \
    --output-logs=errors-only || STATUS=1
  STORY_STATUS=0
  docker exec "$RUN_NAME" rm -f /work/apps/e2e/story-shots.txt
  for theme in light dark; do
    echo "visual-docker: story screenshots, $theme"
    docker exec -w /work/apps/web -e STORYBOOK=true -e STORYBOOK_DISABLE_TELEMETRY=1 \
      -e STORYBOOK_VISUAL=1 -e "VITE_SB_THEME=$theme" \
      -e STORY_SHOT_MANIFEST=/work/apps/e2e/story-shots.txt "$RUN_NAME" \
      bunx vp test run --project storybook $VT_UPDATE || STORY_STATUS=1
  done
  [[ "$STORY_STATUS" == 0 ]] || STATUS=1
fi
if [[ "$PAGES" == 1 ]]; then
  echo "visual-docker: page screenshots"
  docker exec "$RUN_NAME" bash -euo pipefail -c "bun run build && $PW_LINE" || STATUS=1
fi

E2E="$ROOT/apps/e2e"
for dir in playwright-report-visual test-results-visual; do
  rm -rf "${E2E:?}/$dir"
  docker cp "$RUN_NAME:/work/apps/e2e/$dir" "$E2E/$dir" >/dev/null 2>&1 || true
done
# Story diffs (resolveDiffPath in apps/web/vite.config.mts).
rm -rf "${E2E:?}/test-results-stories"
docker cp "$RUN_NAME:/work/apps/e2e/test-results-stories" "$E2E/test-results-stories" >/dev/null 2>&1 || true
# New story baselines are written even without --update (as Playwright does for a new route).
mkdir -p "$E2E/visual/__stories__"
docker cp "$RUN_NAME:/work/apps/e2e/visual/__stories__/." "$E2E/visual/__stories__/" >/dev/null 2>&1 || true
# Baselines no story takes any more (each shot lists its baseline in story-shots.txt, see
# storyBaselinePath in apps/web/vite.config.mts). Checked only after a clean story run in both
# themes, because a failed story takes no shot and would look orphaned. --update deletes them;
# a compare run fails and names them.
if [[ "$STORIES" == 1 && "${STORY_STATUS:-1}" == 0 ]]; then
  SHOT_LIST="$(mktemp)"
  if docker cp "$RUN_NAME:/work/apps/e2e/story-shots.txt" "$SHOT_LIST" >/dev/null 2>&1; then
    ORPHANS=()
    while IFS= read -r orphan; do ORPHANS+=("$orphan"); done < <(
      LC_ALL=C comm -23 \
        <(cd "$ROOT" && find apps/e2e/visual/__stories__ -type f -name '*.png' | LC_ALL=C sort) \
        <(LC_ALL=C sort -u "$SHOT_LIST")
    )
    if [[ ${#ORPHANS[@]} -gt 0 && "$UPDATE" == 1 ]]; then
      printf 'visual-docker: deleted a baseline no story takes: %s\n' "${ORPHANS[@]}"
      (cd "$ROOT" && rm -f -- "${ORPHANS[@]}")
    elif [[ ${#ORPHANS[@]} -gt 0 ]]; then
      printf 'visual-docker: baseline no story takes (run with --update to delete): %s\n' "${ORPHANS[@]}" >&2
      STATUS=1
    fi
  else
    echo "visual-docker: no story shot list came back, so stale baselines were not checked" >&2
    STATUS=1
  fi
  rm -f "$SHOT_LIST"
fi
if [[ "$UPDATE" == 1 ]]; then
  docker cp "$RUN_NAME:/work/apps/e2e/visual/__screenshots__/." "$E2E/visual/__screenshots__/" >/dev/null
  echo "visual-docker: baselines written to apps/e2e/visual/__screenshots__ and __stories__. Look at the changed images (git status) before committing."
fi
# Shrink new and changed baselines without changing a pixel (lossless), so each refresh adds less.
# Skipped when oxipng is not installed (macOS: brew install oxipng).
if command -v oxipng >/dev/null 2>&1; then
  CHANGED_SHOTS=()
  while IFS= read -r -d '' shot; do CHANGED_SHOTS+=("$ROOT/$shot"); done < <(
    git -C "$ROOT" ls-files -z --modified --others --exclude-standard -- 'apps/e2e/visual/*.png'
  )
  if [[ ${#CHANGED_SHOTS[@]} -gt 0 ]]; then
    oxipng --quiet --opt 4 --strip safe -- "${CHANGED_SHOTS[@]}" || true
  fi
fi
if [[ "$STATUS" != 0 ]]; then
  echo "visual-docker: the run failed. Diffs: apps/e2e/test-results-stories and apps/e2e/test-results-visual. Page report: bunx playwright show-report apps/e2e/playwright-report-visual"
fi
exit "$STATUS"
