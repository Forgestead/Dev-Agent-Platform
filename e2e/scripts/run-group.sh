#!/usr/bin/env bash
# Starts a QA instance, runs a group of specs against it and stops it (CI and local).
#   run-group.sh <QA_HOME> <seed 0|1> <output dir under e2e/> <spec…>
# The app log goes to <QA_HOME>/app.log, Playwright's JSON report to e2e/<output dir>/report.json.
# Exit code = Playwright's (1 if the app did not start).
set -uo pipefail
E2E=$(cd "$(dirname "$0")/.." && pwd)
QA_HOME_DIR=$1 SEED=$2 OUT=$3
shift 3
PORT=8778
# Refuse up front: if something already listens, the tests would run against that instance, not the one we start.
if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  echo "port $PORT in use — stop the running instance first (e2e/scripts/stop-app.sh)"
  exit 1
fi
mkdir -p "$QA_HOME_DIR"
QA_HOME="$QA_HOME_DIR" QA_SEED="$SEED" bash "$E2E/scripts/start-app.sh" > "$QA_HOME_DIR/app.log" 2>&1 &
APP=$!
# Whatever happens next (timeout, failed tests, Ctrl+C), stop the instance we started.
cleanup() {
  bash "$E2E/scripts/stop-app.sh" > /dev/null 2>&1 || true
  kill "$APP" 2> /dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
up=0
for _ in $(seq 1 300); do
  if ! kill -0 "$APP" 2> /dev/null; then
    break # start-app.sh ended (refused or crashed) — do not wait for a port someone else may answer
  fi
  if curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$PORT/api/system/status" 2> /dev/null; then
    up=1
    break
  fi
  sleep 0.2
done
if [ "$up" != 1 ]; then
  echo "QA app did not start"
  tail -40 "$QA_HOME_DIR/app.log"
  exit 1
fi
(cd "$E2E" && QA_BASE_URL="http://127.0.0.1:$PORT" QA_REPORT_JSON="$E2E/$OUT/report.json" npx playwright test --output "$OUT" "$@")
