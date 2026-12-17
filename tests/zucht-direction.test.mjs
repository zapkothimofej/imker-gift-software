import assert from "node:assert/strict";
import test from "node:test";
import { direction } from "../app/lib/zucht-direction.ts";

const queen = { id: "k1", line: "Buckfast", marks: ["blau", 2026], meta: { mated: true, year: 2026 } };
const reordered = { meta: { year: 2026, mated: true }, marks: ["blau", 2026], line: "Buckfast", id: "k1" };

test("equal data is same regardless of key order", () => {
  assert.equal(direction(queen, reordered, null), "same");
  assert.equal(direction(queen, reordered, { id: "k1" }), "same");
  assert.equal(direction(null, null, null), "same");
  assert.equal(direction(null, null, queen), "same");
});

test("array order matters", () => {
  const swapped = { ...queen, marks: [2026, "blau"] };
  assert.equal(direction(queen, swapped, null), "conflict");
  assert.equal(direction(swapped, queen, queen), "upload");
});

test("without base, data flows toward the empty side", () => {
  assert.equal(direction(queen, null, null), "upload");
  assert.equal(direction(null, queen, null), "download");
});

test("without base, two differing records conflict", () => {
  assert.equal(direction(queen, { ...queen, line: "Carnica" }, null), "conflict");
});

test("with base, a missing side is a conflict, not a silent deletion", () => {
  assert.equal(direction(queen, null, queen), "conflict");
  assert.equal(direction(null, queen, queen), "conflict");
  assert.equal(direction({ ...queen, line: "Carnica" }, null, queen), "conflict");
});

test("with base, a one-sided change picks its direction", () => {
  const changed = { ...queen, meta: { mated: false, year: 2026 } };
  assert.equal(direction(changed, queen, reordered), "upload");
  assert.equal(direction(reordered, changed, queen), "download");
});

test("with base, changes on both sides conflict", () => {
  assert.equal(direction({ ...queen, line: "Carnica" }, { ...queen, line: "Ligustica" }, queen), "conflict");
});

test("missing and undefined keys differ from present ones", () => {
  assert.equal(direction({ id: "k1" }, { id: "k1", note: undefined }, null), "conflict");
  assert.equal(direction({ a: [] }, { a: {} }, null), "conflict");
});
