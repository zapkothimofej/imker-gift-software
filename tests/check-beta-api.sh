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
import {checkBeta} from "./mobile/scripts/check-beta.mjs";
const config={ios:{bundleIdentifier:"fixture"},android:{package:"fixture"},extra:{eas:{projectId:"fixture"}}};
const env={EXPO_PUBLIC_BETA:"1",EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:"pk_live_fixture"};
const request=(url,init)=>fetch("http://127.0.0.1:3987"+new URL(url).pathname,init);
assert.deepEqual(await checkBeta(config,env,request),[]);
env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_live_other";
assert.match((await checkBeta(config,env,request))[0],/403/);
console.log("Local API gates OK");
JS
