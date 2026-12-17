import { authorize, database } from "../../../lib/beta";
import { readZucht, writeZucht, ZuchtConflict } from "../../../lib/zucht-db";
import { validate } from "../../../../public/zucht/model.js";

const reply = (status: number, data: unknown = {}) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

export async function POST(request: Request) {
  if (!request.headers.get("authorization")?.startsWith("Bearer "))
    return reply(401);
  if (Number(request.headers.get("content-length")) > 2_000_000)
    return reply(413);
  try {
    const { seat, status } = await authorize(request, "web");
    if (!seat) return reply(status);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 2_000_000) return reply(413);
    const body = JSON.parse(raw);
    if (body?.action === "read")
      return reply(200, await readZucht(database(), seat.id));
    if (
      body?.action !== "write" ||
      !Number.isSafeInteger(body.revision) ||
      body.revision < 0
    )
      return reply(400);
    try {
      validate(body.data);
    } catch {
      return reply(400);
    }
    return reply(
      200,
      await writeZucht(database(), seat.id, body.revision, body.data),
    );
  } catch (error) {
    if (error instanceof ZuchtConflict) return reply(409);
    if (error instanceof SyntaxError) return reply(400);
    return reply(503);
  }
}
