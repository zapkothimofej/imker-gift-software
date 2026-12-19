import { addDays } from "./calendar.js";
import { outcomes } from "./field.js";

// Keep recorded events and external appointments fixed. Never infer an observation from a date.
export function shiftOpen(s, index, day, station = false) {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index > 6 ||
    s.archived ||
    index < (s.skip || 0)
  )
    throw Error("stage");
  const delta =
    (Date.parse(addDays(day, 0)) - Date.parse(s.dates[index])) / 86400000;
  const dates = s.dates.map((date, i) => {
    if (i < index || s.done[i] || (i === 6 && (station || s.fixedTarget)))
      return date;
    return addDays(date, delta);
  });
  if (
    dates.some(
      (date, i) =>
        i &&
        (date < dates[i - 1] ||
          (date === dates[i - 1] &&
            !(i === 2 && s.method === "starter") &&
            !(
              i === 5 &&
              s.checked &&
              s.hatchedOn?.some((d) => d && d < date)
            ))),
    )
  )
    throw Error("collision");
  return dates;
}
export function totalLoss(s) {
  const { pending, open } = outcomes(s);
  return !!(
    !s.count &&
    ((s.done[1] &&
      s.reviewed &&
      pending === 0 &&
      s.accepted === (s.damaged || 0)) ||
      (s.done[4] && s.checked && open === 0 && pending === 0))
  );
}
export function relatedSeries(s, series) {
  return series.filter(
    (x) => x.id !== s.id && (x.groupId || x.id) === (s.groupId || s.id),
  );
}
export function validateLinks(series) {
  const keys = new Map(series.map((s) => [s.id, s]));
  for (const s of series) {
    if (s.source !== undefined) {
      const match =
        typeof s.source === "string" &&
        /^([1-9]\d*)-([1-9]\d*)$/.exec(s.source);
      const previous = match && keys.get(+match[1]);
      if (
        !previous ||
        +match[2] > previous.count ||
        previous.id >= s.id ||
        previous.start > s.start
      )
        throw Error("Herkunft");
    }
    for (const field of ["groupId", "replaces"])
      if (s[field] !== undefined && (!keys.has(s[field]) || s[field] >= s.id))
        throw Error("Serie");
    if (s.loss !== undefined && typeof s.loss !== "boolean")
      throw Error("Status");
  }
}
