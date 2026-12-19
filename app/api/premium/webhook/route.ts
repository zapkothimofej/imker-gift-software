import { timingSafeEqual } from "node:crypto";
import { database } from "../../../lib/beta";
import { refreshTestPlan } from "../../../lib/premium-test";

export async function POST(request: Request) {
  const key = process.env.REVENUECAT_TEST_KEY;
  const secret = process.env.REVENUECAT_TEST_WEBHOOK_TOKEN;
  if (!key?.startsWith("test_") || !secret) return new Response(null, { status: 503 });
  const expected = Buffer.from("Bearer " + secret);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual))
    return new Response(null, { status: 401 });
  const event = (await request.json().catch(() => null))?.event;
  if (!event) return new Response(null, { status: 400 });
  if (event.environment === "SANDBOX") {
    const ids = [event.app_user_id, event.original_app_user_id, event.aliases,
      event.transferred_from, event.transferred_to].flat()
      .filter(id => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id));
    if (ids.length) {
      const sql = database();
      const rows = await sql`select account_id from premium_test where customer_id::text in ${sql(ids)}`;
      for (const row of rows) await refreshTestPlan(sql, key, row.account_id);
    }
  }
  return new Response(null, { status: 200 });
}
