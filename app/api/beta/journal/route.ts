import { authorize, database } from "../../../lib/beta";
import {
  exchange, forJournalClient,
  JournalConflict,
  InvalidJournal,
} from "../../../lib/journal-sync";

export async function POST(request: Request) {
  const reply = (status: number, body: unknown = {}) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (!request.headers.get("authorization")?.startsWith("Bearer "))
    return reply(401);
  const platform = request.headers.get("x-beta-platform");
  if (platform !== "ios" && platform !== "android") return reply(400);
  try {
    const { seat, status } = await authorize(request, platform);
    if (!seat) return reply(status);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4_000_000) return reply(413);
    const body = JSON.parse(raw);
    if (body?.accountId !== seat.id) return reply(403);
    return reply(
      200,
      forJournalClient(
        await exchange(database(), seat.id, body.revision, body.journal),
        request.headers.get("x-journal-sites") === "1",
      ),
    );
  } catch (error) {
    if (error instanceof JournalConflict) return reply(409);
    if (error instanceof InvalidJournal || error instanceof SyntaxError)
      return reply(400);
    return reply(503);
  }
}
