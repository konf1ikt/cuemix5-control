#!/usr/bin/env bash
# Start CueMix 5 with Chromium's DevTools port enabled on localhost so that
# bin/cuemix can control it. Nothing inside the CueMix install is changed.
#
#   CUEMIX_APP   path to the CueMix binary (default below)
#   CUEMIX_PORT  debugging port (default 9222; must match cuemix.config.json)
set -euo pipefail

CUEMIX_APP="${CUEMIX_APP:-$HOME/Projects/com.motu.CueMix5-1.0.0/com.motu.cuemix5}"
CUEMIX_PORT="${CUEMIX_PORT:-9222}"

if curl -fsS "http://127.0.0.1:${CUEMIX_PORT}/json/version" >/dev/null 2>&1; then
  echo "Debugging port ${CUEMIX_PORT} is already up; not starting another CueMix." >&2
  exit 0
fi

if pgrep -f -x "$CUEMIX_APP" >/dev/null 2>&1; then
  echo "CueMix is running without the debugging port. Quit it, then run this again." >&2
  exit 1
fi

# --remote-debugging-address is not set: Chromium binds the port to 127.0.0.1 only.
exec "$CUEMIX_APP" --remote-debugging-port="$CUEMIX_PORT" "$@"
