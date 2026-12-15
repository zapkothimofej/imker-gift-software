import { authorize, database } from "../../lib/beta";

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

// Build probe. Only the public app key is sent, no account or journal data.
export async function GET(request: Request) {
  const reply = (status: number) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  const key = request.headers.get("x-beta-publishable-key");
  if (!key?.startsWith("pk_live_") || key !== process.env.CLERK_PUBLISHABLE_KEY)
    return reply(403);
  if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_live_") || !process.env.ELEVENLABS_API_KEY)
    return reply(503);
  try {
    const sql = database();
    await sql`select a.clerk_user_id, a.dictation_count, a.dictation_day, j.revision, j.journal
      from beta_accounts a left join beta_journals j on j.account_id=a.id limit 0`;
    return reply(204);
  } catch {
    return reply(503);
  }
}
