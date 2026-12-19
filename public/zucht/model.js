import { validateRecords } from "./records.js";
import { validateBusiness } from "./business.js";
import { validateSelection } from "./selection.js";
import { validateLinks } from "./replan.js";
import { validateSeason } from "./season.js";
import { ru } from "./language.js";
import { validateField } from "./field.js";
import { validateStations } from "./stations.js";
import { validateOrders } from "./orders.js";
import { validatePedigree } from "./pedigree.js";
import { planQuantity } from "./quantity.js";
import { addDays } from "./calendar.js";

export const motherPattern = /^[\p{L}\p{N}._/-]{1,24}$/u;
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
function check(value) {
  if (!value)
    throw new Error(
      ru ? "Некорректные племенные данные" : "Ungültige Zuchtdaten",
    );
}
export function validate({ series, boxes, laying, extra = {} }) {
  check(Array.isArray(series) && Array.isArray(boxes) && Array.isArray(laying));
  const ids = new Set(),
    queens = new Set(),
    occupied = new Set();
  for (const s of series) {
    check([undefined, "colony", "starter", "finisher"].includes(s.method));
    if (s.delivery !== undefined) check(addDays(s.delivery, 0) === s.delivery);
    for (const k of ["archived", "reviewed", "checked", "manual"])
      check(s[k] === undefined || typeof s[k] === "boolean");
    if (s.amount) {
      check(Object.values(s.amount).every(Number.isSafeInteger));
      planQuantity({ ...s.amount, freeBoxes: 0 });
    }
    if (s.uid !== undefined)
      check(typeof s.uid === "string" && /^[a-z0-9-]{1,60}$/i.test(s.uid));
    if (s.fixedTarget !== undefined) check(typeof s.fixedTarget === "boolean");
    check(integer(s.id, 1) && !ids.has(s.id));
    ids.add(s.id);
    check(typeof s.m === "string" && motherPattern.test(s.m));
    check(
      integer(s.n, 1, 99) &&
        integer(s.accepted, 0, s.n) &&
        integer(s.count, 0, s.accepted),
    );
    check(
      Array.isArray(s.dates) && s.dates.length === 7 && s.start === s.dates[0],
    );
    s.dates.forEach((d, i) =>
      check(
        addDays(d, 0) === d &&
          (!i ||
            s.dates[i - 1] < d ||
            (i === 2 && s.method === "starter" && s.dates[1] === d) ||
            (i === 5 &&
              s.checked &&
              s.dates[4] === d &&
              s.hatchedOn?.some((x) => x && x < d))),
      ),
    );
    check(
      Array.isArray(s.done) &&
        s.done.length === 7 &&
        s.done.every((v) => typeof v === "boolean"),
    );
    for (let i = 1; i <= s.count; i++) queens.add(s.id + "-" + i);
  }
  for (const q of boxes) {
    if (q === null) continue;
    check(integer(q.id, 1) && integer(q.num, 1));
    const key = q.id + "-" + q.num;
    check(queens.has(key) && !occupied.has(key));
    occupied.add(key);
  }
  validateRecords(extra, series, boxes);
  validateLinks(series);
  validateSeason(extra, series, boxes);
  validateField(extra, series, boxes, queens);
  validateStations(extra, series, boxes);
  validateOrders(extra, series);
  validatePedigree(extra, series);
  validateSelection(extra, series);
  validateBusiness(extra, series, boxes);
  check(laying.every((key) => queens.has(key)));
}

// Die erste Version exportierte den Bestand direkt, ohne Zeitstempel.
export function readBackup(text) {
  const raw = JSON.parse(text);
  if (raw.format === undefined) {
    validate(raw);
    return { data: raw, savedAt: null };
  }
  check(
    raw.format === "imker-zucht/1" &&
      typeof raw.savedAt === "string" &&
      Number.isFinite(Date.parse(raw.savedAt)),
  );
  validate(raw.data);
  return { data: raw.data, savedAt: raw.savedAt };
}
