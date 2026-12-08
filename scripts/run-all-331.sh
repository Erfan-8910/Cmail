#!/bin/bash
# Cmail v3.3.1 — full regression cycle: fresh dev server, every suite in order.
set -e
cd "$(dirname "$0")/.."

fresh() {
  pkill -f "wrangler dev" 2>/dev/null || true
  sleep 2
  rm -rf .wrangler/state
  npx wrangler dev --port 8787 --test-scheduled > /tmp/wrangler-dev.log 2>&1 &
  for i in $(seq 1 40); do
    curl -s -o /dev/null http://127.0.0.1:8787/api/health && break
    sleep 1
  done
  # warm the database so the direct-sqlite seeders never race the first flush
  curl -s -X POST http://127.0.0.1:8787/api/setup/init -H 'content-type: application/json' -H "origin: http://127.0.0.1:8787" -d '{}' > /dev/null
  sleep 1
  echo "  … fresh dev on :8787"
}

echo "== security matrix =="
fresh
node scripts/test-security.mjs

echo "== v3.2 suite (own port 8791) =="
pkill -f "wrangler dev" 2>/dev/null || true
sleep 2
rm -rf /tmp/wf8791
npx wrangler dev --port 8791 --persist-to /tmp/wf8791 > /tmp/wrangler-8791.log 2>&1 &
for i in $(seq 1 40); do
  curl -s -o /dev/null http://127.0.0.1:8791/api/setup/status && break
  sleep 1
done
D1_PERSIST=/tmp/wf8791 node scripts/test-v32.mjs

echo "== v3.2.2 suite =="
fresh
bash scripts/bootstrap-dev.sh
node scripts/test-v322.mjs

echo "== v3.2.3 suite =="
fresh
bash scripts/bootstrap-dev.sh
node scripts/test-v323.mjs

echo "== v3.2.5 suite =="
fresh
node scripts/test-v325.mjs

echo "== v3.2.6 suite =="
fresh
node scripts/test-v326.mjs

echo "== v3.2.8 suite =="
fresh
node scripts/test-v328.mjs

echo "== v3.2.9 suite =="
fresh
node scripts/test-v329.mjs

echo "== v3.3.1 suite =="
fresh
node scripts/test-v331.mjs

echo "== i18n parity =="
node scripts/check-i18n.mjs

echo "== all green =="
