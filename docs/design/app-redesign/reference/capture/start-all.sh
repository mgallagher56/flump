#!/bin/bash
# usage: start-all.sh <web-pid>:5180 <web-pid>:5181 <web-pid>:5182 <web-pid>:5183 <web-pid>:5184
# Starts the five prototype dev servers, one at a time, detached. Each web PID is that verify-flump
# run's WEB_PID (.verify/state/<run-id>/run.env). Logs go to $LOGS (a new temporary folder if unset).
HERE=$(cd "$(dirname "$0")" && pwd)
LOGS=${LOGS:-$(mktemp -d)}
for pair in "$@"; do
  pid=${pair%%:*}; port=${pair##*:}
  nohup "$HERE/dev-web.sh" "$pid" "$port" > "$LOGS/dev-$port.log" 2>&1 < /dev/null &
  for i in $(seq 1 60); do curl -s -o /dev/null --max-time 2 "http://localhost:$port/healthz" && break; sleep 1; done
  echo "$port $(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$port/healthz")"
done
echo "logs in $LOGS"
