import test from "node:test";
import assert from "node:assert/strict";
import { addDays, today, planDates } from "../public/zucht/calendar.js";

test("addDays über Monats-, Jahres- und Schaltjahrgrenzen", () => {
  assert.equal(addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addDays("2025-02-28", 1), "2025-03-01");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("addDays über Sommerzeitwechsel", () => {
  assert.equal(addDays("2026-03-28", 2), "2026-03-30");
  assert.equal(addDays("2026-10-24", 2), "2026-10-26");
});

test("planDates start", () => {
  assert.deepEqual(planDates("2026-05-01", "start"), [
    "2026-05-01",
    "2026-05-02",
    "2026-05-05",
    "2026-05-12",
    "2026-05-13",
    "2026-05-14",
    "2026-05-17",
  ]);
});

test("planDates target rechnet 16 Tage zurück, auch über Sommerzeit", () => {
  const plan = planDates("2026-04-05", "target");
  assert.equal(plan.length, 7);
  assert.equal(plan[0], "2026-03-20");
  assert.equal(plan[6], "2026-04-05");
  assert.deepEqual(planDates(plan[0], "start"), plan);
});

test("strenge Prüfung", () => {
  for (const bad of [
    "2026-02-30",
    "2026-13-01",
    "2026-5-01",
    "2026-05-01T00:00",
    " 2026-05-01",
    "",
    null,
    20260501,
  ]) {
    assert.throws(() => planDates(bad, "start"));
  }
  for (const mode of ["Start", "", undefined, "end"]) {
    assert.throws(() => planDates("2026-05-01", mode));
  }
  for (const d of [1.5, NaN, Infinity, "1"]) {
    assert.throws(() => addDays("2026-05-01", d));
  }
});

test("today liefert lokales Datum", () => {
  assert.equal(today(new Date(2026, 2, 29, 23, 59)), "2026-03-29");
  assert.match(today(), /^\d{4}-\d{2}-\d{2}$/);
});

import { revisedPlan } from "../public/zucht/calendar.js";
test("Anbrüter und weiselrichtiges Volk haben verschiedene Umhängetage", () => {
  assert.deepEqual(planDates("2027-07-02", "target", "starter").slice(0, 3), [
    "2027-06-16",
    "2027-06-17",
    "2027-06-17",
  ]);
  assert.equal(planDates("2027-07-02", "target", "colony")[2], "2027-06-20");
  assert.throws(() => planDates("2027-07-02", "target", "unknown"));
});
test("Geändertes Umlarven schützt feste Termine und bestätigte Ergebnisse", () => {
  const s = {
    fixedTarget: true,
    done: Array(7).fill(false),
    dates: planDates("2027-07-02", "target"),
  };
  const change = revisedPlan(s, "2027-06-17");
  assert.equal(change.dates[6], "2027-07-02");
  assert.equal(change.expected, "2027-07-03");
  assert.ok(change.conflict && !change.blocked);
  assert.equal(s.dates[0], "2027-06-16");
  assert.ok(revisedPlan(s, "2027-06-19").blocked);
  assert.throws(() => revisedPlan({ ...s, reviewed: true }, "2027-06-17"));
});
test("Kirchhain 865 Seiten 3–5: Umhängen unterscheidet die drei Verfahren, kein doppeltes Käfigen", () => {
  for (const [method, move] of [
    ["starter", "2027-05-17"],
    ["finisher", "2027-05-18"],
    ["colony", "2027-05-20"],
  ]) {
    const expected = [
      "2027-05-16",
      "2027-05-17",
      move,
      "2027-05-27",
      "2027-05-28",
      "2027-05-29",
      "2027-06-01",
    ];
    assert.deepEqual(planDates("2027-05-16", "start", method), expected);
    assert.deepEqual(planDates("2027-06-01", "target", method), expected);
  }
});
