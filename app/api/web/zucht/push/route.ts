import { authorize, database } from "../../../../lib/beta";
import { pushConfig, sendPush } from "../../../../lib/zucht-push";
import { subscribe, unsubscribe } from "../../../../lib/zucht-push-db";
import {
  parseEndpoint,
  parseSubscription,
} from "../../../../lib/zucht-push-validation";

const reply = (status: number, body = {}) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(request: Request) {
  if (!request.headers.get("authorization")?.startsWith("Bearer "))
    return reply(401);
  if (Number(request.headers.get("content-length")) > 5000) return reply(413);
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 5000) return reply(413);
    const body = JSON.parse(raw);
    const { seat, status } = await authorize(request, "web");
    if (!seat) return reply(status);
    const sql = database();
    if (body?.action === "unsubscribe") {
      await unsubscribe(sql, seat.id, parseEndpoint(body.endpoint));
      return reply(200);
    }
    if (body?.action !== "subscribe") return reply(400);
    if (!pushConfig()) return reply(503);
    const input = parseSubscription(body.subscription);
    const lang = body.lang === "ru" ? "ru" : "de";
    if (!(await subscribe(sql, seat.id, input, lang))) return reply(409);
    const sent = await sendPush(
      input,
      lang === "ru"
        ? { title: "Вывод маток", body: "Пробное уведомление" }
        : { title: "Imker Zucht", body: "Test der Tageserinnerung" },
    );
    if (sent === "expired") await unsubscribe(sql, seat.id, input.endpoint);
    return reply(sent === "sent" ? 200 : 502);
  } catch (e) {
    return reply(
      e instanceof TypeError || e instanceof SyntaxError ? 400 : 503,
    );
  }
}
