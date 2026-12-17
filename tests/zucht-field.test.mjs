import test from "node:test";
import assert from "node:assert/strict";
import { batch, active, outcomes, rates, esc } from "../public/zucht/field.js";
import { planDates } from "../public/zucht/calendar.js";
import { validate } from "../public/zucht/model.js";
const start = "2027-06-16";
const s = {
  id: 1,
  m: "M12",
  start,
  n: 30,
  accepted: 18,
  rejected: 4,
  count: 3,
  damaged: 2,
  failed: 1,
  dates: planDates(start, "start"),
  done: [true, false, true, true, false, false, false],
};
const fixture = () => ({
  extra: { groups: {}, status: {} },
  series: [s],
  boxes: [{ id: 1, num: 1 }, null],
  laying: [],
});
test("Teilkontrolle unterscheidet offene von beschädigten und abgelehnten Zellen", () => {
  assert.deepEqual(outcomes(s), { pending: 8, open: 12, checked: 22 });
  assert.deepEqual(rates([s]), [
    [0, 0],
    [0, 0],
  ]);
  assert.deepEqual(rates([{ ...s, done: Array(7).fill(true) }]), [
    [18, 22],
    [3, 4],
  ]);
});
test("Gruppen lassen sich trennen und zusammenführen, eine Reservierung blockiert die ganze Änderung", () => {
  const state = fixture();
  batch(state, s, [1, 2], "", "A", () => false);
  assert.throws(() =>
    batch(state, s, [1, 2], "sold", "B", (key) => key === "1-2"),
  );
  assert.equal(state.extra.groups["1-1"], "A");
  assert.ok(state.boxes[0]);
  batch(state, s, [1], "lost", null, () => false);
  assert.equal(state.boxes[0], null);
  assert.equal(active(state.extra, "1-1"), false);
  batch(state, s, [1, 2], "", "", () => false);
  assert.deepEqual(state.extra.groups, {});
  validate(JSON.parse(JSON.stringify(state)));
});
test("Ungültige Zählungen und verwaiste oder widersprüchliche Zuordnungen scheitern vor Import", () => {
  for (const patch of [
    { rejected: 13 },
    { failed: 16 },
    { damaged: -1 },
    { skip: 8 },
  ])
    assert.throws(() =>
      validate({ ...fixture(), series: [{ ...s, ...patch }] }),
    );
  const data = fixture();
  data.extra.status["1-1"] = "sold";
  assert.throws(() => validate(data));
  assert.throws(() => validate({ ...fixture(), extra: { events: "invalid" } }));
  assert.equal(esc('<img onerror="x">'), "&lt;img onerror=&quot;x&quot;&gt;");
});
import { countProposal } from "../public/zucht/field.js";
test("Diktat liefert nur eindeutige Vorschläge passend zur aktuellen Kontrolle", () => {
  assert.deepEqual(
    countProposal("18 angenommen, 4 abgelehnt, 2 beschädigt.", true),
    { yes: 18, no: 4, damaged: 2 },
  );
  assert.deepEqual(countProposal("4 geschlüpft, 1 ausgefallen", false), {
    yes: 4,
    no: 1,
  });
  assert.deepEqual(countProposal("3 geschlüpft oder 4 geschlüpft", false), {});
  assert.deepEqual(countProposal("4 nicht geschlüpft", false), {});
  assert.deepEqual(countProposal("6 angenommen", false), {});
});
