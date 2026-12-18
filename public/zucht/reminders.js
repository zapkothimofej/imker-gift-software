import { orderTasks } from "./orders.js";
import { stationTasks } from "./stations.js";
import { addDays } from "./calendar.js";
import { validate } from "./model.js";

// Deliberately keep client names, mothers, locations and observations off the lock screen.
export function reminder(data, day, lang) {
  validate(data);
  const { series, extra = {} } = data;
  const dates = series
    .filter((s) => !s.archived)
    .flatMap((s) =>
      s.dates.filter(
        (_, i) =>
          !s.done[i] &&
          i >= (s.skip || 0) &&
          !(i === 6 && extra.stations?.plans?.[s.id]),
      ),
    );
  for (const t of [
    ...orderTasks(extra),
    ...stationTasks(extra, series),
    ...(extra.tasks || []).filter(
      (t) => !t.done && series.some((s) => s.id === t.id && !s.archived),
    ),
  ])
    dates.push(t.date);
  const due = dates.filter((d) => d <= day).length;
  const tomorrow = dates.filter((d) => d === addDays(day, 1)).length;
  if (!due && !tomorrow) return null;
  return lang === "ru"
    ? {
        title: "Вывод маток",
        body: "На сегодня и ранее: " + due + " · На завтра: " + tomorrow,
      }
    : {
        title: "Imker Zucht",
        body: "Bis heute offen: " + due + " · Morgen: " + tomorrow,
      };
}
