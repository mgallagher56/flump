#!/usr/bin/env bash
# lib-staging.sh: SOURCEABLE guard helpers shared by the staging-only scripts
# (restore-to-staging.sh today; E18-N11 seed-synthetic.ts uses the TS twin, staging-marker.ts).
#
#   . "$(dirname "$0")/lib-staging.sh"
#   assert_distinct_targets "$PGURL" "$STAGING_PGURL"   # exits 2 on missing/equal/same target
#   assert_staging_marker "$STAGING_PGURL"              # exits 2 unless the DB comment is flump-staging
#
# Never prints a connection string, user or password: only a generic message.
# Tools: PSQL (default psql; a command with arguments is allowed, e.g. a wrapper script).
#
# Not covered: libpq environment variables (PGHOST etc.) and ~/.pg_service.conf are not read here.
#
# This file only defines functions and a variable (and loads lib-pg-url.sh); it does not set shell options or exit on load.

# shellcheck source=lib-pg-url.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib-pg-url.sh"

STAGING_MARKER="flump-staging"

# conn_target <url>: prints "host:port/db" (host lower-cased; localhost, 127.0.0.1 and [::1] all
# normalise to 127.0.0.1; default port 5432; no credentials, no query string). Returns 1 when the
# URL is not a plain single-host postgres URL: a comma in the authority (multi-host) or a query
# parameter that can override the target (host, hostaddr, port, dbname, service) or holds a
# password is refused.
conn_target() {
  local url="$1" rest authority path query hostport host port db lower_query
  case "$url" in
    postgres://* | postgresql://*) ;;
    *) return 1 ;;
  esac
  rest="${url#*://}"
  authority="${rest%%/*}"
  [ "$authority" != "$rest" ] || return 1
  case "$authority" in *,*) return 1 ;; esac
  path="${rest#*/}"
  db="${path%%\?*}"
  query=""
  case "$path" in *\?*) query="${path#*\?}" ;; esac
  lower_query="$(printf '%s' "$query" | tr '[:upper:]' '[:lower:]')"
  case "&$lower_query" in
    *'&host='* | *'&hostaddr='* | *'&port='* | *'&dbname='* | *'&service='* | *password=*) return 1 ;;
  esac
  hostport="${authority##*@}"
  case "$hostport" in
    \[*\]*)
      host="${hostport%%]*}]"
      port="${hostport#*]}"
      port="${port#:}"
      ;;
    *)
      host="${hostport%%:*}"
      port="${hostport#*:}"
      [ "$port" != "$hostport" ] || port=""
      ;;
  esac
  [ -n "$port" ] || port=5432
  case "$port" in *[!0-9]*) return 1 ;; esac
  { [ -n "$host" ] && [ -n "$db" ]; } || return 1
  host="$(printf '%s' "$host" | tr '[:upper:]' '[:lower:]')"
  case "$host" in
    localhost | '[::1]' | 127.0.0.1) host="127.0.0.1" ;;
  esac
  printf '%s:%s/%s\n' "$host" "$port" "$db"
}

# assert_distinct_targets <prod-url> <staging-url>: exits 2 if either is empty or unparseable,
# if the two URLs are equal, or if they name the same host, port and database.
assert_distinct_targets() {
  local prod="${1:-}" staging="${2:-}" prod_target staging_target
  if [ -z "$prod" ]; then
    echo "ERROR: PGURL is required (the production URL, so the staging target can be proven different)" >&2
    exit 2
  fi
  if [ -z "$staging" ]; then
    echo "ERROR: STAGING_PGURL is required" >&2
    exit 2
  fi
  if [ "$prod" = "$staging" ]; then
    echo "ERROR: refusing: STAGING_PGURL equals PGURL (never restore over production)" >&2
    exit 2
  fi
  prod_target="$(conn_target "$prod")" || {
    echo "ERROR: PGURL is not a plain single-host postgres:// URL (no host=, port=, dbname=, service= or password= parameters)" >&2
    exit 2
  }
  staging_target="$(conn_target "$staging")" || {
    echo "ERROR: STAGING_PGURL is not a plain single-host postgres:// URL (no host=, port=, dbname=, service= or password= parameters)" >&2
    exit 2
  }
  if [ "$prod_target" = "$staging_target" ]; then
    echo "ERROR: refusing: STAGING_PGURL names the same host, port and database as PGURL" >&2
    exit 2
  fi
}

# assert_staging_marker <url>: exits 2 unless `COMMENT ON DATABASE <db> IS 'flump-staging'`.
assert_staging_marker() {
  local url="${1:-}" comment status=0
  local -a psql_cmd
  read -r -a psql_cmd <<<"${PSQL:-psql}"
  if [ -z "$url" ]; then
    echo "ERROR: no staging URL given to the marker check" >&2
    exit 2
  fi
  if ! conn_target "$url" >/dev/null; then
    echo "ERROR: the staging URL is not a plain single-host postgres:// URL; refusing" >&2
    exit 2
  fi
  split_pg_url "$url"
  comment="$(PGPASSWORD="$PG_URL_PASSWORD" "${psql_cmd[@]}" "$PG_URL_BARE" -X -A -t -q -v ON_ERROR_STOP=1 -c \
    "SELECT coalesce(shobj_description(d.oid, 'pg_database'), '') FROM pg_database d WHERE d.datname = current_database()" \
    </dev/null 2>/dev/null)" || status=$?
  if [ "$status" -ne 0 ]; then
    echo "ERROR: could not read the staging database comment (cannot connect?); refusing" >&2
    exit 2
  fi
  if [ "$comment" != "$STAGING_MARKER" ]; then
    echo "ERROR: refusing: the target database comment is not '$STAGING_MARKER'" >&2
    echo "       (the owner sets it once: COMMENT ON DATABASE <staging db> IS '$STAGING_MARKER';)" >&2
    exit 2
  fi
}
