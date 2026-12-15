import test from "node:test";
import assert from "node:assert/strict";
import { signInProviders, loginResult } from "../mobile/src/social-login.ts";

test("only sign-in factors exposed by Clerk get buttons", () => {
  const available = (...first_factors) => signInProviders(first_factors);
  assert.deepEqual(available("ticket", "email_code", "oauth_token_apple"), []);
  assert.deepEqual(available("oauth_google", "oauth_google"), ["oauth_google"]);
  assert.deepEqual(available("oauth_apple", "oauth_google"), [
    "oauth_google",
    "oauth_apple",
  ]);
  assert.deepEqual(signInProviders({}), []);
  assert.deepEqual(signInProviders("oauth_google"), []);
});

test("cancel, failed handoff and a completed Clerk session stay distinct", () => {
  const result = {
    createdSessionId: null,
    authSessionResult: { type: "success" },
  };
  for (const type of ["cancel", "dismiss"]) {
    assert.equal(
      loginResult({ ...result, authSessionResult: { type } }),
      "cancel",
    );
  }
  assert.equal(loginResult(result), "incomplete");
  assert.equal(
    loginResult({ ...result, authSessionResult: null }),
    "incomplete",
  );
  assert.equal(
    loginResult({ ...result, createdSessionId: "session" }),
    "complete",
  );
  assert.equal(
    loginResult({
      ...result,
      signIn: { existingSession: { sessionId: "session" } },
    }),
    "complete",
  );
});
