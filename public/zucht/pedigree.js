import { ru } from "./language.js";
// Zucht: Stammdaten, Abstammung, Anpaarung und Leistungsprüfung einzelner Königinnen.
// Browser-ES-Modul ohne Abhängigkeiten. Daten liegen unter ctx.extra.pedigree:
// { v: 1, queens: { [schlüssel]: Datensatz } }; Schlüssel 'serie-tochter' oder 'm:Mutter'.

const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export const STATUS = {
  "": "—",
  volk: ru ? "в семье" : "im Volk",
  reserve: ru ? "Резерв/нуклеус" : "Reserve/Kästchen",
  abgegeben: ru ? "передана" : "abgegeben",
  umgeweiselt: ru ? "заменена" : "umgeweiselt",
  verloren: ru ? "потеряна" : "verloren",
  tot: ru ? "погибла" : "tot",
};
export const MARKS = {
  "": "—",
  plaettchen: ru ? "Опалитовая метка" : "Opalithplättchen",
  farbe: ru ? "Цветная точка" : "Farbpunkt",
  schnitt: ru ? "Подрезка крыла" : "Flügelschnitt",
  keine: ru ? "Не мечена" : "ungezeichnet",
};
export const COLORS = {
  "": "—",
  weiss: ru ? "белый" : "weiß",
  gelb: ru ? "жёлтый" : "gelb",
  rot: ru ? "красный" : "rot",
  gruen: ru ? "зелёный" : "grün",
  blau: ru ? "синий" : "blau",
};
export const MATING = {
  "": "—",
  stand: ru ? "Спаривание на пасеке" : "Standbegattung",
  beleg: ru ? "Случной пункт" : "Belegstelle",
  ki: ru ? "Инструментальное осеменение" : "Künstliche Besamung",
  unbekannt: ru ? "неизвестно" : "unbekannt",
};
// Noten nach üblicher Praxis der Leistungsprüfung: 1 schlecht … 4 sehr gut.
const SCORES = {
  sanft: ru ? "Миролюбие" : "Sanftmut",
  wabe: ru ? "Спокойствие на сотах" : "Wabensitz",
  schwarm: ru ? "Неройливость" : "Schwarmträgheit",
  winter: ru ? "Зимовка" : "Überwinterung",
};
const MEASURES = {
  honig: [ru ? "Мёд, кг" : "Honig kg", 0, 500],
  hyg: [ru ? "Гигиена, %" : "Hygiene %", 0, 100],
  varroa: [ru ? "Варроа, %" : "Varroa %", 0, 100],
  staerke: [ru ? "Сила семьи, рамок" : "Volksstärke Waben", 0, 60],
};
const PERF_FIELDS = {
  ...SCORES,
  ...Object.fromEntries(Object.entries(MEASURES).map(([k, v]) => [k, v[0]])),
};
const TEXT = {
  stamm: ["name", "nr", "zb", "race", "breeder", "note"],
  origin: ["motherKey", "motherText", "sireKey", "sireText"],
  mating: ["place", "sireKey", "sireText", "proof", "note"],
};

export const yearColor = (y) =>
  y ? ["blau", "weiss", "gelb", "rot", "gruen"][y % 5] : "";
const day = (s) => String(s ?? "").slice(0, 10);
const fmt = (d) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
    : "";
const isDate = (d) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) &&
  new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clone = (v) =>
  v === undefined ? undefined : JSON.parse(JSON.stringify(v));

export function parseKey(key) {
  const s = String(key ?? "");
  let m = /^(\d+)-(\d+)$/.exec(s);
  if (m) return { id: Number(m[1]), num: Number(m[2]) };
  m = /^m:(\S[^\n\r]{0,79})$/.exec(s);
  return m ? { m: m[1] } : null;
}
const motherKeyOf = (s) => s?.source || motherLabel(s);
const motherLabel = (s) =>
  String(s?.m ?? "").trim() ? `m:${String(s.m).trim()}` : "";

/* ---------- Prüfung ---------- */

function fail(path, msg) {
  throw new Error(
    `${ru ? "Родословная недействительна (" : "Abstammung ungültig ("}${path}): ${msg}`,
  );
}
function only(o, keys, path) {
  if (!isObj(o)) fail(path, ru ? "ожидается объект" : "Objekt erwartet");
  for (const k of Object.keys(o))
    if (!keys.includes(k))
      fail(
        path,
        `${ru ? "неизвестное поле «" : "unbekanntes Feld „"}${k}${ru ? "»" : "“"}`,
      );
}
function text(v, path, max = 200) {
  if (v === undefined) return;
  if (typeof v !== "string" || v.length > max)
    fail(
      path,
      `${ru ? "ожидается текст до " : "Text bis "}${max}${ru ? " символов" : " Zeichen erwartet"}`,
    );
}
function oneOf(v, set, path) {
  if (v !== undefined && !Object.hasOwn(set, v))
    fail(path, ru ? "недопустимое значение" : "unzulässiger Wert");
}
function num(v, lo, hi, path, int = false) {
  if (v === undefined || v === null) return;
  if (
    typeof v !== "number" ||
    !Number.isFinite(v) ||
    v < lo ||
    v > hi ||
    (int && !Number.isInteger(v))
  )
    fail(
      path,
      `${ru ? "ожидается число " : "Zahl "}${lo}–${hi}${ru ? "" : " erwartet"}`,
    );
}
function ref(v, path, self) {
  text(v, path, 90);
  if (v && !parseKey(v))
    fail(path, ru ? "неизвестный ключ" : "unbekannter Schlüssel");
  if (v && v === self)
    fail(path, ru ? "ссылается сама на себя" : "verweist auf sich selbst");
}
function list(v, path, each) {
  if (v === undefined) return;
  if (!Array.isArray(v) || v.length > 500)
    fail(path, ru ? "ожидается список" : "Liste erwartet");
  v.forEach((e, i) => each(e, `${path}[${i}]`));
}

function checkQueen(key, r, series) {
  const p = parseKey(key);
  if (!p) fail(key, ru ? "неизвестный ключ" : "unbekannter Schlüssel");
  if (p.id !== undefined) {
    const s = series?.find((x) => x?.id === p.id);
    if (p.num < 1 || (s && p.num > s.count))
      fail(
        key,
        ru ? "номер дочери вне серии" : "Tochternummer außerhalb der Serie",
      );
  }
  only(r, ["stamm", "origin", "mating", "obs", "perf", "log"], key);
  if (r.stamm !== undefined) {
    only(
      r.stamm,
      [...TEXT.stamm, "year", "status", "mark", "color"],
      `${key}.stamm`,
    );
    TEXT.stamm.forEach((f) =>
      text(r.stamm[f], `${key}.stamm.${f}`, f === "note" ? 2000 : 200),
    );
    num(r.stamm.year, 1900, 2100, `${key}.stamm.year`, true);
    oneOf(r.stamm.status, STATUS, `${key}.stamm.status`);
    oneOf(r.stamm.mark, MARKS, `${key}.stamm.mark`);
    oneOf(r.stamm.color, COLORS, `${key}.stamm.color`);
  }
  if (r.origin !== undefined) {
    only(r.origin, TEXT.origin, `${key}.origin`);
    ref(r.origin.motherKey, `${key}.origin.motherKey`, key);
    ref(r.origin.sireKey, `${key}.origin.sireKey`, key);
    text(r.origin.motherText, `${key}.origin.motherText`);
    text(r.origin.sireText, `${key}.origin.sireText`);
  }
  if (r.mating !== undefined) {
    only(r.mating, [...TEXT.mating, "type", "date"], `${key}.mating`);
    TEXT.mating.forEach((f) =>
      f === "sireKey"
        ? ref(r.mating[f], `${key}.mating.sireKey`, key)
        : text(r.mating[f], `${key}.mating.${f}`, f === "note" ? 2000 : 200),
    );
    oneOf(r.mating.type, MATING, `${key}.mating.type`);
    if (
      r.mating.date !== undefined &&
      r.mating.date !== "" &&
      !isDate(r.mating.date)
    )
      fail(
        `${key}.mating.date`,
        ru
          ? "ожидается дата в формате ГГГГ-ММ-ДД"
          : "Datum JJJJ-MM-TT erwartet",
      );
  }
  const dated = (e, path, keys) => {
    only(e, keys, path);
    if (!isDate(e.d))
      fail(
        `${path}.d`,
        ru
          ? "ожидается дата в формате ГГГГ-ММ-ДД"
          : "Datum JJJJ-MM-TT erwartet",
      );
  };
  list(r.obs, `${key}.obs`, (e, path) => {
    dated(e, path, ["d", "t"]);
    text(e.t, `${path}.t`, 2000);
    if (!e.t?.trim())
      fail(`${path}.t`, ru ? "нет текста наблюдения" : "Beobachtung fehlt");
  });
  list(r.log, `${key}.log`, (e, path) => {
    dated(e, path, ["d", "t"]);
    text(e.t, `${path}.t`, 300);
  });
  list(r.perf, `${key}.perf`, (e, path) => {
    dated(e, path, ["d", "note", ...Object.keys(PERF_FIELDS)]);
    text(e.note, `${path}.note`, 2000);
    for (const f of Object.keys(SCORES)) num(e[f], 1, 4, `${path}.${f}`, true);
    for (const [f, [, lo, hi]] of Object.entries(MEASURES))
      num(e[f], lo, hi, `${path}.${f}`);
    if (!Object.keys(PERF_FIELDS).some((f) => e[f] != null))
      fail(path, ru ? "нет показателей оценки" : "keine Prüfwerte");
  });
}

/** Wirft einen deutschsprachigen Fehler, wenn extra.pedigree nicht importiert werden darf. */
export function validatePedigree(extra, series = []) {
  const P = extra?.pedigree;
  if (P === undefined) return true;
  only(P, ["v", "queens"], "pedigree");
  if (P.v !== 1)
    fail("pedigree.v", ru ? "ожидается версия 1" : "Version 1 erwartet");
  if (!isObj(P.queens))
    fail("pedigree.queens", ru ? "ожидается объект" : "Objekt erwartet");
  const zb = new Map();
  for (const [key, r] of Object.entries(P.queens)) {
    checkQueen(key, r, series);
    const n = r.stamm?.zb?.trim().toLowerCase();
    if (n && zb.has(n))
      fail(
        `${key}.stamm.zb`,
        `${ru ? "номер в племенной книге повторяется (также у " : "Zuchtbuchnummer doppelt (auch "}${zb.get(n)})`,
      );
    if (n) zb.set(n, key);
  }
  return true;
}

/** Zusätzliche Kennung für die Suche (unescaped), sonst ''. */
export function queenLabel(extra, key) {
  const s = extra?.pedigree?.queens?.[key]?.stamm;
  if (!s) return "";
  return [
    s.zb && `${ru ? "ПК " : "ZB "}${s.zb}`,
    s.nr && `${ru ? "№ " : "Nr. "}${s.nr}`,
    s.name,
    s.race,
  ]
    .filter(Boolean)
    .join(" · ");
}

/* ---------- Abstammung und Auswertung ---------- */

export function baseLabel(key, series = []) {
  const p = parseKey(key);
  if (!p) return String(key ?? "");
  if (p.m !== undefined) return `${ru ? "Мать " : "Mutter "}${p.m}`;
  const s = series.find((x) => x?.id === p.id);
  return s
    ? `${ru ? "Серия " : "Serie "}${s.id}${ru ? " · дочь " : " · Tochter "}${p.num}${ru ? " от " : " von "}${s.m}`
    : `${ru ? "Серия " : "Serie "}${p.id}${ru ? " · дочь " : " · Tochter "}${p.num}`;
}
const fullLabel = (P, key, series) => {
  const extra = queenLabel({ pedigree: P }, key);
  return extra
    ? `${baseLabel(key, series)} (${extra})`
    : baseLabel(key, series);
};
export const matingText = (m) =>
  m
    ? [
        MATING[m.type || ""] !== "—" && MATING[m.type || ""],
        m.place,
        fmt(m.date),
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

/** Herkunft: Mutter aus der Serie (bei Töchtern) oder aus den Angaben; Vaterseite aus eigener Angabe oder Anpaarung der Mutter. */
export function originOf(P, series, key) {
  const rec = P?.queens?.[key];
  const p = parseKey(key);
  const s = p?.id !== undefined ? series.find((x) => x?.id === p.id) : null;
  const mother =
    s && motherKeyOf(s)
      ? { key: motherKeyOf(s), text: "", fromSeries: true }
      : {
          key: rec?.origin?.motherKey || "",
          text: rec?.origin?.motherText || "",
        };
  let sire = {
    key: rec?.origin?.sireKey || "",
    text: rec?.origin?.sireText || "",
  };
  const mm = mother.key && P?.queens?.[mother.key]?.mating;
  if (!sire.key && !sire.text && mm)
    sire = {
      key: mm.sireKey || "",
      text: [mm.sireText, matingText(mm)].filter(Boolean).join(" · "),
      fromMating: true,
    };
  return { mother, sire };
}

export function pedigreeTree(P, series, key, depth = 3, seen = new Set()) {
  const node = { key, label: fullLabel(P, key, series), rec: P?.queens?.[key] };
  if (seen.has(key)) return { ...node, loop: true };
  if (depth <= 0) return node;
  const next = new Set(seen).add(key);
  const { mother, sire } = originOf(P, series, key);
  const side = (o) =>
    o.key
      ? { ...pedigreeTree(P, series, o.key, depth - 1, next), note: o.text }
      : o.text
        ? { text: o.text }
        : null;
  return { ...node, mother: side(mother), sire: side(sire) };
}

const avg = (xs) =>
  xs.length
    ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10
    : null;
export function perfSummary(perf = []) {
  const make = (rows) => ({
    n: rows.length,
    ...Object.fromEntries(
      Object.keys(PERF_FIELDS).map((f) => [
        f,
        avg(rows.map((r) => r[f]).filter((v) => typeof v === "number")),
      ]),
    ),
  });
  const years = {};
  for (const r of perf) (years[r.d.slice(0, 4)] ??= []).push(r);
  return {
    all: make(perf),
    years: Object.fromEntries(
      Object.entries(years)
        .sort()
        .map(([y, rows]) => [y, make(rows)]),
    ),
  };
}

export function knownQueens(P, series = [], archived = false) {
  const keys = new Set();
  for (const s of series) {
    if (!s || (s.archived && !archived)) continue;
    if (motherKeyOf(s)) keys.add(motherKeyOf(s));
    for (let i = 1; i <= (s.count || 0); i++) keys.add(`${s.id}-${i}`);
  }
  for (const k of Object.keys(P?.queens ?? {})) keys.add(k);
  return [...keys];
}

/* ---------- Darstellung ---------- */

const opts = (set, val) =>
  Object.entries(set)
    .map(
      ([v, t]) =>
        `<option value="${esc(v)}"${v === String(val ?? "") ? " selected" : ""}>${esc(t)}</option>`,
    )
    .join("");
const input = (f, label, val, type = "text", attrs = "") =>
  `<label>${esc(label)} <input data-f="${f}" type="${type}" value="${esc(val ?? "")}" ${attrs}></label>`;
const select = (f, label, val, set) =>
  `<label>${esc(label)} <select data-f="${f}">${opts(set, val)}</select></label>`;
const area = (f, label, val) =>
  `<label>${esc(label)} <textarea data-f="${f}" rows="2">${esc(val ?? "")}</textarea></label>`;
const button = (b, label, cls = "secondary") =>
  `<button type="button" class="${cls}" data-b="${esc(b)}">${esc(label)}</button>`;
const row = (k, v) =>
  v
    ? `<div class="row"><span>${esc(k)}</span> <strong>${esc(v)}</strong></div>`
    : "";
const STYLE = `<style>.pd ul{margin:.2rem 0 .2rem 1rem;padding-left:.6rem;border-left:2px solid #ddd}.pd table{border-collapse:collapse;width:100%}.pd th,.pd td{padding:.25rem .4rem;border-bottom:1px solid #eee;text-align:left;vertical-align:top}.pd .pd-scroll{overflow-x:auto}@media print{.pd button,.pd [data-pd-edit]{display:none!important}.pd details>*{display:block}}</style>`;

function treeHtml(n, role) {
  if (!n)
    return `<li><span>${esc(role)}${ru ? ":</span> <em>неизвестно</em></li>" : ":</span> <em>unbekannt</em></li>"}`;
  if (!n.key) return `<li><span>${esc(role)}:</span> ${esc(n.text)}</li>`;
  const bits = [
    n.rec?.stamm?.year && `${ru ? "Год " : "Jg. "}${n.rec.stamm.year}`,
    n.rec?.stamm?.breeder &&
      `${ru ? "Селекционер " : "Züchter "}${n.rec.stamm.breeder}`,
    n.note,
    n.rec?.mating &&
      `${ru ? "спаривание: " : "angepaart: "}${matingText(n.rec.mating)}`,
  ].filter(Boolean);
  const kids = n.loop
    ? ru
      ? `<ul><li class="notice">Циклическая ссылка в родословной</li></ul>`
      : `<ul><li class="notice">Zirkelbezug in der Abstammung</li></ul>`
    : n.mother !== undefined
      ? `<ul>${treeHtml(n.mother, ru ? "Мать" : "Mutter")}${treeHtml(n.sire, ru ? "Отцовская сторона" : "Vaterseite")}</ul>`
      : "";
  return `<li><span>${esc(role)}:</span> <strong>${esc(n.label)}</strong>${bits.length ? ` <small>${esc(bits.join(" · "))}</small>` : ""}${kids}</li>`;
}

function perfTable(perf, withDelete) {
  if (!perf.length)
    return ru
      ? `<p class="note">Оценка качеств пока не внесена.</p>`
      : `<p class="note">Noch keine Leistungsprüfung erfasst.</p>`;
  const cols = Object.entries(PERF_FIELDS);
  const sorted = perf
    .map((r, i) => [r, i])
    .sort((a, b) => b[0].d.localeCompare(a[0].d));
  const sum = perfSummary(perf);
  const line = (label, s) =>
    `<tr><th>${esc(label)} (${s.n})</th>${cols.map(([f]) => `<td>${s[f] ?? "–"}</td>`).join("")}<td></td>${withDelete ? "<td></td>" : ""}</tr>`;
  return `${ru ? '<div class="pd-scroll"><table><thead><tr><th>Дата</th>' : '<div class="pd-scroll"><table><thead><tr><th>Datum</th>'}${cols.map(([, l]) => `<th>${esc(l)}</th>`).join("")}${ru ? "<th>Заметка</th>" : "<th>Notiz</th>"}${withDelete ? "<th></th>" : ""}</tr></thead><tbody>${sorted
    .map(
      ([r, i]) =>
        `<tr><td>${fmt(r.d)}</td>${cols.map(([f]) => `<td>${r[f] ?? "–"}</td>`).join("")}<td>${esc(r.note)}</td>${withDelete ? `<td data-pd-edit>${button(`perf-del:${i}`, ru ? "Удалить" : "Löschen")}</td>` : ""}</tr>`,
    )
    .join("")}${Object.entries(sum.years)
    .map(([y, s]) => line(`Ø ${y}`, s))
    .join(
      "",
    )}${line(ru ? "Ø всего" : "Ø gesamt", sum.all)}${ru ? '</tbody></table></div><p class="note">Баллы от 1 (плохо) до 4 (отлично). Средние значения не являются оценкой племенной ценности.</p>' : '</tbody></table></div><p class="note">Noten 1 (schlecht) bis 4 (sehr gut). Durchschnitte sind keine Zuchtwertschätzung.</p>'}`;
}

function queenHtml(ctx, P, key) {
  const series = ctx.series ?? [];
  const r = P.queens[key] ?? {};
  const st = r.stamm ?? {};
  const p = parseKey(key);
  const s = p.id !== undefined ? series.find((x) => x?.id === p.id) : null;
  const missing = p.id !== undefined && (!s || p.num > s.count);
  const boxIdx = (ctx.boxes ?? []).findIndex(
    (b) => b && p.id !== undefined && b.id === p.id && b.num === p.num,
  );
  const defYear =
    st.year ?? (s?.dates?.[0] ? Number(day(s.dates[0]).slice(0, 4)) || "" : "");
  const color =
    st.color ?? (st.mark === "keine" ? "" : yearColor(Number(defYear)));
  const tree = pedigreeTree(P, series, key, 3);
  const { mother, sire } = originOf(P, series, key);
  const others = Object.fromEntries([
    ["", ru ? "— свободный ввод —" : "— freie Angabe —"],
    ...knownQueens(P, series, true)
      .filter((k) => k !== key)
      .map((k) => [k, fullLabel(P, k, series)]),
  ]);
  const m = r.mating ?? {};
  const obs = (r.obs ?? [])
    .map((o, i) => [o, i])
    .sort((a, b) => b[0].d.localeCompare(a[0].d));
  const today = day(ctx.today);
  return `<section class="hero">
<h3>${esc(baseLabel(key, series))}</h3>
${missing ? (ru ? `<p class="notice">Этой дочери в серии нет (больше нет). Сохранённые данные остаются.</p>` : `<p class="notice">Diese Tochter gibt es in der Serie nicht (mehr). Gespeicherte Angaben bleiben erhalten.</p>`) : ""}
${s?.archived ? (ru ? `<p class="notice">Серия в архиве.</p>` : `<p class="notice">Serie archiviert.</p>`) : ""}
${row(ru ? "Имя/линия" : "Name/Linie", st.name)}${row(ru ? "Номер в племенной книге" : "Zuchtbuchnummer", st.zb)}${row(ru ? "Номер на метке" : "Sichtbare Nummer", st.nr)}${row(ru ? "Порода" : "Rasse", st.race)}${row(ru ? "Селекционер" : "Züchter", st.breeder)}${row(ru ? "Год вывода" : "Jahrgang", st.year)}
${row(ru ? "Мечение" : "Zeichnung", [MARKS[st.mark || ""] !== "—" && MARKS[st.mark || ""], COLORS[st.color || ""] !== "—" && COLORS[st.color || ""]].filter(Boolean).join(", "))}
${row(ru ? "Местонахождение" : "Verbleib", p.id === undefined ? (STATUS[st.status || ""] !== "—" ? STATUS[st.status || ""] : "") : { watch: ru ? "Под наблюдением" : "In Beobachtung", lost: ru ? "Потеряна" : "Verloren", sold: ru ? "Передана" : "Abgegeben", hive: ru ? "Подсажена" : "Eingesetzt", missing: ru ? "Нет ответа" : "Keine Rückmeldung", waiting: ru ? "Без яйцекладки" : "Ohne Eilage" }[ctx.extra.status?.[key]] || "")}
${row(ru ? "Нуклеус" : "Kästchen", boxIdx >= 0 ? `${ru ? "место " : "Platz "}${boxIdx + 1}` : "")}${row(ru ? "Яйцекладка" : "Eilage", ctx.laying?.has?.(key) ? (ru ? "с яйцекладкой" : "in Eilage") : "")}
${row(ru ? "Мать" : "Mutter", mother.key ? fullLabel(P, mother.key, series) : mother.text)}${row(ru ? "Отцовская сторона" : "Vaterseite", [sire.key && fullLabel(P, sire.key, series), sire.text].filter(Boolean).join(" · "))}
${row(ru ? "Спаривание этой матки" : "Eigene Anpaarung", [matingText(m), m.sireKey && fullLabel(P, m.sireKey, series), m.sireText, m.proof && `${ru ? "документ: " : "Nachweis "}${m.proof}`].filter(Boolean).join(" · "))}
${row(ru ? "Оценки качеств" : "Leistungsprüfungen", r.perf?.length ? String(r.perf.length) : "")}
<div class="row">${button("print", ru ? "Печать" : "Drucken")}${ru ? '</div>\n<p class="notice" data-pd-msg hidden></p>\n</section>\n<details open data-pd-edit><summary>Основные данные</summary>\n' : '</div>\n<p class="notice" data-pd-msg hidden></p>\n</section>\n<details open data-pd-edit><summary>Stammdaten</summary>\n'}${input("name", ru ? "Имя/линия" : "Name/Linie", st.name)}${input("zb", ru ? "Номер в племенной книге" : "Zuchtbuchnummer", st.zb, "text", 'autocomplete="off"')}${input("nr", ru ? "Номер на метке" : "Sichtbare Nummer", st.nr)}
${input("race", ru ? "Порода" : "Rasse", st.race, "text", 'list="pd-races"')}<datalist id="pd-races"><option value="Carnica"><option value="Buckfast"><option value="Mellifera"><option value="Ligustica"></datalist>
${input("breeder", ru ? "Селекционер" : "Züchter", st.breeder)}${input("year", ru ? "Год вывода" : "Jahrgang", defYear, "number", 'min="1900" max="2100" step="1"')}
${select("mark", ru ? "Мечение" : "Zeichnung", st.mark, MARKS)}${select("color", ru ? "Цвет" : "Farbe", color, COLORS)}${ru ? '\n<p class="note">Международный цвет года ' : '\n<p class="note">Internationale Jahresfarbe '}${esc(defYear || "–")}: ${esc(COLORS[yearColor(Number(defYear))] ?? "–")}</p>
${p.id === undefined ? select("status", ru ? "Местонахождение" : "Verbleib", st.status, STATUS) : ""}${area("note", ru ? "Заметка" : "Notiz", st.note)}
${button("stamm", ru ? "Сохранить основные данные" : "Stammdaten speichern", "primary")}${ru ? "\n</details>\n<details open><summary>Родословная (3 поколения)</summary>\n<ul>" : "\n</details>\n<details open><summary>Abstammung (3 Generationen)</summary>\n<ul>"}${treeHtml(tree, ru ? "Матка" : "Königin")}</ul>
<div data-pd-edit>
${mother.fromSeries ? `${ru ? '<p class="note">Мать из серии: ' : '<p class="note">Mutter aus der Serie: '}${esc(fullLabel(P, mother.key, series))}.${ru ? " Если нет других данных, отцовская линия определяется по спариванию матери." : " Die Vaterseite folgt aus deren Anpaarung, sofern hier nichts angegeben ist."}</p>` : `${select("motherKey", ru ? "Мать (своя матка)" : "Mutter (eigene Königin)", r.origin?.motherKey, others)}${input("motherText", ru ? "Мать (свободный ввод, напр. номер в племенной книге)" : "Mutter (freie Angabe, z. B. Zuchtbuchnummer)", r.origin?.motherText)}`}
${select("osireKey", ru ? "Отцовская сторона (мать отцов / трутневая матка)" : "Vaterseite (Vatermutter/Drohnenmutter)", r.origin?.sireKey, others)}${input("osireText", ru ? "Отцовская сторона, свободный ввод (линия, пункт спаривания, номер в племенной книге)" : "Vaterseite frei (Linie, Belegstelle, Zuchtbuchnummer)", r.origin?.sireText)}${ru ? '\n<p class="note">Один лишь пункт спаривания не подтверждает конкретное отцовство.</p>\n' : '\n<p class="note">Eine Belegstelle allein belegt keinen bestimmten Vater.</p>\n'}${button("origin", ru ? "Сохранить родословную" : "Abstammung speichern", "primary")}${ru ? "\n</div>\n</details>\n<details open data-pd-edit><summary>Спаривание этой матки</summary>\n" : "\n</div>\n</details>\n<details open data-pd-edit><summary>Eigene Anpaarung</summary>\n"}${select("mtype", ru ? "Вид" : "Art", m.type, MATING)}${input("mplace", ru ? "Место/пункт спаривания" : "Ort/Belegstelle", m.place)}${input("mdate", ru ? "Дата" : "Datum", m.date, "date")}
${select("msireKey", ru ? "Трутневая матка (своя матка)" : "Drohnenmutter (eigene Königin)", m.sireKey, others)}${input("msireText", ru ? "Трутневые семьи/отцовская линия" : "Drohnenvölker/Vaterlinie", m.sireText)}
${input("mproof", ru ? "Документ (напр. справка пункта спаривания)" : "Nachweis (z. B. Belegstellenbescheinigung)", m.proof)}${area("mnote", ru ? "Заметка" : "Notiz", m.note)}
${button("mating", ru ? "Сохранить спаривание" : "Anpaarung speichern", "primary")}${ru ? "\n</details>\n<details open><summary>Наблюдения</summary>\n<div data-pd-edit>" : "\n</details>\n<details open><summary>Beobachtungen</summary>\n<div data-pd-edit>"}${input("od", ru ? "Дата" : "Datum", today, "date")}${area("ot", ru ? "Наблюдение" : "Beobachtung", "")}${button("obs-add", ru ? "Добавить наблюдение" : "Beobachtung hinzufügen", "primary")}</div>
${obs.length ? `<ul>${obs.map(([o, i]) => `<li><strong>${fmt(o.d)}</strong> ${esc(o.t)} <span data-pd-edit>${button(`obs-del:${i}`, ru ? "Удалить" : "Löschen")}</span></li>`).join("")}</ul>` : ru ? `<p class="note">Наблюдений пока нет.</p>` : `<p class="note">Noch keine Beobachtungen.</p>`}${ru ? "\n</details>\n<details open><summary>Оценка качеств</summary>\n<div data-pd-edit>" : "\n</details>\n<details open><summary>Leistungsprüfung</summary>\n<div data-pd-edit>"}${input("pd", ru ? "Дата" : "Datum", today, "date")}
${Object.entries(SCORES)
  .map(([f, l]) =>
    select(`p_${f}`, `${l} (1–4)`, "", {
      "": "—",
      1: "1",
      2: "2",
      3: "3",
      4: "4",
    }),
  )
  .join("")}
${Object.entries(MEASURES)
  .map(([f, [l, lo, hi]]) =>
    input(
      `p_${f}`,
      l,
      "",
      "number",
      `min="${lo}" max="${hi}" step="0.1" inputmode="decimal"`,
    ),
  )
  .join("")}
${area("pnote", ru ? "Заметка" : "Notiz", "")}${button("perf-add", ru ? "Добавить оценку" : "Prüfung hinzufügen", "primary")}</div>
${perfTable(r.perf ?? [], true)}${ru ? "\n</details>\n<details data-pd-edit><summary>История изменений</summary>\n" : "\n</details>\n<details data-pd-edit><summary>Änderungsverlauf</summary>\n"}${r.log?.length ? `<ul>${r.log.map((l) => `<li>${fmt(l.d)} ${esc(l.t)}</li>`).join("")}</ul>` : ru ? `<p class="note">Изменений пока нет.</p>` : `<p class="note">Noch keine Änderungen.</p>`}
</details>`;
}

const SORTS = {
  label: ru ? "Матка" : "Königin",
  year: ru ? "Год вывода" : "Jahrgang",
  n: ru ? "Число оценок" : "Anzahl Prüfungen",
  sanft: ru ? "Ø Миролюбие" : "Ø Sanftmut",
  wabe: ru ? "Ø Спокойствие на сотах" : "Ø Wabensitz",
  schwarm: ru ? "Ø Неройливость" : "Ø Schwarmträgheit",
  honig: ru ? "Ø мёд" : "Ø Honig",
  hyg: ru ? "Ø гигиена" : "Ø Hygiene",
  varroa: ru ? "Ø варроа (по возрастанию)" : "Ø Varroa (aufsteigend)",
};

export function compareRows(P, series, view = {}) {
  const q = String(view.q ?? "")
    .trim()
    .toLowerCase();
  const rows = knownQueens(P, series, !!view.archived)
    .map((key) => {
      const r = P.queens?.[key] ?? {};
      return {
        key,
        label: baseLabel(key, series),
        extra: queenLabel({ pedigree: P }, key),
        year: r.stamm?.year ?? null,
        r,
        sum: perfSummary(r.perf ?? []).all,
      };
    })
    .filter(
      (x) =>
        (!view.tested || x.sum.n) &&
        (!q || `${x.label} ${x.extra}`.toLowerCase().includes(q)),
    );
  const by = view.sort || "label";
  const val = (x) =>
    by === "label"
      ? null
      : by === "year"
        ? x.year
        : by === "n"
          ? x.sum.n
          : x.sum[by];
  return rows.sort((a, b) => {
    if (by === "label")
      return a.label.localeCompare(b.label, "de", { numeric: true });
    const va = val(a),
      vb = val(b);
    if (va == null || vb == null) return va == null ? (vb == null ? 0 : 1) : -1;
    return by === "varroa" ? va - vb : vb - va;
  });
}

function compareTable(P, series, view) {
  const rows = compareRows(P, series, view);
  if (!rows.length)
    return ru
      ? `<p class="note">Подходящих маток нет.</p>`
      : `<p class="note">Keine passenden Königinnen.</p>`;
  const f = (v) => v ?? "–";
  return `${ru ? '<div class="pd-scroll"><table><thead><tr><th>Матка</th><th>Обозначение</th><th>Год</th><th>Мечение</th><th>Спаривание</th><th>Оц.</th>' : '<div class="pd-scroll"><table><thead><tr><th>Königin</th><th>Kennung</th><th>Jg.</th><th>Zeichnung</th><th>Anpaarung</th><th>Prüf.</th>'}${Object.values(
    PERF_FIELDS,
  )
    .map((l) => `<th>Ø ${esc(l)}</th>`)
    .join("")}</tr></thead><tbody>${rows
    .map(
      (x) =>
        `<tr><td>${esc(x.label)}</td><td>${esc(x.extra)}</td><td>${f(x.year)}</td><td>${esc([x.r.stamm?.mark && MARKS[x.r.stamm.mark], x.r.stamm?.color && COLORS[x.r.stamm.color]].filter(Boolean).join(", "))}</td><td>${esc(matingText(x.r.mating))}</td><td>${x.sum.n}</td>${Object.keys(
          PERF_FIELDS,
        )
          .map((k) => `<td>${f(x.sum[k])}</td>`)
          .join("")}</tr>`,
    )
    .join("")}</tbody></table></div>`;
}

/* ---------- Seite ---------- */

/** Rendert die Zuchtseite in root. key: 'serie-tochter', 'm:Mutter' oder '' für den Vergleich. */
export function pedigree(root, ctx, key = "") {
  const series = ctx.series ?? [];
  const P = ctx.extra?.pedigree ?? { v: 1, queens: {} };
  const today = day(ctx.today) || new Date().toISOString().slice(0, 10);
  const view = (pedigree.view ??= {
    q: "",
    sort: "label",
    tested: false,
    archived: false,
  });

  if (!key) {
    root.innerHTML = `${STYLE}${ru ? '<div class="pd"><section class="hero"><h3>Сравнение показателей</h3>\n<p class="note">Все матки из серий и родословных записей со средними значениями оценки качеств.</p>\n<div class="row" data-pd-edit>' : '<div class="pd"><section class="hero"><h3>Leistungsvergleich</h3>\n<p class="note">Alle Königinnen aus Serien und Abstammungsangaben mit Durchschnitten der Leistungsprüfung.</p>\n<div class="row" data-pd-edit>'}${input("q", ru ? "Поиск" : "Suche", view.q, "search")}${select("sort", ru ? "Сортировка" : "Sortierung", view.sort, SORTS)}
<label><input data-f="tested" type="checkbox"${view.tested ? " checked" : ""}${ru ? '> только оценённые</label>\n<label><input data-f="archived" type="checkbox"' : '> nur geprüfte</label>\n<label><input data-f="archived" type="checkbox"'}${view.archived ? " checked" : ""}${ru ? "> архивные серии</label>\n" : "> archivierte Serien</label>\n"}${button("print", ru ? "Печать" : "Drucken")}</div></section><div data-pd-table>${compareTable(P, series, view)}</div></div>`;
    const el = (f) => root.querySelector(`[data-f="${f}"]`);
    const redraw = () => {
      Object.assign(view, {
        q: el("q").value,
        sort: el("sort").value,
        tested: !!el("tested").checked,
        archived: !!el("archived").checked,
      });
      root.querySelector("[data-pd-table]").innerHTML = compareTable(
        P,
        series,
        view,
      );
    };
    el("q").addEventListener("input", redraw);
    for (const f of ["sort", "tested", "archived"])
      el(f).addEventListener("change", redraw);
    root
      .querySelector('[data-b="print"]')
      .addEventListener("click", () => globalThis.print?.());
    return;
  }

  if (!parseKey(key)) {
    root.innerHTML = `${ru ? '<section class="hero"><h3>Матка</h3><p class="notice">Неизвестная матка: ' : '<section class="hero"><h3>Königin</h3><p class="notice">Unbekannte Königin: '}${esc(key)}</p></section>`;
    return;
  }

  root.innerHTML = `${STYLE}<div class="pd">${queenHtml(ctx, P, key)}</div>`;
  const F = {};
  root.querySelectorAll("[data-f]").forEach((el) => (F[el.dataset.f] = el));
  const v = (f) => String(F[f]?.value ?? "").trim();
  const msg = root.querySelector("[data-pd-msg]");
  const numOrNull = (f) => {
    const s = v(f).replace(",", ".");
    if (!s) return null;
    const n = Number(s);
    if (!Number.isFinite(n))
      throw new Error(
        `${ru ? "Введите число (" : "Bitte eine Zahl eingeben ("}${f}).`,
      );
    return n;
  };
  const clean = (o) =>
    Object.fromEntries(
      Object.entries(o).filter(
        ([, x]) => x !== "" && x !== null && x !== undefined,
      ),
    );

  function commit(event, change) {
    try {
      const store = clone(ctx.extra?.pedigree) ?? { v: 1, queens: {} };
      const rec = store.queens[key] ?? {};
      change(rec);
      rec.log = [{ d: today, t: event }, ...(rec.log ?? [])].slice(0, 50);
      store.queens[key] = rec;
      validatePedigree({ pedigree: store }, series);
      ctx.extra.pedigree = store;
      ctx.save(`${baseLabel(key, series)}: ${event}`);
    } catch (e) {
      if (!msg) throw e;
      msg.textContent = String(e.message).replace(
        /^Abstammung ungültig \([^)]*\): /,
        "",
      );
      msg.hidden = false;
    }
  }

  const actions = {
    print() {
      root.querySelectorAll("details").forEach((d) => (d.open = true));
      globalThis.print?.();
    },
    stamm: () =>
      commit(
        ru ? "Основные данные сохранены" : "Stammdaten gespeichert",
        (r) => {
          const year = numOrNull("year");
          if (
            year !== null &&
            (!Number.isInteger(year) || year < 1900 || year > 2100)
          )
            throw new Error(
              ru
                ? "Укажите год вывода четырьмя цифрами."
                : "Jahrgang bitte vierstellig angeben.",
            );
          const mark = v("mark");
          r.stamm = clean({
            name: v("name"),
            zb: v("zb"),
            nr: v("nr"),
            race: v("race"),
            breeder: v("breeder"),
            year,
            mark,
            color: mark === "keine" ? "" : v("color"),
            status: v("status"),
            note: v("note"),
          });
        },
      ),
    origin: () =>
      commit(ru ? "Родословная сохранена" : "Abstammung gespeichert", (r) => {
        r.origin = clean({
          motherKey: v("motherKey"),
          motherText: v("motherText"),
          sireKey: v("osireKey"),
          sireText: v("osireText"),
        });
      }),
    mating: () =>
      commit(ru ? "Спаривание сохранено" : "Anpaarung gespeichert", (r) => {
        r.mating = clean({
          type: v("mtype"),
          place: v("mplace"),
          date: v("mdate"),
          sireKey: v("msireKey"),
          sireText: v("msireText"),
          proof: v("mproof"),
          note: v("mnote"),
        });
      }),
    "obs-add": () =>
      commit(ru ? "Наблюдение добавлено" : "Beobachtung hinzugefügt", (r) => {
        if (!v("ot"))
          throw new Error(
            ru ? "Введите наблюдение." : "Bitte eine Beobachtung eingeben.",
          );
        r.obs = [...(r.obs ?? []), { d: v("od") || today, t: v("ot") }];
      }),
    "perf-add": () =>
      commit(
        ru ? "Оценка качеств добавлена" : "Leistungsprüfung hinzugefügt",
        (r) => {
          const e = { d: v("pd") || today };
          for (const f of Object.keys(PERF_FIELDS)) {
            const n = numOrNull(`p_${f}`);
            if (n !== null) e[f] = n;
          }
          if (v("pnote")) e.note = v("pnote");
          if (!Object.keys(PERF_FIELDS).some((f) => f in e))
            throw new Error(
              ru
                ? "Внесите хотя бы один показатель."
                : "Bitte mindestens einen Prüfwert eintragen.",
            );
          r.perf = [...(r.perf ?? []), e];
        },
      ),
  };
  root.querySelectorAll("[data-b]").forEach((el) =>
    el.addEventListener("click", () => {
      const [name, idx] = el.dataset.b.split(":");
      if (name === "obs-del" || name === "perf-del") {
        if (
          typeof globalThis.confirm === "function" &&
          !globalThis.confirm(
            ru ? "Действительно удалить запись?" : "Eintrag wirklich löschen?",
          )
        )
          return;
        const list = name === "obs-del" ? "obs" : "perf";
        commit(
          name === "obs-del"
            ? ru
              ? "Наблюдение удалено"
              : "Beobachtung gelöscht"
            : ru
              ? "Оценка качеств удалена"
              : "Leistungsprüfung gelöscht",
          (r) => {
            r[list] = (r[list] ?? []).filter((_, i) => i !== Number(idx));
          },
        );
      } else actions[name]?.();
    }),
  );
}
