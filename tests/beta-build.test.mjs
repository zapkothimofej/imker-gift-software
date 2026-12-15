import assert from "node:assert/strict";
import test from "node:test";
import { checkBeta } from "../mobile/scripts/check-beta.mjs";

const app = { ios: { bundleIdentifier: "org.example.app" }, android: { package: "org.example.app" }, extra: { eas: { projectId: "example" } } };
const env = { EXPO_PUBLIC_BETA: "1", EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_example" };

test("store checks send no credentials and require all three routes to deny anonymous requests", async () => {
  const calls = [];
  const issues = await checkBeta(app, env, async (url, init) => {
    calls.push(url);
    assert.equal(init.headers.authorization, undefined);
    assert.equal(init.redirect, "error");
    return { status: init.method === "POST" ? 401 : 204 };
  });
  assert.deepEqual(issues, []);
  assert.equal(new Set(calls).size, 3);
  for (const status of [200, 404, 503])
    assert.equal((await checkBeta(app, env, async () => ({ status }))).length, 4);
});

test("store checks reject local mode, test keys, missing project and insecure endpoints", async () => {
  const issues = await checkBeta({}, { EXPO_PUBLIC_BETA: "0", EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_example", EXPO_PUBLIC_API_URL: "http://localhost" });
  assert.equal(issues.length, 6);
});
