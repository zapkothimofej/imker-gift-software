import { test } from "node:test";
import assert from "node:assert/strict";
import { planQuantity } from "../public/zucht/quantity.js";

const base = {
  goal: 20,
  acceptance: 75,
  hatch: 90,
  laying: 80,
  reserve: 0,
  freeBoxes: 18,
};

test("Beispiel 20/75/90/80/0/18", () => {
  assert.deepEqual(planQuantity(base), {
    eggs: 20,
    boxes: 25,
    cells: 28,
    grafts: 38,
    missingBoxes: 7,
  });
});

test("Reserve erhöht Eilage, genug Kästchen -> 0 fehlend", () => {
  assert.deepEqual(planQuantity({ ...base, reserve: 4, freeBoxes: 100 }), {
    eggs: 24,
    boxes: 30,
    cells: 34,
    grafts: 46,
    missingBoxes: 0,
  });
});

test("100 % überall: keine Aufschläge", () => {
  assert.deepEqual(
    planQuantity({
      goal: 7,
      acceptance: 100,
      hatch: 100,
      laying: 100,
      reserve: 0,
      freeBoxes: 7,
    }),
    { eggs: 7, boxes: 7, cells: 7, grafts: 7, missingBoxes: 0 },
  );
});

test("Grenzwerte: exakte Teilung rundet nicht auf", () => {
  assert.equal(planQuantity({ ...base, goal: 3, laying: 30 }).boxes, 10);
  assert.equal(
    planQuantity({
      ...base,
      goal: 999,
      reserve: 999,
      acceptance: 1,
      hatch: 1,
      laying: 1,
    }).grafts,
    1998000000,
  );
});

test("ungültige Eingaben werfen RangeError", () => {
  for (const bad of [
    { goal: 0 },
    { goal: 1000 },
    { goal: 1.5 },
    { acceptance: 0 },
    { hatch: 101 },
    { laying: "80" },
    { reserve: -1 },
    { reserve: 1000 },
    { freeBoxes: -1 },
    { freeBoxes: undefined },
  ]) {
    assert.throws(() => planQuantity({ ...base, ...bad }), RangeError);
  }
});
