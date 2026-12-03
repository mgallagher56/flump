#!/bin/bash
# usage: dev-web.sh <web-pid-of-verify-run> <port>
# Starts the apps/web Vite dev server with the same test-only env as that verify-flump web server.
# Run it from a checkout of the prototype branch at 08bdad7c5 (or set REPO to one).
PID=$1; PORT=$2
REPO=${REPO:-$(git rev-parse --show-toplevel)}
envs=$(ps eww -p "$PID" | tr ' ' '\n' | grep -E '^(AUTH_DEV_BYPASS|NODE_ENV|WEB_CLIENT_IP_HMAC_KEY|E2E_DEV_SESSION|VITE_API_URL|VITE_MARKETING_URL)=')
cd "$REPO/apps/web" && exec env $envs WORKOS_API_KEY= RAILWAY_ENVIRONMENT= PORT=$PORT bunx react-router dev --port $PORT --strictPort
