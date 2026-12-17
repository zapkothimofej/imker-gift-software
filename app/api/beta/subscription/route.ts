import DodoPayments from "dodopayments";
import { authorize, database } from "../../../lib/beta";
import { mobileSubscription } from "../../../lib/mobile-subscription";

export async function POST(request: Request) {
  const reply = (status: number, body: unknown = {}) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  if (!["ios", "android"].includes(body?.platform) ||
      !["status", "checkout", "portal"].includes(body?.action)) return reply(400);
  if (body.action === "checkout" && !["monthly", "annual"].includes(body.plan)) return reply(400);
  if (!request.headers.get("authorization")?.startsWith("Bearer ")) return reply(401);
  const bearerToken = process.env.DODO_TEST_API_KEY;
  if (!bearerToken) return reply(503, { state: "unconfigured" });
  try {
    const auth = await authorize(request, body.platform);
    if (!auth.seat) return reply(auth.status);
    const client = new DodoPayments({ bearerToken, environment: "test_mode", maxRetries: 0, timeout: 6000 });
    return reply(200, await mobileSubscription(database(), client, auth.seat.id, body.action, body.plan));
  } catch {
    return reply(503);
  }
}
