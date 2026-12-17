import test from "node:test";
import assert from "node:assert/strict";
import {
  archived,
  transferQueen,
  transferNote,
  transferNoteId,
  TransferError,
} from "../app/lib/zucht-transfer.ts";
import {
  changeHive,
  changeNote,
  currentNote,
  forJournalClient,
  hiveEntries,
  journal,
  mergeJournal,
  hasAdditions,
  isArchived,
  sortNotes,
  validPhotoNoteId,
} from "../app/lib/journal-sync.ts";

const TRANSFER = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const input = (extra = {}) => ({
  hiveId: "hive-2",
  queenId: "B-17",
  mother: "Volk 5 (2025)",
  date: "2027-06-14",
  seriesId: 3,
  transferId: TRANSFER,
  ...extra,
});

function state() {
  return {
    hives: [
      { id: "hive-1", name: "1" },
      { id: "hive-2", name: "2" },
      changeHive({ id: "hive-3", name: "3" }, { kind: "archive" }, "c-1"),
    ],
    notes: sortNotes([
      {
        id: "note-1",
        hiveId: "hive-2",
        done: "Durchsicht",
        next: "",
        createdAt: "2027-06-20T08:00:00.000Z",
      },
      {
        id: "note-2",
        hiveId: "hive-1",
        done: "Futter",
        next: "Mehr",
        createdAt: "2027-06-01T08:00:00.000Z",
        changes: [
          {
            id: "e-1",
            sequence: 1,
            at: "2027-06-02T08:00:00.000Z",
            kind: "edit",
            done: "Futter 2",
            next: "",
          },
        ],
      },
      {
        id: "note-1700000000000-abc123",
        hiveId: "hive-1",
        done: "Foto",
        next: "",
        photoCount: 2,
        createdAt: "2027-06-14T12:00:00.000Z",
      },
    ]),
  };
}

const reject = (fn, code) =>
  assert.throws(fn, (e) => e instanceof TransferError && e.code === code);

test("a transfer adds exactly one note in the server format", () => {
  const before = state();
  const snapshot = structuredClone(before);
  const after = transferQueen(before, input());
  assert.deepEqual(before, snapshot, "input must stay untouched");
  assert.equal(after.notes.length, before.notes.length + 1);
  assert.equal(after.hives, before.hives);
  const note = after.notes.find((n) => n.id === transferNoteId(TRANSFER));
  assert.deepEqual(note, {
    id: "zucht-" + TRANSFER,
    hiveId: "hive-2",
    done: "Königin B-17 eingesetzt · Mutter Volk 5 (2025) · Serie 3 · Imker Zucht",
    next: "",
    createdAt: "2027-06-14T12:00:00.000Z",
  });
  // Server validation keeps the note byte for byte and the order matches sortNotes.
  const validated = journal(after);
  assert.deepEqual(
    validated.notes.find((n) => n.id === note.id),
    note,
  );
  assert.deepEqual(
    after.notes.map((n) => n.id),
    sortNotes(after.notes.slice()).map((n) => n.id),
  );
  assert.equal(validPhotoNoteId(note.id), false);
  assert.deepEqual(
    hiveEntries(after.notes, "hive-2").active.map((n) => n.id),
    ["note-1", note.id],
  );
});

test("other notes keep their identity and content", () => {
  const before = state();
  const after = transferQueen(before, input());
  for (const old of before.notes)
    assert.equal(
      after.notes.find((n) => n.id === old.id),
      old,
    );
});

test("repeating the same transfer is idempotent", () => {
  const once = transferQueen(state(), input());
  assert.equal(transferQueen(once, input()), once);
  assert.equal(
    transferQueen(
      once,
      input({ transferId: TRANSFER.toUpperCase(), queenId: "  B-17 " }),
    ),
    once,
  );
  // The user may edit or delete the note afterwards; a retry never revives or overwrites it.
  const id = transferNoteId(TRANSFER);
  const edited = {
    ...once,
    notes: once.notes.map((n) =>
      n.id === id
        ? changeNote(
            changeNote(
              n,
              { kind: "edit", done: "Eigene Worte", next: "" },
              "e-9",
            ),
            { kind: "delete" },
            "d-9",
          )
        : n,
    ),
  };
  assert.equal(transferQueen(edited, input()), edited);
  // Also after the colony was archived later.
  const archived = {
    ...once,
    hives: once.hives.map((h) =>
      h.id === "hive-2" ? changeHive(h, { kind: "archive" }, "a-9") : h,
    ),
  };
  assert.equal(transferQueen(archived, input()), archived);
});

test("a reused transfer ID with different data is a conflict", () => {
  const once = transferQueen(state(), input());
  reject(() => transferQueen(once, input({ hiveId: "hive-1" })), "conflict");
  reject(() => transferQueen(once, input({ date: "2027-06-15" })), "conflict");
  reject(() => transferQueen(once, input({ queenId: "B-18" })), "conflict");
});

test("archived and unknown colonies are rejected", () => {
  reject(
    () => transferQueen(state(), input({ hiveId: "hive-3" })),
    "archived-hive",
  );
  reject(
    () => transferQueen(state(), input({ hiveId: "hive-9" })),
    "unknown-hive",
  );
  const restored = state();
  restored.hives[2] = changeHive(restored.hives[2], { kind: "restore" }, "c-2");
  assert.equal(
    transferQueen(restored, input({ hiveId: "hive-3" })).notes.length,
    4,
  );
});

test("the archive rule matches journal-sync", () => {
  let hive = { id: "h", name: "h" };
  const steps = [];
  for (const kind of [
    "rename",
    "archive",
    "move",
    "restore",
    "archive",
    "rename",
  ]) {
    const action =
      kind === "rename"
        ? { kind, name: "x" }
        : kind === "move"
          ? { kind, site: null }
          : { kind };
    hive = changeHive(hive, action, "c-" + steps.length);
    steps.push(hive);
  }
  for (const h of [{ id: "h", name: "h" }, ...steps])
    assert.equal(archived(h), isArchived(h));
});

test("invalid input is rejected", () => {
  for (const bad of [
    { transferId: "not-a-uuid" },
    { transferId: "" },
    { transferId: undefined },
    { date: "2027-02-30" },
    { date: "2027-6-14" },
    { date: "2027-06-14T10:00:00Z" },
    { date: "14.06.2027" },
    { seriesId: 0 },
    { seriesId: 1.5 },
    { seriesId: "3" },
    { queenId: "  " },
    { queenId: "a\nb" },
    { queenId: "x".repeat(101) },
    { mother: "" },
    { mother: "a\0b" },
    { mother: 5 },
    { hiveId: "" },
  ])
    reject(() => transferQueen(state(), input(bad)), "invalid-input");
  reject(() => transferQueen(null, input()), "invalid-input");
  reject(() => transferQueen({ hives: [] }, input()), "invalid-input");
  assert.equal(
    transferNote(input({ date: "2028-02-29" })).createdAt,
    "2028-02-29T12:00:00.000Z",
  );
});

test("the transfer syncs like any note between devices and older clients", () => {
  const base = state();
  const phone = transferQueen(base, input());
  const laptop = transferQueen(base, input());
  const merged = mergeJournal(phone, laptop);
  assert.equal(
    merged.notes.filter((n) => n.id === transferNoteId(TRANSFER)).length,
    1,
  );
  assert.equal(hasAdditions(mergeJournal(merged, phone), merged), false);
  assert.equal(hasAdditions(mergeJournal(base, phone), journal(base)), true);
  // A second, distinct transfer on another device merges without conflict.
  const other = transferQueen(
    base,
    input({
      transferId: "0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d",
      queenId: "B-20",
    }),
  );
  assert.equal(mergeJournal(phone, other).notes.length, base.notes.length + 2);
  // Older clients without site support see the same note.
  const old = forJournalClient({ revision: 2, journal: merged }, false);
  assert.ok(old.journal.notes.some((n) => n.id === transferNoteId(TRANSFER)));
  assert.equal(
    currentNote(merged.notes.find((n) => n.id === transferNoteId(TRANSFER)))
      .next,
    "",
  );
});
