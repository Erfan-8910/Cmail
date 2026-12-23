#!/bin/bash
# Cmail v3.3.4 — full regression cycle: build, the Node-only perf suite, then
# the server suites on fresh local D1 in order.
set -e
cd "$(dirname "$0")/.."

fresh() {
  pkill -f "wrangler dev" 2>/dev/null || true
  sleep 2
  rm -rf .wrangler/state
  npx wrangler dev --port 8787 --ip 127.0.0.1 --test-scheduled > /tmp/wrangler-dev.log 2>&1 &
  for i in $(seq 1 40); do
    curl -s -o /dev/null http://127.0.0.1:8787/api/health && break
    sleep 1
  done
  # warm the database so the direct-sqlite seeders never race the first flush
  curl -s -X POST http://127.0.0.1:8787/api/setup/init -H 'content-type: application/json' -H "origin: http://127.0.0.1:8787" -d '{}' > /dev/null
  sleep 1
  echo "  … fresh dev on :8787"
}

echo "== build the bundle first (the stamp must ride) =="
npm run build --silent

echo "== v3.3.4 perf suite (Simple mode, idle pause, persistence) =="
node scripts/test-334.mjs

echo "== v3.3.4 UI/perf/bell focused suite =="
node scripts/test-334-ui.mjs

echo "== v3.3.4 round 3 (phone rebuild, mail list, cursor, sending, domains) =="
node scripts/test-334-round3.mjs

echo "== v3.3.4 round 4 (top bar, drawer/z-order, inbox/reader/compose, swipe, upload meter) ==="
node scripts/test-334-round4.mjs

echo "== security matrix =="
fresh
node scripts/test-security.mjs

echo "== v3.3.2 suite (the send gate stays true) =="
fresh
node scripts/test-332.mjs

echo "== v3.3.3 suite (the guided room, the via picker, the paperwork) =="
fresh
node scripts/test-333.mjs

echo "== i18n parity =="
node scripts/check-i18n.mjs

echo "== all green =="
