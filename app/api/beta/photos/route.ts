import { photoRequest } from "../../../lib/photo-request";
import { authorize, database } from "../../../lib/beta";

export async function POST(request: Request) {
  const reply = (status: number, body = {}) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (!request.headers.get("authorization")?.startsWith("Bearer "))
    return reply(401);
  const platform = request.headers.get("x-beta-platform");
  if (platform !== "ios" && platform !== "android") return reply(400);
  try {
    const { seat, status } = await authorize(request, platform);
    if (!seat) return reply(status);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 2_010_000) return reply(413);
    const body = JSON.parse(raw);
    if (body?.accountId !== seat.id) return reply(403);
    return await photoRequest(database(), seat.id, body);
  } catch (error) {
    return reply(error instanceof SyntaxError ? 400 : 503);
  }
}
