#!/bin/sh
# Dev preview: API on 5000 (proxied) plus Vite on $PORT.
set -e
cd "$(dirname "$0")"

# Reclaim 5000 from a previous run of this script, and clear a stale Vite
# command lock so a restart never dead-ends on "Found another Vite dev process".
pkill -f "node dist/index.js" 2>/dev/null || true
pkill -f "vite --host" 2>/dev/null || true
sleep 1

cd ..
npm run build >/tmp/api-build.log 2>&1 || { echo "API build failed"; tail -20 /tmp/api-build.log; exit 1; }
PORT=5000 node dist/index.js >/tmp/api.log 2>&1 &
API_PID=$!
trap 'kill $API_PID 2>/dev/null' EXIT INT TERM

for i in $(seq 1 40); do
  if curl -sf http://127.0.0.1:5000/health >/dev/null 2>&1; then break; fi
  sleep 0.25
done

cd client
exec node ./node_modules/vite/bin/vite.js --host 0.0.0.0 --port "${PORT:-3000}" --strictPort --bypass-lock
