import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { mobileSubscription } from "../app/lib/mobile-subscription.ts";

test("Mobile Dodo sandbox: isolated access, repeated checkout and lifecycle", async t => {
  const url = process.env.BETA_TEST_DATABASE_URL;
  assert.ok(url);
  const sql = postgres(url);
  t.after(() => sql.end());
  assert.equal((await sql`select to_regclass('beta_accounts') as existing`)[0].existing, null);
  await sql.unsafe(await readFile(new URL("../db/beta.sql", import.meta.url), "utf8"));
  const [a,b] = await sql`insert into beta_accounts(email,platform,seat) values
    ('one@example.com','ios',1),('two@example.com','android',1) returning id`;
  let checkouts=0, customers=0, subs=[];
  const price = { type:"recurring_price", currency:"EUR", price:1999,
    tax_inclusive:true, payment_frequency_count:1, payment_frequency_interval:"Year" };
  const checkout = "https://test.checkout.dodopayments.com/session/test";
  const portal = "https://test.customer.dodopayments.com/test";
  const product = "pdt_0NuExKXTfENEZxqpMhLUp";
  const monthly = "pdt_0NuExKZY5A81QtlGLf7q4";
  let expected=product;
  const api = {
    products:{retrieve:async id=>{assert.equal(id,expected);return {price}}},
    customers:{
      create: async ({email})=>{assert.match(email,/^medova-.*@example.com$/);return {customer_id:"cus_"+ ++customers}},
      customerPortal:{create: async id=>{assert.equal(id,"cus_1");return {link:portal}}},
    },
    checkoutSessions:{create:async input=>{
      checkouts++;
      assert.deepEqual(input.product_cart,[{product_id:expected,quantity:1}]);
      assert.equal(input.customer.customer_id,"cus_1");
      return {checkout_url:checkout};
    }},
    subscriptions:{list:({customer_id})=>{
      assert.equal(customer_id,"cus_1"); return subs;
    }},
  };
  const run = (action,seat=a,plan="annual")=>mobileSubscription(sql,api,seat.id,action,plan);
  assert.deepEqual(await run("status"),{state:"none"});
  price.price=1500;
  await assert.rejects(run("checkout"),/subscription plan/);
  price.price=1999;
  const results=await Promise.all([run("checkout"),run("checkout")]);
  assert.deepEqual(results.map(r=>r.url),[checkout,checkout]);
  assert.equal(checkouts,1);
  assert.equal(customers,1);
  expected=monthly;
  price.price=299;
  await assert.rejects(run("checkout",a,"monthly"),/subscription plan/);
  price.payment_frequency_interval="Month";
  await run("checkout",a,"monthly");
  assert.equal(checkouts,2);
  assert.equal(customers,1);
  const sub = {customer:{customer_id:"other"},product_id:product,status:"active"};
  subs=[sub];
  await assert.rejects(run("portal"),/mismatch/);
  sub.customer.customer_id="cus_1";
  assert.deepEqual(await run("checkout"),{state:"active"});
  assert.deepEqual(await run("portal"),{state:"active",url:portal});
  assert.deepEqual(await run("portal",b),{state:"none"});
  sub.product_id=monthly;
  assert.equal((await run("checkout")).state,"active");
  assert.equal(checkouts,2);
  sub.cancel_at_next_billing_date=true;
  assert.equal((await run("status")).state,"ending");
  for (const [status,state] of [["pending","pending"],["past_due","attention"],["expired","none"]]) {
    sub.status=status;
    assert.equal((await run("status")).state,state);
  }
  await sql`delete from beta_accounts where id=${a.id}`;
  assert.equal((await sql`select * from beta_dodo_test`).length,0);
});
