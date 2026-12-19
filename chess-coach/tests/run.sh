#!/usr/bin/env bash
# Runs the app's browser tests one after another (running 3+ in parallel gives false timeouts).
# Usage:  chess-coach/tests/run.sh            (all tests)
#         chess-coach/tests/run.sh review     (just tests/review.js)
# Needs Node and Playwright (with Chromium). Serves the repo on :8765 if nothing is there yet.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
mkdir -p "$HERE/out"; cd "$HERE/out"
STARTED=""
if ! curl -s -o /dev/null "http://localhost:8765/chess-coach/"; then
  (cd "$ROOT" && python3 -m http.server 8765 >/dev/null 2>&1 &) ; STARTED=1; sleep 1
fi
node --check "$ROOT/chess-coach/js/app.js" || { echo "❌ syntax error in app.js"; exit 1; }
TESTS="${*:-game-full review strategy-room mistake-lab puzzles teacher-report progress-srs endgames stop-check woodpecker repertoire today-plan}"
pass=0; fail=0; failed=""
for t in $TESTS; do
  start=$(date +%s)
  timeout 400 node "$HERE/$t.js" > "$t.log" 2>&1; code=$?
  errs=$(grep -h "^ERRORS" "$t.log" | tail -1)
  if [ $code -eq 0 ] && [ "$errs" = "ERRORS []" ]; then pass=$((pass+1)); echo "✅ $t ($(( $(date +%s) - start ))s)";
  else fail=$((fail+1)); failed="$failed $t"; echo "❌ $t (exit $code) ${errs:-no ERRORS line} — see tests/out/$t.log"; fi
done
[ -n "$STARTED" ] && pkill -f "http.server 8765"
echo "— $pass passed, $fail failed${failed:+:$failed}"
[ $fail -eq 0 ]
