#!/bin/sh
# Run after npm run build against an isolated database and dummy keys.
set -eu
db="imker_probe_$$"
createdb "$db"
pid=""
trap 'if [ -n "$pid" ]; then kill "$pid" || true; wait "$pid" || true; fi; dropdb "$db"' EXIT
psql -v ON_ERROR_STOP=1 -d "$db" -f db/beta.sql >/dev/null
BETA_DATABASE_URL="postgres://localhost/$db" CLERK_PUBLISHABLE_KEY=pk_live_fixture CLERK_SECRET_KEY=sk_live_fixture ELEVENLABS_API_KEY=fixture ./node_modules/.bin/next start -H 127.0.0.1 -p 3987 &
pid=$!
curl --retry 4 --retry-connrefused -sf http://127.0.0.1:3987/api/health
kill -0 "$pid"
node --input-type=module <<'JS'
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:3987";
for (const [key, status] of [["pk_live_fixture", 204], ["pk_live_other", 403]]) {
  const response = await fetch(origin + "/api/beta", {
    headers: { "x-beta-publishable-key": key }, redirect: "error", signal: AbortSignal.timeout(8000),
  });
  assert.equal(response.status, status);
}
for (const path of ["/api/web/journal", "/api/beta", "/api/beta/journal", "/api/beta/transcribe", "/api/beta/photos"]) {
  const response = await fetch(origin + path, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { "content-type": "application/json", "x-beta-platform": "ios" },
    body: JSON.stringify({ platform: "ios", action: "check" }),
  });
  assert.equal(response.status, 401, path);
}
console.log("Local API gates OK");
JS
