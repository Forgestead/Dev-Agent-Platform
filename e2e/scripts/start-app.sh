#!/usr/bin/env bash
# Starts the app for QA on port 8778 in an isolated home directory (04 section 8).
# Runs the TypeScript backend (server/) from source with Bun. QA_BIN=<built executable> runs that instead
# (for example server/dist/dev-agent after `bun run build` in server/).
# QA_HOME: run directory (keep it outside e2e/test-results — Playwright wipes that folder on start).
# The DB (dev-agent.db) is wiped on every start. QA_SEED=1 then seeds issue sessions (seed/issue-sessions.ts) —
# T-033·T-041 need them, core and T-034 need an empty DB (empty states, "no targets"), so run them apart:
#   start-app.sh            → npx playwright test core tasks/T-034
#   QA_SEED=1 start-app.sh  → npx playwright test tasks/T-033 tasks/T-041
set -euo pipefail
REPO=$(cd "$(dirname "$0")/../.." && pwd)
HOME_DIR=${QA_HOME:-$REPO/e2e/test-results/qa-home}
PORT=8778
command -v bun > /dev/null || { echo "bun not found (https://bun.sh)"; exit 2; }
if [ -n "${QA_BIN:-}" ] && [ ! -x "$QA_BIN" ]; then
  echo "QA_BIN is not an executable: $QA_BIN"
  exit 2
fi
# Refuse when something already listens: wiping the DB under a live instance breaks it.
# Decided by a TCP connect, not an HTTP response, so an unresponsive instance is refused too.
# (No `timeout`: macOS has none — and a closed local port fails at once.)
if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  echo "port $PORT in use — run stop-app.sh first"
  exit 3
fi
mkdir -p "$HOME_DIR"
HOME_DIR=$(cd "$HOME_DIR" && pwd)
rm -f "$HOME_DIR"/dev-agent.db "$HOME_DIR"/dev-agent.db-wal "$HOME_DIR"/dev-agent.db-shm "$HOME_DIR"/dev-agent.db.before-*
# Issue sessions and events the task specs need (one review-wait session with a PR for T-041 …).
if [ "${QA_SEED:-}" = "1" ]; then
  (cd "$REPO/e2e" && bun --no-env-file seed/issue-sessions.ts "$HOME_DIR")
fi
cd "$HOME_DIR"
export ADMIN_PORT=$PORT MAINTAIN_ENABLED=false
# The issue agent is on without a GitHub token: the screens show the token hint instead of the "agent off" state.
# One fake target project so the routine screens work without GitHub (adding a project through the UI needs a real GitHub).
export ISSUE_ENABLED=true ISSUE_PROJECTS=qa-group/qa-sample
# Nothing from the developer's shell may reach the QA app: no real tokens, no messenger, no supervisor.
unset GITHUB_TOKEN TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID PLATFORM_MESSENGER DEV_AGENT_RUN_MODE DEV_AGENT_STATIC_DIR ISSUE_WORK_DIR
# The home directory is redirected so the test app (and any Claude Code state it reads or writes under it)
# stays isolated from the real user's home.
mkdir -p "$HOME_DIR/home"
export HOME="$HOME_DIR/home" USERPROFILE="$HOME_DIR/home"
if [ -n "${QA_BIN:-}" ]; then
  exec "$QA_BIN"
fi
exec bun --no-env-file run "$REPO/server/src/main.ts"
