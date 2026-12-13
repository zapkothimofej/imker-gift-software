import type { Hive, Note, StoredState } from "./hive-state";
import type postgres from "postgres";

export class JournalConflict extends Error {}
export class InvalidJournal extends Error {}

function text(value: unknown, required = true): string {
  if (
    typeof value !== "string" ||
    (required && !value.trim()) ||
    value.includes("\0")
  )
    throw new InvalidJournal();
  return value;
}

// Only the journal crosses the network. Never store settings or request metadata.
export function journal(value: unknown): StoredState {
  const state = value as StoredState;
  if (
    !Array.isArray(state?.hives) ||
    !state.hives.length ||
    !Array.isArray(state.notes)
  )
    throw new InvalidJournal();
  const ids = new Set<string>();
  const hives = state.hives.map((h) => {
    const id = text(h?.id);
    if (ids.has(id)) throw new InvalidJournal();
    ids.add(id);
    return { id, name: text(h.name) };
  });
  const seen = new Set<string>();
  const notes = state.notes.map((n) => {
    const id = text(n?.id),
      hiveId = text(n.hiveId),
      createdAt = text(n.createdAt);
    if (
      seen.has(id) ||
      !ids.has(hiveId) ||
      !Number.isFinite(Date.parse(createdAt))
    )
      throw new InvalidJournal();
    seen.add(id);
    return {
      id,
      hiveId,
      done: text(n.done, false),
      next: text(n.next, false),
      createdAt,
    };
  });
  return { hives, notes };
}

// Mobile records are append-only. A missing record never means deletion.
function union<T extends Hive | Note>(base: T[], more: T[]) {
  const rows = new Map(base.map((row) => [row.id, row]));
  for (const row of more) {
    const old = rows.get(row.id);
    if (old && JSON.stringify(old) !== JSON.stringify(row))
      throw new JournalConflict();
    rows.set(row.id, row);
  }
  return Array.from(rows.values());
}
export function mergeJournal(
  base: StoredState,
  more: StoredState,
): StoredState {
  const a = journal(base),
    b = journal(more);
  return {
    hives: union(a.hives, b.hives),
    notes: union(a.notes, b.notes).sort(
      (a, b) =>
        Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    ),
  };
}

// A new install has eight placeholder hives until the first server response.
// Local edits made during download always win over the placeholder flag.
export function receiveJournal(
  remote: StoredState,
  local: StoredState & { revision: number; dirty: boolean },
) {
  if (local.revision === 0 && !local.dirty) return journal(remote);
  return mergeJournal(remote, local);
}

export async function exchange(
  sql: ReturnType<typeof postgres>,
  accountId: string,
  revision: number,
  incoming?: StoredState,
) {
  if (!Number.isSafeInteger(revision) || revision < 0)
    throw new InvalidJournal();
  const upload = incoming === undefined ? undefined : journal(incoming);
  return sql.begin(async (tx) => {
    // Serialize the first upload too, even when no journal exists yet.
    const [account] =
      await tx`select id from beta_accounts where id=${accountId} for update`;
    if (!account) throw new JournalConflict();
    const [row] =
      await tx`select revision from beta_journals where account_id=${accountId}`;
    if (!upload && row?.revision === revision) return { revision };
    const current = row
      ? journal(
          (
            await tx`select journal from beta_journals where account_id=${accountId}`
          )[0].journal,
        )
      : undefined;
    if (!upload && !current) return { revision: 0 };
    const merged = upload ? mergeJournal(current ?? upload, upload) : current!;
    if (
      current &&
      merged.notes.length === current.notes.length &&
      merged.hives.length === current.hives.length
    )
      return { revision: row.revision as number, journal: current };
    const [saved] =
      await tx`insert into beta_journals(account_id,revision,journal) values(${accountId},1,${JSON.stringify(merged)}::text::jsonb)
      on conflict(account_id) do update set journal=excluded.journal,revision=beta_journals.revision+1,updated_at=now() returning revision`;
    return { revision: saved.revision as number, journal: merged };
  });
}
