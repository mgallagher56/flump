#!/usr/bin/env bash
# lib-pg-url.sh: SOURCEABLE. Keeps a database password out of a tool's arguments, where `ps` shows
# it to every user of the machine (the shell twin of withoutPassword in backup-lib.ts).
#
#   split_pg_url "$PGURL"      # sets PG_URL_BARE and PG_URL_PASSWORD; returns 1 for a URL it refuses
#   PGPASSWORD="$PG_URL_PASSWORD" psql "$PG_URL_BARE" ...
#
# Refuses a password in the query (password=, sslpassword=), which would stay in the arguments.
# This file only defines a function; it does not set shell options or exit on load.

split_pg_url() {
  local url="$1" rest authority tail user raw lower_tail
  PG_URL_BARE="$url"
  PG_URL_PASSWORD="${PGPASSWORD:-}"
  rest="${url#*://}"
  authority="${rest%%[/?]*}"
  tail="${rest#"$authority"}"
  lower_tail="$(printf '%s' "$tail" | tr '[:upper:]' '[:lower:]')"
  case "$lower_tail" in *password=*) return 1 ;; esac
  case "$authority" in *:*@*) ;; *) return 0 ;; esac
  user="${authority%%:*}"
  raw="${authority#*:}"
  raw="${raw%@*}"
  # Percent-decoding: a backslash in the password is kept as it is, then %XX becomes \xXX.
  raw="${raw//\\/\\\\}"
  PG_URL_PASSWORD="$(printf '%b' "${raw//%/\\x}")"
  PG_URL_BARE="${url%%://*}://$user@${authority##*@}$tail"
}
