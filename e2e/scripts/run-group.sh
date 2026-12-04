#!/usr/bin/env bash
# Starts a QA instance, runs a group of specs against it and stops it (CI and local).
#   run-group.sh <QA_HOME> <seed 0|1> <output dir under e2e/> <spec…>
# The app log goes to <QA_HOME>/app.log. Exit code = Playwright's.
set -uo pipefail
E2E=$(cd "$(dirname "$0")/.." && pwd)
QA_HOME_DIR=$1 SEED=$2 OUT=$3
shift 3
mkdir -p "$QA_HOME_DIR"
QA_HOME="$QA_HOME_DIR" QA_SEED="$SEED" bash "$E2E/scripts/start-app.sh" > "$QA_HOME_DIR/app.log" 2>&1 &
for _ in $(seq 1 150); do
  curl -fsS -m 2 -o /dev/null http://127.0.0.1:8778/api/system/status 2>/dev/null && break
  sleep 0.2
done
curl -fsS -m 2 -o /dev/null http://127.0.0.1:8778/api/system/status || { echo "QA app did not start"; tail -40 "$QA_HOME_DIR/app.log"; exit 1; }
(cd "$E2E" && QA_BASE_URL=http://127.0.0.1:8778 npx playwright test --output "$OUT" "$@")
code=$?
bash "$E2E/scripts/stop-app.sh"
exit $code
