import test from "node:test";
import assert from "node:assert/strict";
import {
  kinship,
  beeCSV,
  parseBee,
  validateSelection,
} from "../public/zucht/selection.js";
test("Einzelne Drohnenmutter, verschiedene Drohnen, unbekannte Eltern", () => {
  const parents = (k) =>
    ({ A: ["M", "D"], B: ["M", "D"], C: ["M", "X"] })[k] || [null, null];
  assert.equal(kinship("A", "B", parents).coefficient, 0.25);
  assert.equal(kinship("A", "C", parents).coefficient, 0.125);
  assert.equal(kinship("A", "M", parents).coefficient, 0.25);
  assert.deepEqual(kinship("D", "M", parents), { coefficient: 0, missing: 4 });
  assert.throws(() => kinship("A", "B", (k) => [k, null]));
});
test("BeeBreed-Basisdaten ohne leere Zusatzfelder", () => {
  const data = [{ code: "DE-2-34-567-2026", type: 5, basis: "", value: null }];
  const text = beeCSV(data);
  assert.equal(
    text,
    "L1A;LV1A;Z1A;NR1A;J1A;ANPAARTYP\r\nDE;2;34;567;2026;5\r\n",
  );
  assert.deepEqual(parseBee(text), data);
  assert.throws(() => parseBee(text.replace("DE;", "=1;")));
  assert.throws(() => parseBee(text.replace("2026;5", "2026;7")));
  assert.throws(() => beeCSV([...data, ...data]));
  assert.throws(() => validateSelection({ selection: { "m:A": data[0] } }, []));
});
