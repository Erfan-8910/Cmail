#!/bin/bash
# Cmail — one-call dev bootstrap for suites that sign in as
# erfan/Test-Local-1234 and expect one permanent address to exist
# (test-v322 / test-v323 historically ran against a warmed database).
set -e
cd "$(dirname "$0")/.."
B=http://127.0.0.1:8787

curl -s -X POST $B/api/setup/init -H 'content-type: application/json' -H "origin: $B" -d '{}' > /dev/null
ADMIN_OK=$(curl -s $B/api/setup/status | python3 -c "import json,sys; d=json.load(sys.stdin); print('1' if any(c.get('id')=='admin' and c.get('ok') for c in d.get('checks',[])) else '0')")
if [ "$ADMIN_OK" != "1" ]; then
  curl -s -X POST $B/api/setup/admin -H 'content-type: application/json' -H "origin: $B" -d '{"username":"erfan","password":"Test-Local-1234"}' > /dev/null
fi
TOKEN=$(curl -s -D - -o /dev/null -X POST $B/api/auth/login -H 'content-type: application/json' -H "origin: $B" -d '{"username":"erfan","password":"Test-Local-1234"}' | grep -i '^set-cookie' | sed 's/^[Ss]et-[Cc]ookie: //' | cut -d';' -f1 | tr -d '\r')
curl -s -X POST $B/api/setup/domain -H 'content-type: application/json' -H "origin: $B" -H "cookie: $TOKEN" -d '{"name":"probe.dev"}' > /dev/null || true
# verify the domain the honest direct way (the same step the DNS loop ends with)
python3 - <<'EOF'
import sqlite3, glob
db = [d for d in glob.glob('.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite') if not d.endswith('db.sqlite')][0]
con = sqlite3.connect(db, timeout=15)
con.execute("UPDATE domains SET status='verified', active=1, stage=3 WHERE name='probe.dev'")
con.commit(); con.close()
EOF
curl -s -X POST $B/api/addresses -H 'content-type: application/json' -H "origin: $B" -H "cookie: $TOKEN" -d '{"local":"chief","domain":"probe.dev","kind":"permanent","ttl_hours":24,"label":"probe"}' > /dev/null || true
echo "  … erfan + probe.dev address ready"
