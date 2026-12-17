import type postgres from "postgres";

type Database = ReturnType<typeof postgres>;

export async function readPhoto(sql: Database, accountId: string, noteId: string, slot: number) {
  const [row] = await sql`select jpeg from journal_photos
    where account_id=${accountId} and note_id=${noteId} and slot=${slot}`;
  return row?.jpeg as Buffer | undefined;
}

export async function savePhoto(sql: Database, accountId: string, noteId: string, slot: number, bytes: Buffer) {
  const [saved] = await sql`insert into journal_photos(account_id,note_id,slot,jpeg)
      select account_id,${noteId},${slot},${bytes}::bytea from beta_journals
      where account_id=${accountId} and exists (
        select 1 from jsonb_array_elements(journal->'notes') n
        where n->>'id'=${noteId} and (n->>'photoCount')::int > ${slot})
      on conflict(account_id,note_id,slot) do update set slot=excluded.slot
      where journal_photos.jpeg=excluded.jpeg returning slot`;
  return !!saved;
}
