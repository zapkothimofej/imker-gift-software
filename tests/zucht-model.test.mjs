import { test } from "node:test";
import assert from "node:assert/strict";
import { planDates } from "../public/zucht/calendar.js";
import { validate } from "../public/zucht/model.js";
import { loadState, saveState } from "../public/zucht/storage.js";
const start = "2027-06-16";
const data = {
  series: [
    {
      id: 1,
      m: "M12",
      start,
      dates: planDates(start, "start"),
      n: 24,
      accepted: 8,
      count: 2,
      done: [true, true, true, true, false, false, false],
    },
  ],
  boxes: [null, { id: 1, num: 2 }],
  laying: ["1-2"],
};
test("Teilkontrolle, Kästchen und Eilage bleiben bei JSON-Rundreise verbunden", () => {
  validate(JSON.parse(JSON.stringify(data)));
});
test("Ungültige Sicherung ersetzt keinen Bestand", () => {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
  saveState(data, 0);
  for (const change of [
    (d) => d.boxes.push({ id: 1, num: 2 }),
    (d) => (d.series[0].count = 1),
    (d) => (d.series[0].accepted = 25),
    (d) => d.series.push(d.series[0]),
    (d) => (d.series[0].m = "<b>falsch</b>"),
    (d) => (d.series[0].dates[3] = "2027-02-31"),
    (d) => d.laying.push("2-1"),
  ]) {
    const bad = structuredClone(data);
    change(bad);
    assert.throws(() => {
      validate(bad);
      saveState(bad, 1);
    });
    assert.deepEqual(loadState(), { revision: 1, data });
  }
  delete globalThis.localStorage;
});
import { readBackup } from "../public/zucht/model.js";
test("Alte und neue Sicherungen werden vor der Vorschau geprüft", () => {
  const backup = {
    format: "imker-zucht/1",
    savedAt: "2026-12-17T22:00:00Z",
    data,
  };
  assert.deepEqual(readBackup(JSON.stringify(backup)), {
    data,
    savedAt: backup.savedAt,
  });
  assert.deepEqual(readBackup(JSON.stringify(data)), { data, savedAt: null });
  assert.throws(() =>
    readBackup(JSON.stringify({ ...backup, format: "imker-zucht/99" })),
  );
  assert.throws(() => readBackup(JSON.stringify({ ...backup, data: {} })));
});
test("Import der Anbrüterserie mit zwei Aufgaben am selben Tag und Mengenplan", () => {
  const copy = structuredClone(data);
  const s = copy.series[0];
  s.method = "starter";
  s.dates = planDates(start, "start", "starter");
  s.amount = { goal: 20, acceptance: 75, hatch: 90, laying: 80, reserve: 0 };
  validate(copy);
  s.amount.acceptance = 0;
  assert.throws(() => validate(copy));
});
