import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { refreshTestPlan, testPlan } from "../app/lib/premium-test.ts";

const future = "2099-01-01T00:00:00Z";
function snapshot(product = "premium_monthly", fields = {}) {
  return {
    entitlements: { premium: { product_identifier: product, expires_date: future } },
    subscriptions: { [product]: { is_sandbox: true, expires_date: future, ...fields } },
  };
}

test("Test Store only, cancellation keeps time paid for, expiry and refund end access", () => {
  for (const product of ["premium_monthly", "premium_annual"]) {
    assert.equal(testPlan(snapshot(product)).product, product);
    assert.equal(testPlan(snapshot(product, { unsubscribe_detected_at: "2026-01-01" })).cancelled, true);
    for (const fields of [{ is_sandbox: false }, { refunded_at: "2026-01-01" },
      { expires_date: "invalid" }, { expires_date: "2025-01-01" }])
      assert.equal(testPlan(snapshot(product, fields)), null);
  }
  assert.equal(testPlan(snapshot("other")), null);
  assert.equal(testPlan({ entitlements: {}, subscriptions: {} }), null);
  assert.equal(testPlan(snapshot(), Date.parse(future)), null);
});

test("Isolated database: stable customer across devices, no cross-account access, refund and deletion",
  { skip: !process.env.BETA_TEST_DATABASE_URL }, async t => {
    const sql = postgres(process.env.BETA_TEST_DATABASE_URL);
    t.after(() => sql.end());
    assert.equal((await sql`select to_regclass('beta_accounts') as existing`)[0].existing, null);
    for (const name of ["beta", "premium-test"])
      await sql.unsafe(await readFile(new URL("../db/" + name + ".sql", import.meta.url), "utf8"));
    const [a,b] = await sql`insert into beta_accounts(email,platform,seat) values
      ('one@example.com','ios',1),('two@example.com','android',1) returning id`;
    let subscriber = snapshot();
    const get = async (url, opts) => {
      assert.match(url, /^https:\/\/api\.revenuecat\.com\/v1\/subscribers\/[a-f0-9-]{36}$/);
      assert.equal(opts.headers.Authorization, "Bearer test_fixture");
      return Response.json({ subscriber });
    };
    const sync = id => refreshTestPlan(sql, "test_fixture", id, get);
    await assert.rejects(refreshTestPlan(sql, "appl_live", a.id, get));
    const [first, second] = await Promise.all([sync(a.id), sync(a.id)]);
    assert.equal(first.active, true);
    assert.deepEqual(first, second);
    assert.notEqual((await sync(b.id)).customer, first.customer);
    await assert.rejects(refreshTestPlan(sql, "test_fixture", a.id, async () => new Response(null, {status:503})));
    assert.equal((await sql`select product from premium_test where account_id=${a.id}`)[0].product, "premium_monthly");
    subscriber = snapshot("premium_monthly", { refunded_at: "2026-12-01" });
    assert.equal((await sync(a.id)).active, false);
    assert.equal((await sql`select product from premium_test where account_id=${a.id}`)[0].product, null);
    await sql`delete from beta_accounts where id=${a.id}`;
    assert.equal((await sql`select * from premium_test`).length, 1);
  });
