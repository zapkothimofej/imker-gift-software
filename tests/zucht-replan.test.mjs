import test from "node:test";
import assert from "node:assert/strict";
import {
  shiftOpen,
  totalLoss,
  relatedSeries,
  validateLinks,
} from "../public/zucht/replan.js";
import { planDates } from "../public/zucht/calendar.js";
import { originOf } from "../public/zucht/pedigree.js";
const s = {
  id: 1,
  m: "L",
  n: 20,
  accepted: 18,
  rejected: 2,
  count: 1,
  checked: true,
  hatchedOn: ["2026-06-12"],
  start: "2026-06-01",
  dates: planDates("2026-06-01", "start"),
  done: [true, true, true, true, true, false, false],
};
test("früher Schlupf, bestätigte Schritte und feste Anlieferung bleiben stehen", () => {
  const next = shiftOpen({ ...s, fixedTarget: true }, 4, "2026-06-12");
  assert.deepEqual(next.slice(0, 5), s.dates.slice(0, 5));
  assert.equal(next[5], "2026-06-13");
  assert.equal(next[6], s.dates[6]);
  assert.throws(() => shiftOpen(s, 4, "2026-06-20", true));
  assert.throws(() => shiftOpen(s, 4, "2026-02-29"));
});
test("unbekannt ist kein Ausfall", () => {
  const empty = { ...s, count: 0, accepted: 0, reviewed: true };
  assert.equal(totalLoss(empty), false);
  assert.equal(totalLoss({ ...empty, rejected: 20 }), true);
  assert.equal(totalLoss({ ...s, count: 0, checked: true, failed: 18 }), true);
});
test("Linien behalten die ursprüngliche Tochter und verbieten ungültige Zuordnungen", () => {
  const child = { ...s, id: 2, m: "K01-01", source: "1-1", groupId: 1 };
  validateLinks([s, child]);
  assert.equal(originOf(null, [s, child], "2-1").mother.key, "1-1");
  assert.deepEqual(relatedSeries(s, [s, child]), [child]);
  for (const source of ["1-2", "2-1", "1-0", "m:foo"])
    assert.throws(() => validateLinks([s, { ...child, source }]));
});
