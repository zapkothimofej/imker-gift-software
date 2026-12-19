import type {
  Hive,
  HiveAction,
  HiveChange,
  Note,
  NoteChange,
  NoteAction,
  Site,
  StoredState,
} from "./hive-state";
import type postgres from "postgres";

export function validPhotoNoteId(id: unknown): id is string {
  return typeof id === "string" && id.length <= 100 && /^note-[0-9]+-[a-f0-9]+$/.test(id);
}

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

// The original note stays immutable for older clients. Text and trash status
// are independent, so an offline text edit can never undo a deletion.
type Change = NoteChange | HiveChange;
function compareChanges(a: Change, b: Change) {
  const hidden = (c: Change) => c.kind === "delete" || c.kind === "archive";
  return a.sequence - b.sequence || Number(hidden(a)) - Number(hidden(b)) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function changesOf<T extends Change>(
  input: T[] | undefined,
  parse: (change: T, stamp: { id: string; sequence: number; at: string }) => T,
) {
  if (input === undefined) return {};
  if (!Array.isArray(input)) throw new InvalidJournal();
  const ids = new Set<string>();
  const changes = input.map(change => {
    const id = text(change?.id);
    const at = text(change.at);
    const sequence = change.sequence;
    if (ids.has(id) || !Number.isSafeInteger(sequence) || sequence < 1 ||
        sequence > input.length || !Number.isFinite(Date.parse(at))) throw new InvalidJournal();
    ids.add(id);
    return parse(change, { id, sequence, at });
  }).sort(compareChanges);
  return changes.length ? { changes } : {};
}

function noteChanges(note: Note) {
  return changesOf<NoteChange>(note.changes, (change, stamp) => {
    if (change.kind === "delete" || change.kind === "restore") return { ...stamp, kind: change.kind };
    if (change.kind !== "edit") throw new InvalidJournal();
    const done = text(change.done, false);
    const next = text(change.next, false);
    if (!done.trim() && !next.trim()) throw new InvalidJournal();
    return { ...stamp, kind: "edit", done, next };
  });
}

// Keep the original hive and its ID intact for old offline clients, just like
// note text. A rename and an archive on different devices are independent.
function hiveChanges(hive: Hive) {
  return changesOf<HiveChange>(hive.changes, (change, stamp) => {
    if (change.kind === "archive" || change.kind === "restore") return { ...stamp, kind: change.kind };
    if (change.kind === "move") {
      if (change.site === null) return { ...stamp, kind: "move", site: null };
      const name = text(change.site?.name);
      const address = text(change.site.address, false);
      const p = change.site.point;
      if (name.length > 100 || address.length > 500 || (p !== null &&
          (!Number.isFinite(p?.lat) || Math.abs(p.lat) > 90 ||
           !Number.isFinite(p?.lng) || Math.abs(p.lng) > 180))) throw new InvalidJournal();
      return { ...stamp, kind: "move", site: { name, address, point: p && { lat: p.lat, lng: p.lng } } };
    }
    if (change.kind !== "rename") throw new InvalidJournal();
    return { ...stamp, kind: "rename", name: text(change.name) };
  });
}

export function changeHive(hive: Hive, action: HiveAction, id: string): Hive {
  const changes = hive.changes ?? [];
  // Older clients validate sequence <= visible change count. Keep site moves
  // on a separate sequence so hiding them never creates gaps in their history.
  const previous = latest(changes, c => (c.kind === "move") === (action.kind === "move"));
  const sequence = (previous?.sequence ?? 0) + 1;
  const change = { ...action, id, sequence, at: new Date().toISOString() };
  return { ...hive, changes: [...changes, change].sort(compareChanges) };
}

// Shared by the browser and the native client, including older JS runtimes.
function latest<T extends Change>(changes: T[] | undefined, matches: (item: T) => boolean) {
  if (!changes) return;
  for (let i = changes.length - 1; i >= 0; i--) {
    if (matches(changes[i])) return changes[i];
  }
}

export function hiveName(hive: Hive) {
  const edit = latest(hive.changes, c => c.kind === "rename");
  return edit?.kind === "rename" ? edit.name : hive.name;
}

export function isArchived(hive: Hive) {
  return latest(hive.changes, c => c.kind === "archive" || c.kind === "restore")?.kind === "archive";
}

export function hiveLists(hives: Hive[]) {
  const visible: Hive[] = [];
  const archived: Hive[] = [];
  for (const hive of hives) (isArchived(hive) ? archived : visible).push(hive);
  // Two devices can independently archive each other's last visible colony.
  // Never leave an empty picker or discard either history in that case.
  if (!visible.length && archived.length) visible.push(archived.shift()!);
  return { visible, archived };
}

export function isDeleted(note: Note) {
  return latest(note.changes, c => c.kind !== "edit")?.kind === "delete";
}

export function noteCounts(notes: readonly Note[]) {
  const counts = new Map<string, number>();
  for (const note of notes) {
    if (!isDeleted(note)) counts.set(note.hiveId, (counts.get(note.hiveId) ?? 0) + 1);
  }
  return counts;
}

export function currentNote(note: Note): Note {
  const change = latest(note.changes, c => c.kind === "edit");
  return change?.kind === "edit" ? { ...note, done: change.done, next: change.next } : note;
}

export function hiveEntries(notes: Note[], hiveId: string) {
  const active: Note[] = [];
  const trash: Note[] = [];
  for (const note of notes) {
    if (note.hiveId !== hiveId) continue;
    (isDeleted(note) ? trash : active).push(currentNote(note));
  }
  return { active, trash };
}

export function previousTexts(note: Note) {
  const edits = note.changes?.filter((c) => c.kind === "edit") ?? [];
  return [{ done: note.done, next: note.next, at: note.createdAt }, ...edits]
    .slice(0, -1)
    .reverse();
}

export function changeNote(note: Note, action: NoteAction, id: string): Note {
  const changes = note.changes ?? [];
  if (isDeleted(note) !== (action.kind === "restore"))
    throw new JournalConflict();
  const sequence = (changes[changes.length - 1]?.sequence ?? 0) + 1;
  return {
    ...note,
    changes: [
      ...changes,
      { ...action, id, sequence, at: new Date().toISOString() },
    ],
  };
}

// Only compare a union against one of its inputs: it can only gain records.
export function hasAdditions(merged: StoredState, base: StoredState) {
  const size = (s: StoredState) =>
    s.notes.reduce((n, r) => n + (r.changes?.length ?? 0) + (r.photoCount ?? 0), 0) +
    s.hives.reduce((n, h) => n + (h.changes?.length ?? 0), 0);
  return (
    merged.notes.length !== base.notes.length ||
    merged.hives.length !== base.hives.length ||
    size(merged) !== size(base)
  );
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
    return { id, name: text(h.name), ...hiveChanges(h) };
  });
  const seen = new Set<string>();
  const notes = state.notes.map((n) => {
    const id = text(n?.id),
      hiveId = text(n.hiveId),
      createdAt = text(n.createdAt);
    if (
      seen.has(id) ||
      (n.photoCount !== undefined && (!validPhotoNoteId(id) || !Number.isInteger(n.photoCount) || n.photoCount < 1 || n.photoCount > 3)) ||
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
      ...(n.photoCount ? { photoCount: n.photoCount } : {}),
      ...noteChanges(n),
    };
  });
  return { hives, notes };
}

function sameSiteValue(a: Site | null, b: Site | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.name !== b.name || a.address !== b.address) return false;
  if (a.point === b.point) return true;
  if (!a.point || !b.point) return false;
  return a.point.lat === b.point.lat && a.point.lng === b.point.lng;
}

function sameChange(a: Change, b: Change): boolean {
  if (a === b) return true;
  if (a.id !== b.id || a.at !== b.at || a.sequence !== b.sequence || a.kind !== b.kind) return false;
  switch (a.kind) {
    case "edit":
      return b.kind === "edit" && a.done === b.done && a.next === b.next;
    case "rename":
      return b.kind === "rename" && a.name === b.name;
    case "move":
      return b.kind === "move" && sameSiteValue(a.site, b.site);
    default:
      return true;
  }
}

// Mobile records are append-only. A missing record never means deletion.
function union<T extends { id: string }>(
  base: T[],
  more: T[],
  combine?: (a: T, b: T) => T,
  same?: (a: T, b: T) => boolean,
) {
  const rows = new Map(base.map((row) => [row.id, row]));
  for (const row of more) {
    const old = rows.get(row.id);
    if (old && combine) {
      rows.set(row.id, combine(old, row));
      continue;
    }
    if (old && (same ? !same(old, row) : JSON.stringify(old) !== JSON.stringify(row)))
      throw new JournalConflict();
    rows.set(row.id, row);
  }
  return Array.from(rows.values());
}
export function mergeHive(a: Hive, b: Hive): Hive {
  if (a.id !== b.id || a.name !== b.name) throw new JournalConflict();
  if (!b.changes?.length) return a;
  if (!a.changes?.length) return b;
  return { id: a.id, name: a.name, changes: union(a.changes, b.changes, undefined, sameChange).sort(compareChanges) };
}

export function mergeNote(a: Note, b: Note): Note {
  const { changes: left = [], ...original } = a;
  const { changes: right = [], ...other } = b;
  if (original.id !== other.id || original.hiveId !== other.hiveId ||
      original.createdAt !== other.createdAt || original.done !== other.done || original.next !== other.next)
    throw new JournalConflict();
  if (a.photoCount && b.photoCount && a.photoCount !== b.photoCount) throw new JournalConflict();
  if (!right.length && (!b.photoCount || a.photoCount)) return a;
  if (!left.length && (!a.photoCount || b.photoCount)) return b;
  // Older clients omit attachment metadata when editing text.
  if (b.photoCount) original.photoCount = b.photoCount;
  const changes = union(left, right, undefined, sameChange).sort(compareChanges);
  return changes.length ? { ...original, changes } : original;
}

export function sortNotes(notes: Note[]) {
  // Parsing ISO stamps once avoids O(n log n) date parsing during a large sync.
  const times = new Map(notes.map(n => [n.id, Date.parse(n.createdAt)]));
  return notes.sort((a, b) =>
    times.get(b.id)! - times.get(a.id)! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function mergeValidated(a: StoredState, b: StoredState): StoredState {
  return {
    hives: union(a.hives, b.hives, mergeHive),
    notes: sortNotes(union(a.notes, b.notes, mergeNote)),
  };
}

export function mergeJournal(
  base: StoredState,
  more: StoredState,
): StoredState {
  return mergeValidated(journal(base), journal(more));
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

// Only project the outgoing copy. Older uploads are merged with the full
// server state, so editing a colony on an old phone cannot erase its site.
export function forJournalClient(result: { revision: number; journal?: StoredState }, sites: boolean) {
  if (sites || !result.journal) return result;
  const hives = result.journal.hives.map(h => {
    if (!h.changes?.some(c => c.kind === "move")) return h;
    const changes = h.changes.filter(c => c.kind !== "move");
    return changes.length ? { ...h, changes } : { id: h.id, name: h.name };
  });
  return { ...result, journal: { ...result.journal, hives } };
}

export async function exchange(
  sql: ReturnType<typeof postgres>,
  accountId: string,
  revision: number,
  incoming?: StoredState,
) {
  if (!Number.isSafeInteger(revision) || revision < 0)
    throw new InvalidJournal();
  if (incoming === undefined) {
    // Read a consistent revision and payload in a single round trip. A routine
    // refresh at the current revision never reads the journal into JavaScript.
    const [row] = await sql`select j.revision,
      case when j.revision <> ${revision} then j.journal end as journal
      from beta_accounts a left join beta_journals j on j.account_id=a.id where a.id=${accountId}`;
    if (!row) throw new JournalConflict();
    const currentRevision: number = row.revision ?? 0;
    return row.journal == null ? { revision: currentRevision } :
      { revision: currentRevision, journal: journal(row.journal) };
  }
  const upload = journal(incoming);
  return sql.begin(async (tx) => {
    // Serialize the first upload too, even when no journal exists yet.
    const [account] =
      await tx`select id from beta_accounts where id=${accountId} for update`;
    if (!account) throw new JournalConflict();
    const [row] = await tx`select revision,journal from beta_journals where account_id=${accountId}`;
    const current = row ? journal(row.journal) : undefined;
    const merged = current ? mergeValidated(current, upload) : { ...upload, notes: sortNotes(upload.notes) };
    if (current && !hasAdditions(merged, current))
      return { revision: row.revision as number, journal: current };
    const [saved] =
      await tx`insert into beta_journals(account_id,revision,journal) values(${accountId},1,${JSON.stringify(merged)}::text::jsonb)
      on conflict(account_id) do update set journal=excluded.journal,revision=beta_journals.revision+1,updated_at=now() returning revision`;
    return { revision: saved.revision as number, journal: merged };
  });
}
