import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCalendar } from "../public/zucht/ics.js";

const now = new Date("2026-05-01T08:09:10Z");
const unfold = (s) => s.replace(/\r\n /g, "");
const one = (ev) =>
  unfold(buildCalendar([{ uid: "u1", title: "T", ...ev }], now));

test("structure, CRLF, all-day dates and stable uid", () => {
  const ics = buildCalendar(
    [{ uid: "zucht-1@imker", title: "Larven umlarven", date: "2026-12-31" }],
    now,
  );
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics));
  assert.match(ics, /\r\nUID:zucht-1@imker\r\n/);
  assert.match(ics, /\r\nDTSTAMP:20260501T080910Z\r\n/);
  assert.match(ics, /\r\nDTSTART;VALUE=DATE:20261231\r\n/);
  assert.match(ics, /\r\nDTEND;VALUE=DATE:20270101\r\n/);
  assert.equal(ics.match(/BEGIN:VALARM/g).length, 1);
});

test("alarm at 18:00 Berlin the day before, winter and summer", () => {
  assert.match(
    one({ date: "2026-01-15" }),
    /TRIGGER;VALUE=DATE-TIME:20260114T170000Z/,
  );
  assert.match(
    one({ date: "2026-07-01" }),
    /TRIGGER;VALUE=DATE-TIME:20260630T160000Z/,
  );
  // 2026 DST: 29 March to 25 October
  assert.match(
    one({ date: "2026-03-29" }),
    /TRIGGER;VALUE=DATE-TIME:20260328T170000Z/,
  );
  assert.match(
    one({ date: "2026-03-30" }),
    /TRIGGER;VALUE=DATE-TIME:20260329T160000Z/,
  );
  assert.match(
    one({ date: "2026-10-25" }),
    /TRIGGER;VALUE=DATE-TIME:20261024T160000Z/,
  );
  assert.match(
    one({ date: "2026-10-26" }),
    /TRIGGER;VALUE=DATE-TIME:20261025T170000Z/,
  );
  assert.match(
    one({ date: "2026-03-01" }),
    /DTSTART;VALUE=DATE:20260301\r\nDTEND;VALUE=DATE:20260302[\s\S]*20260228T170000Z/,
  );
});

test("escaping", () => {
  const ics = one({
    title: "Kö; a,b\\c",
    description: "Zeile1\nZeile2",
    date: "2026-06-01",
  });
  assert.match(ics, /SUMMARY:Kö\\; a\\,b\\\\c\r\n/);
  assert.match(ics, /DESCRIPTION:Zeile1\\nZeile2\r\n/);
});

test("folding at 75 octets without splitting UTF-8", () => {
  const title = "Königinnenzucht äöü ".repeat(10) + "🐝".repeat(20);
  const ics = buildCalendar([{ uid: "u", title, date: "2026-06-01" }], now);
  for (const line of ics.split("\r\n")) {
    assert.ok(Buffer.byteLength(line) <= 75, line);
    assert.ok(!line.includes("\uFFFD"));
  }
  assert.ok(unfold(ics).includes(`SUMMARY:${title}\r\n`));
});

test("invalid dates rejected", () => {
  assert.throws(() =>
    buildCalendar([{ uid: "u", title: "x", date: "2026-02-30" }]),
  );
  assert.throws(() =>
    buildCalendar([{ uid: "u", title: "x", date: "1.2.2026" }]),
  );
});
