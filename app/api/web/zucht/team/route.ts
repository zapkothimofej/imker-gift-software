import { authorize, database } from "../../../../lib/beta";
import { grant, revoke, roster, sharedState } from "../../../../lib/zucht-team";
import { validate } from "../../../../../public/zucht/model.js";
const reply = (status: number, data: unknown = {}) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(request: Request) {
  if (!request.headers.get("authorization")?.startsWith("Bearer "))
    return reply(401);
  try {
    const { seat, status } = await authorize(request, "web");
    if (!seat) return reply(status);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 2000000) return reply(413);
    const body = JSON.parse(raw),
      sql = database();
    if (body?.action === "list") return reply(200, await roster(sql, seat.id));
    if (
      body?.action === "grant" &&
      typeof body.email === "string" &&
      body.email.length <= 254
    )
      return reply((await grant(sql, seat.id, body.email)) ? 200 : 400);
    if (
      typeof body?.id !== "string" ||
      !/^([a-f0-9]{8})-([a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(body.id)
    )
      return reply(400);
    if (body.action === "revoke") {
      await revoke(sql, seat.id, body.id);
      return reply(200);
    }
    if (body.action === "write") {
      if (!Number.isSafeInteger(body.revision) || body.revision <= 0)
        return reply(400);
      try {
        validate(body.data);
      } catch {
        return reply(400);
      }
    } else if (body.action !== "read") return reply(400);
    const result = await sharedState(
      sql,
      seat.id,
      body.id,
      body.action === "write" ? body : undefined,
    );
    return reply(result.status, result.state);
  } catch (e) {
    return reply(e instanceof SyntaxError ? 400 : 503);
  }
}
