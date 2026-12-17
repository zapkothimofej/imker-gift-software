// RFC 5545 calendar export: all-day events with a reminder the evening before
// (18:00 Europe/Berlin, written as absolute UTC). No dependencies.

const enc = new TextEncoder();
const pad = (n, w = 2) => String(n).padStart(w, "0");

function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) {
    throw new Error(`Invalid date: ${s}`);
  }
  return d;
}

const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const ymd = (d) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const stamp = (d) =>
  `${ymd(d)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

// Last Sunday of a month (UTC midnight).
function lastSunday(year, month) {
  const d = new Date(Date.UTC(year, month + 1, 0));
  return addDays(d, -d.getUTCDay());
}

// 18:00 Berlin local time on day d, as a UTC Date. EU summer time runs from the
// last Sunday of March to the last Sunday of October (switch at 01:00 UTC, so at
// 18:00 local the March Sunday is already summer and the October Sunday winter).
function berlinSixPm(d) {
  const y = d.getUTCFullYear();
  const summer = d >= lastSunday(y, 2) && d < lastSunday(y, 9);
  return new Date(d.getTime() + (summer ? 16 : 17) * 3600000);
}

const escapeText = (s) =>
  String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");

// Fold to at most 75 octets per line without splitting UTF-8 sequences.
function fold(line) {
  const out = [];
  let cur = "";
  let len = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (len + n > 75) {
      out.push(cur);
      cur = " ";
      len = 1;
    }
    cur += ch;
    len += n;
  }
  out.push(cur);
  return out.join("\r\n");
}

export function buildCalendar(events, now = new Date()) {
  const dtstamp = stamp(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Imker//Zucht//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  for (const ev of events ?? []) {
    if (!ev?.uid) throw new Error("Event uid required");
    const day = parseDate(ev.date);
    const title = escapeText(ev.title);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeText(ev.uid)}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${ymd(day)}`,
      `DTEND;VALUE=DATE:${ymd(addDays(day, 1))}`,
      `SUMMARY:${title}`,
    );
    if (ev.description) lines.push(`DESCRIPTION:${escapeText(ev.description)}`);
    lines.push(
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${title}`,
      `TRIGGER;VALUE=DATE-TIME:${stamp(berlinSixPm(addDays(day, -1)))}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
