import { ru } from "./language.js";
import { addDays } from "./calendar.js";
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const statusNames = {
  watch: ru ? "Под наблюдением" : "In Beobachtung",
  hive: ru ? "Подсажена" : "Eingesetzt",
  sold: ru ? "Передана" : "Abgegeben",
  lost: ru ? "Потеряна" : "Verloren",
  missing: ru ? "Нет ответа" : "Keine Rückmeldung",
  waiting: ru ? "Яйцекладки пока нет" : "Noch ohne Eilage",
};
export const active = (extra, key) =>
  !["lost", "sold", "hive"].includes(extra.status[key]);
export const keyFor = (s, n) => s.id + "-" + n;
export const queenName = (s, n) =>
  "K" + String(s.id).padStart(2, "0") + "–" + String(n).padStart(2, "0");
export function validateField(extra, series, boxes, queens) {
  const check = (v) => {
    if (!v)
      throw Error(
        ru ? "Некорректные данные пасеки" : "Ungültige Betriebsdaten",
      );
  };
  const text = (t) => typeof t === "string" && t.length <= 3000;
  const date = (d) => addDays(d, 0) === d;
  check(extra && typeof extra === "object" && !Array.isArray(extra));
  for (const k of ["status", "equipment", "groups", "transfers"])
    check(
      extra[k] === undefined ||
        (extra[k] && typeof extra[k] === "object" && !Array.isArray(extra[k])),
    );
  for (const k of ["tasks", "events"])
    check(extra[k] === undefined || Array.isArray(extra[k]));
  for (const [key, value] of Object.entries(extra.status ?? {}))
    check(queens.has(key) && Object.hasOwn(statusNames, value));
  for (const box of boxes)
    if (box)
      check(
        !["lost", "sold", "hive"].includes(
          extra.status?.[box.id + "-" + box.num],
        ),
      );
  for (const [key, value] of Object.entries(extra.groups ?? {}))
    check(queens.has(key) && text(value));
  for (const [i, b] of Object.entries(extra.equipment ?? {}))
    check(
      Number.isInteger(+i) &&
        +i >= 0 &&
        +i < boxes.length &&
        text(b.type) &&
        text(b.site) &&
        text(b.code) &&
        (!b.release || date(b.release)),
    );
  for (const e of extra.events ?? [])
    check(
      (e.photo === undefined ||
        (typeof e.photo === "string" &&
          e.photo.length <= 1000000 &&
          /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(e.photo))) &&
        text(e.at) &&
        text(e.text) &&
        (!e.id || series.some((s) => s.id === e.id)),
    );
  for (const t of extra.tasks ?? [])
    check(
      date(t.date) &&
        text(t.title) &&
        typeof t.done === "boolean" &&
        series.some((s) => s.id === t.id),
    );
  for (const s of series) {
    for (const name of ["label", "nurse", "bar", "age", "note"])
      check(s[name] === undefined || text(s[name]));
    for (const name of ["rejected", "damaged", "failed"])
      check(
        s[name] === undefined || (Number.isInteger(s[name]) && s[name] >= 0),
      );
    check(
      s.accepted + (s.rejected ?? 0) <= s.n &&
        s.count + (s.damaged ?? 0) + (s.failed ?? 0) <= s.accepted,
    );
    if (s.hatchedOn !== undefined)
      check(
        Array.isArray(s.hatchedOn) &&
          s.hatchedOn.length === s.count &&
          s.hatchedOn.every((d) => d === null || date(d)),
      );
    if (s.skip !== undefined)
      check(Number.isInteger(s.skip) && s.skip >= 0 && s.skip < 7);
  }
}
export function batch(ctx, s, nums, status, group, blocked) {
  if (
    !nums.length ||
    nums.some((n) => !Number.isInteger(n) || n < 1 || n > s.count)
  )
    throw Error(
      ru
        ? "Выберите существующих дочерних маток."
        : "Bitte gültige Töchter wählen.",
    );
  if (status && !Object.hasOwn(statusNames, status))
    throw Error(ru ? "Неизвестный статус" : "Unbekannter Verbleib");
  const keys = nums.map((n) => keyFor(s, n));
  if (status && keys.some((k) => blocked(k)))
    throw Error(
      ru
        ? "Сначала проверьте бронирование или передачу в заказе."
        : "Reservierung oder Abgabe zuerst im Auftrag klären.",
    );
  for (const k of keys) {
    if (group !== null) {
      if (group) ctx.extra.groups[k] = group;
      else delete ctx.extra.groups[k];
    }
    if (status) {
      ctx.extra.status[k] = status;
      if (!active(ctx.extra, k)) {
        const i = ctx.boxes.findIndex((b) => b && b.id + "-" + b.num === k);
        if (i >= 0) ctx.boxes[i] = null;
      }
    }
  }
}
export function rates(rows) {
  const pair = (done, good, total) =>
    rows
      .filter((s) => s.done[done])
      .reduce((r, s) => [r[0] + good(s), r[1] + total(s)], [0, 0]);
  return [
    pair(
      1,
      (s) => s.accepted,
      (s) => s.accepted + (s.rejected || 0),
    ),
    pair(
      4,
      (s) => s.count,
      (s) => s.count + (s.failed || 0),
    ),
  ];
}
export function outcomes(s) {
  const pending = s.n - s.accepted - (s.rejected || 0);
  const open = s.accepted - (s.damaged || 0) - s.count - (s.failed || 0);
  return { pending, open, checked: s.n - pending };
}

// Only propose a count for a unique explicit number. Never infer a negative
// result from an unmentioned quantity, an ambiguous phrase or a negation.
export function countProposal(text, acceptance) {
  const source = text.toLocaleLowerCase("de-DE");
  if (/(?:^|\s)(?:не|нет|около|примерно|или|почти|до)(?=\s|$)/u.test(source))
    return {};
  if (
    /\b(nicht|kein\w*|ungefähr|etwa|vielleicht|circa|knapp|fast|oder|bis)\b/u.test(
      source,
    )
  )
    return {};
  const labels = /[а-яё]/u.test(source)
    ? acceptance
      ? { yes: "принято", no: "отклонено", damaged: "повреждено" }
      : {
          yes: "вышло",
          no: "(?:погибла|погибло|погибли)",
          damaged: "повреждено",
        }
    : acceptance
      ? { yes: "angenommen", no: "abgelehnt", damaged: "beschädigt" }
      : { yes: "geschlüpft", no: "ausgefallen", damaged: "beschädigt" };
  const result = {};
  for (const [key, label] of Object.entries(labels)) {
    const matches = [
      ...source.matchAll(
        new RegExp(
          "(?:^|[\\s,;])(\\d{1,2})\\s+(?:zellen\\s+)?" +
            label +
            "(?=$|[\\s,;.!])",
          "gu",
        ),
      ),
    ];
    if (matches.length === 1) result[key] = Number(matches[0][1]);
  }
  return result;
}
