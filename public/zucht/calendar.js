import { ru } from "./language.js";
// Zuchtkalender: reine Datumslogik, ohne Abhängigkeiten.
// Rechnet nur in UTC, damit die Sommerzeit keinen Tag verschiebt.
const DAY_MS = 86400000;
export const OFFSETS = Object.freeze([0, 1, 4, 11, 12, 13, 16]);
const TARGET_OFFSET = 16;

function parseIso(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new TypeError(
      `${ru ? "Неверная дата: " : "Ungültiges Datum: "}${iso}`,
    );
  }
  const [y, m, d] = iso.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const dt = new Date(ms);
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new RangeError(
      `${ru ? "Неверная дата: " : "Ungültiges Datum: "}${iso}`,
    );
  }
  return ms;
}

const pad = (n, w = 2) => String(n).padStart(w, "0");
const fmtUtc = (dt) =>
  `${pad(dt.getUTCFullYear(), 4)}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;

export function addDays(iso, days) {
  if (!Number.isSafeInteger(days))
    throw new TypeError(
      `${ru ? "Неверное количество дней: " : "Ungültige Tageszahl: "}${days}`,
    );
  const dt = new Date(parseIso(iso) + days * DAY_MS);
  if (Number.isNaN(dt.getTime()))
    throw new RangeError(
      ru ? "Дата вне диапазона" : "Datum außerhalb des Bereichs",
    );
  return fmtUtc(dt);
}

export function today(now = new Date()) {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function planDates(iso, mode, method = "colony") {
  if (mode !== "start" && mode !== "target")
    throw new TypeError(
      `${ru ? "Неверный режим: " : "Ungültiger Modus: "}${mode}`,
    );
  const start =
    mode === "start" ? addDays(iso, 0) : addDays(iso, -TARGET_OFFSET);
  if (!["colony", "starter", "finisher"].includes(method))
    throw new TypeError(ru ? "Неизвестный метод" : "Unbekanntes Verfahren");
  // Kirchhain 865, S. 3–5. Die Annahmekontrolle ist ein zusätzlicher Termin.
  return OFFSETS.map((o, i) =>
    addDays(
      start,
      i === 2 ? { starter: 1, finisher: 2, colony: 4 }[method] : o,
    ),
  );
}

// Nur vor dem ersten Folgeergebnis zulassen. Einen gebuchten Termin nie still verschieben.
export function revisedPlan(s, start) {
  if (
    s.archived ||
    s.done.slice(1).some(Boolean) ||
    s.reviewed ||
    s.checked ||
    s.accepted ||
    s.count
  )
    throw new Error(
      ru ? "Уже есть результаты следующих этапов" : "Folgeergebnisse vorhanden",
    );
  const dates = planDates(start, "start", s.method);
  const expected = dates[6];
  if (s.fixedTarget) dates[6] = s.dates[6];
  return {
    dates,
    expected,
    conflict: dates[6] !== expected,
    blocked: dates[6] <= dates[5],
  };
}
