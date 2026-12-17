import type { Hive, Note, StoredState } from "./hive-state";

// Optional, user-confirmed hand-over of a daughter queen from Imker Zucht into
// an existing Logbuch colony. The journal format has no field for breeding
// data and the server drops unknown keys, so the transfer is stored as one
// ordinary note. Older clients and the server accept it unchanged.

export type QueenTransfer = {
  hiveId: string;
  queenId: string;
  mother: string;
  date: string;
  seriesId: number;
  transferId: string;
};

export type TransferErrorCode =
  "invalid-input" | "unknown-hive" | "archived-hive" | "conflict";

export class TransferError extends Error {
  readonly code: TransferErrorCode;
  constructor(code: TransferErrorCode, message?: string) {
    super(message ?? code);
    this.name = "TransferError";
    this.code = code;
  }
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
// Control characters would break the one-line layout of the note.
const CONTROL = /[\u0000-\u001f\u007f]/;

// Stable note ID: a repeated hand-over of the same Vorgang finds its note.
// Never matches the photo note pattern note-<digits>-<hex>.
export function transferNoteId(transferId: string) {
  return "zucht-" + transferId.toLowerCase();
}

function label(value: unknown, max: number): string {
  if (typeof value !== "string") throw new TransferError("invalid-input");
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max || CONTROL.test(trimmed))
    throw new TransferError("invalid-input");
  return trimmed;
}

function calendarDate(value: unknown): string {
  const match = typeof value === "string" ? ISO_DATE.exec(value) : null;
  if (!match) throw new TransferError("invalid-input");
  const [year, month, day] = match.slice(1).map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 1900 ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  )
    throw new TransferError("invalid-input");
  return value as string;
}

function normalize(input: QueenTransfer) {
  if (typeof input !== "object" || input === null)
    throw new TransferError("invalid-input");
  const transferId =
    typeof input.transferId === "string" ? input.transferId.toLowerCase() : "";
  if (!UUID.test(transferId)) throw new TransferError("invalid-input");
  if (!Number.isSafeInteger(input.seriesId) || input.seriesId < 1)
    throw new TransferError("invalid-input");
  if (typeof input.hiveId !== "string" || !input.hiveId)
    throw new TransferError("invalid-input");
  return {
    hiveId: input.hiveId,
    queenId: label(input.queenId, 100),
    mother: label(input.mother, 200),
    date: calendarDate(input.date),
    seriesId: input.seriesId,
    transferId,
  };
}

// The note text is part of the idempotency contract: change it only together
// with a migration, or retries of older transfers report a conflict.
export function transferNote(input: QueenTransfer): Note {
  const t = normalize(input);
  return {
    id: transferNoteId(t.transferId),
    hiveId: t.hiveId,
    done: `Königin ${t.queenId} eingesetzt · Mutter ${t.mother} · Serie ${t.seriesId} · Imker Zucht`,
    next: "",
    // Midday UTC keeps the chosen calendar day in every time zone from -11 to +11.
    createdAt: `${t.date}T12:00:00.000Z`,
  };
}

// Same rule as isArchived in journal-sync: the latest archive/restore wins.
// Kept local so this module has no runtime imports and runs under
// node --experimental-strip-types like the other logic tests.
export function archived(hive: Hive) {
  const changes = hive.changes ?? [];
  for (let i = changes.length - 1; i >= 0; i--) {
    const kind = changes[i].kind;
    if (kind === "archive" || kind === "restore") return kind === "archive";
  }
  return false;
}

function sameOriginal(a: Note, b: Note) {
  return (
    a.id === b.id &&
    a.hiveId === b.hiveId &&
    a.createdAt === b.createdAt &&
    a.done === b.done &&
    a.next === b.next
  );
}

// Same order as sortNotes: newest first, then by ID.
function insertionIndex(notes: readonly Note[], note: Note) {
  const time = Date.parse(note.createdAt);
  for (let i = 0; i < notes.length; i++) {
    const other = Date.parse(notes[i].createdAt);
    if (other < time || (other === time && notes[i].id > note.id)) return i;
  }
  return notes.length;
}

// Returns the journal unchanged (same object) when the transfer already
// exists, including when the user has since edited or deleted that note.
// Never touches other notes or hives; existing note objects are reused.
export function transferQueen(
  journal: StoredState,
  input: QueenTransfer,
): StoredState {
  if (!Array.isArray(journal?.hives) || !Array.isArray(journal.notes))
    throw new TransferError("invalid-input");
  const note = transferNote(input);
  const existing = journal.notes.find((n) => n.id === note.id);
  if (existing) {
    if (sameOriginal(existing, note)) return journal;
    throw new TransferError("conflict");
  }
  const hive = journal.hives.find((h) => h.id === note.hiveId);
  if (!hive) throw new TransferError("unknown-hive");
  if (archived(hive)) throw new TransferError("archived-hive");
  const notes = journal.notes.slice();
  notes.splice(insertionIndex(notes, note), 0, note);
  return { ...journal, notes };
}
