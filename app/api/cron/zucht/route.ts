import { timingSafeEqual } from "node:crypto";
import { database } from "../../../lib/beta";
import {
  claim,
  delivered,
  release,
  recipients,
  unsubscribe,
} from "../../../lib/zucht-push-db";
import { pushConfig, sendPush } from "../../../lib/zucht-push";
import { reminder } from "../../../../public/zucht/reminders.js";

export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + secret);
  if (
    !secret ||
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  )
    return new Response(null, { status: 401 });
  if (!pushConfig()) return new Response(null, { status: 503 });
  const sql = database(),
    day = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Berlin",
    }).format(new Date());
  const pending = await recipients(sql);
  let sent = 0,
    failed = 0;
  async function worker() {
    for (let item = pending.pop(); item; item = pending.pop()) {
      const { accountId, subscription, lang, data } = item;
      const args = [sql, accountId, subscription.endpoint, day] as const;
      try {
        const message = reminder(data, day, lang);
        if (!message || !(await claim(...args))) continue;
        const result = await sendPush(subscription, message);
        if (result === "sent") {
          await delivered(...args);
          sent++;
        } else if (result === "expired")
          await unsubscribe(sql, accountId, subscription.endpoint);
        else {
          await release(...args);
          failed++;
        }
      } catch {
        failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  await sql`delete from beta_zucht_push_sends where day < current_date-30`;
  return Response.json(
    { sent, failed },
    { status: failed ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
