import { photoRequest } from "../../../lib/photo-request";
import { authorize, database } from "../../../lib/beta";
import { exchange, forJournalClient, JournalConflict, InvalidJournal } from "../../../lib/journal-sync";

export async function POST(request: Request) {
  const reply = (status: number, body: unknown = {}) =>
    Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!request.headers.get("authorization")?.startsWith("Bearer ")) return reply(401);
  if (Number(request.headers.get("content-length")) > 4_000_000) return reply(413);
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4_000_000) return reply(413);
    const body = JSON.parse(raw);
    if (body?.action === "delete-account-permanently") {
      const { status } = await authorize(request, "web", true);
      return reply(status, { deleted: status === 200 });
    }
    const { seat, status } = await authorize(request, "web");
    if (!seat) return reply(status);
    const sql = database();
    if (body?.action === "photo") return await photoRequest(sql, seat.id, body);
    if (body?.action === "history") {
      const versions = await sql`select revision,saved_at from journal_versions
        where account_id=${seat.id} order by revision desc limit 20`;
      return reply(200, { versions });
    }
    if (body?.action === "download" && Number.isSafeInteger(body.revision)) {
      const [version] = await sql`select journal from journal_versions
        where account_id=${seat.id} and revision=${body.revision}`;
      return version ? reply(200, version) : reply(404);
    }
    if (body?.action !== "sync") return reply(400);
    return reply(200, forJournalClient(
        await exchange(sql, seat.id, body.revision, body.journal),
        request.headers.get("x-journal-sites") === "1",
      ));
  } catch (error) {
    if (error instanceof JournalConflict) return reply(409);
    if (error instanceof InvalidJournal || error instanceof SyntaxError) return reply(400);
    return reply(503);
  }
}
