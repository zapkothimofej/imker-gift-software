import { validPhotoNoteId } from "./journal-sync";
import { readPhoto, savePhoto } from "./journal-photos";
import type postgres from "postgres";

export async function photoRequest(
  sql: ReturnType<typeof postgres>,
  accountId: string,
  { noteId, slot, jpeg }: { noteId: string; slot: number; jpeg?: string },
) {
  const reply = (status: number, body = {}) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });

  if (
    !validPhotoNoteId(noteId) ||
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot > 2
  )
    return reply(400);

  if (jpeg === undefined) {
    const photo = await readPhoto(sql, accountId, noteId, slot);
    return photo ? reply(200, { jpeg: photo.toString("base64") }) : reply(404);
  }
  if (typeof jpeg !== "string" || jpeg.length > 2_000_000) return reply(400);
  const bytes = Buffer.from(jpeg, "base64");
  if (
    !jpeg.startsWith("/9j/") ||
    bytes.length < 4 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    return reply(400);
  const saved = await savePhoto(sql, accountId, noteId, slot, bytes);
  return reply(saved ? 200 : 409);
}
