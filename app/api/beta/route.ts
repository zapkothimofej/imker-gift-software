import { authorize } from "../../lib/beta";

export async function POST(request: Request) {
  const reply = (status: number, body: unknown = {}) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  if (
    !["ios", "android"].includes(body?.platform) ||
    !["check", "delete"].includes(body?.action)
  )
    return reply(400);
  if (!request.headers.get("authorization")?.startsWith("Bearer "))
    return reply(401);
  try {
    const result = await authorize(
      request,
      body.platform,
      body.action === "delete",
    );
    return reply(
      result.status,
      body.action === "check" ? result.seat : undefined,
    );
  } catch {
    return reply(503);
  }
}
