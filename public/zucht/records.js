// Zuchtnachweise: druckbare Zuchtkarte und Paarungsnachweis je Königin, Register für Körung und
// Anerkennung, Jahresbericht und strukturierte Leistungsprüfung mit Prüfstand, Methode und Rohwerten.
// Eigenständiges Browser-ES-Modul ohne Imports. Es schreibt nur ctx.extra.records.
//
// Alle Ausgaben sind eigene Aufzeichnungen und Ausfüllhilfen. Sie ersetzen weder Zuchtkarte,
// Körschein, Belegstellenbescheinigung noch eine Anerkennung durch Landesverband oder DIB.
//
// Fachliche Grundlage, Stand Dezember 2026 geprüft (Fassung vor Gebrauch erneut prüfen):
// - DIB „Anforderungen für die Leistungsprüfung“ (15.03.2024): Noten 1–4, Zwischenwerte möglich;
//   Sanftmut und Wabensitz als Mittel aller Kontrollen, Schwarmneigung nach dem ungünstigsten Eintrag;
//   Varroa: natürlicher Milbenfall zur Salweidenblüte und Bienenbefall im Juli; Nadeltest (AGT) empfohlen;
//   Körmerkmale „rassetypisch“ / „nicht rassetypisch“. Prüfdauer ein Jahr.
// - DIB Zuchtrichtlinien (Stand Juni 2021): Anerkennung von Züchtern, Zuchteinrichtungen, Zuchtmaterial.
//
// Datenmodell extra.records (v: 1):
// { v: 1,
//   stands: [{ id, name, place?, operator?, note? }],                       // Prüfstände
//   queens: { ["serie-tochter" | "m:Mutter"]: {
//     card?:   { name, nr, year, race, line, breeder, color, note },
//     mating?: { type, date, place, station, sire, drones, proof, witness, note },
//     koer?:   [{ id, date, kind, body, ref, result, note }],
//     tests?:  [{ id, year, stand, start, end, note, raw: [{ id, d, trait, method, value, note }] }] } } }

const detect = () => {
  try {
    return globalThis.localStorage?.getItem?.("imker-zucht:language") === "ru";
  } catch {
    return false;
  }
};
let RU = detect();
const L = (de, ru) => (RU ? ru : de);

/* ---------- Kataloge ---------- */

const NOTE = () => [
  L("Note 1–4 (4 = beste)", "Оценка 1–4 (4 = лучшая)"),
  "",
  1,
  4,
  0.1,
];
const PCT = (de, ru) => [L(de, ru), "%", 0, 100, 0.01];

/** Merkmale der Leistungsprüfung. agg: mean | min (ungünstigster Wert) | sum. */
export const traits = () => ({
  sanft: {
    name: L("Sanftmut", "Миролюбие"),
    agg: "mean",
    methods: { note: NOTE() },
  },
  wabe: {
    name: L("Wabensitz", "Спокойствие на сотах"),
    agg: "mean",
    methods: { note: NOTE() },
  },
  schwarm: {
    name: L("Schwarmneigung", "Ройливость"),
    agg: "min",
    methods: { note: NOTE() },
  },
  winter: {
    name: L("Überwinterung", "Зимовка"),
    agg: "mean",
    methods: { note: NOTE() },
  },
  entw: {
    name: L("Volksentwicklung", "Развитие семьи"),
    agg: "mean",
    methods: {
      waben: [L("besetzte Waben", "занятые рамки"), "", 0, 60, 0.5],
      gassen: [L("besetzte Wabengassen", "занятые улочки"), "", 0, 30, 0.5],
    },
  },
  honig: {
    name: L("Honigleistung", "Медопродуктивность"),
    agg: "sum",
    methods: {
      ertrag: [
        L("Ertrag je Ernte, gewogen", "Сбор за отбор, взвешено"),
        "kg",
        0,
        300,
        0.01,
      ],
    },
  },
  hyg: {
    name: L("Hygieneverhalten", "Гигиеническое поведение"),
    agg: "mean",
    methods: {
      nadeltest: PCT(
        "Nadeltest (AGT), % ausgeräumt",
        "Тест иглой (AGT), % вычищено",
      ),
      gefriertest: PCT(
        "Gefriertest, % ausgeräumt",
        "Тест заморозкой, % вычищено",
      ),
      anders: PCT(
        "andere Methode (in Notiz), %",
        "другой метод (в заметке), %",
      ),
    },
  },
  varroa: {
    name: L("Varroa", "Варроа"),
    agg: "mean",
    methods: {
      abfall: [
        L(
          "natürlicher Milbenfall je Tag (Salweidenblüte)",
          "естественный опад клещей в сутки (цветение ивы)",
        ),
        L("Milben/Tag", "клещей/сут"),
        0,
        500,
        0.01,
      ],
      puder: PCT(
        "Bienenbefall Puderzucker (Juli), %",
        "Заражённость пчёл, сахарная пудра (июль), %",
      ),
      wasch: PCT(
        "Bienenbefall Auswaschung (Juli), %",
        "Заражённость пчёл, смыв (июль), %",
      ),
      befall: PCT(
        "Bienenbefall andere Methode, %",
        "Заражённость пчёл другим методом, %",
      ),
    },
  },
});
const traitOrder = [
  "sanft",
  "wabe",
  "schwarm",
  "winter",
  "entw",
  "honig",
  "hyg",
  "varroa",
];

// Erforderlich nach DIB-Anforderungen 2024 (Prüfpunkt, keine amtliche Bewertung).
const REQUIRED = [
  ["sanft", null],
  ["wabe", null],
  ["schwarm", null],
  ["honig", null],
  ["varroa", ["abfall"]],
  ["varroa", ["puder", "wasch", "befall"]],
];

const MATING = () => ({
  stand: L("Standbegattung", "Спаривание на пасеке"),
  beleg: L("Belegstelle", "Случной пункт"),
  ki: L("Künstliche Besamung", "Инструментальное осеменение"),
  unbekannt: L("unbekannt", "неизвестно"),
});
const COLORS = () => ({
  weiss: L("weiß", "белый"),
  gelb: L("gelb", "жёлтый"),
  rot: L("rot", "красный"),
  gruen: L("grün", "зелёный"),
  blau: L("blau", "синий"),
});
export const yearColor = (y) =>
  Number.isInteger(y) ? ["blau", "weiss", "gelb", "rot", "gruen"][y % 5] : "";

/** Registerarten mit zulässigen Ergebnissen. „Abschrift“: eigener Übertrag, nie der Bescheid selbst. */
const KOER = () => ({
  koerung: [
    L("Merkmalskörung", "Оценка экстерьера"),
    {
      offen: L("offen", "не завершена"),
      rassetypisch: L("rassetypisch (Abschrift)", "типична для породы (копия)"),
      nicht: L(
        "nicht rassetypisch (Abschrift)",
        "не типична для породы (копия)",
      ),
    },
  ],
  zuchtwert: [
    L("Zuchtwertschätzung", "Оценка племенной ценности"),
    {
      offen: L("offen", "не завершена"),
      gemeldet: L("Daten gemeldet", "данные переданы"),
      ergebnis: L(
        "Ergebnis übertragen (Abschrift)",
        "результат перенесён (копия)",
      ),
    },
  ],
  anerkennung: [
    L("Antrag auf Anerkennung", "Заявка на признание"),
    {
      offen: L("Antrag offen", "заявка открыта"),
      positiv: L(
        "Bescheid positiv (Abschrift)",
        "решение положительное (копия)",
      ),
      negativ: L(
        "Bescheid negativ (Abschrift)",
        "решение отрицательное (копия)",
      ),
      zurueck: L("zurückgezogen", "отозвана"),
    },
  ],
  belegstelle: [
    L("Belegstellenbescheinigung", "Справка случного пункта"),
    {
      offen: L("angefordert", "запрошена"),
      vorhanden: L("liegt vor (Abschrift)", "имеется (копия)"),
    },
  ],
});

const CARD_TEXT = {
  name: 120,
  nr: 60,
  race: 80,
  line: 120,
  breeder: 120,
  note: 2000,
};
const MATING_TEXT = {
  place: 200,
  station: 200,
  sire: 300,
  drones: 200,
  proof: 120,
  witness: 120,
  note: 2000,
};
const DISCLAIMER = () =>
  L(
    "Ausfüllhilfe. Kein amtlicher Nachweis.",
    "Подсказка для заполнения. Не официальный документ.",
  );
const SOURCE = () =>
  L(
    "Prüfpunkte nach DIB „Anforderungen für die Leistungsprüfung“ (15.03.2024). Geltende Fassung beim Landesverband prüfen.",
    "Пункты по документу DIB «Требования к оценке продуктивности» (15.03.2024). Действующую редакцию уточняйте в земельном союзе.",
  );

/* ---------- Hilfen ---------- */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (d) =>
  typeof d === "string" &&
  DAY.test(d) &&
  !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) &&
  new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const has = (o, k) => typeof k === "string" && Object.hasOwn(o, k);
const clone = (v) => JSON.parse(JSON.stringify(v));
const day = (v) => String(v ?? "").slice(0, 10);
const fmt = (d) =>
  isDate(d) ? `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : "";
const round = (v) => Math.round(v * 100) / 100;
const uid = (p) =>
  p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const EMPTY = () => ({ v: 1, stands: [], queens: {} });
const ID = /^[A-Za-z0-9_-]{1,40}$/;

export function parseKey(key) {
  const s = String(key ?? "");
  let m = /^(\d{1,6})-(\d{1,4})$/.exec(s);
  if (m) return { id: Number(m[1]), num: Number(m[2]) };
  m = /^m:(\S[^\n\r]{0,79})$/.exec(s);
  return m ? { m: m[1] } : null;
}

/* ---------- Prüfung ---------- */

function fail(path, msg) {
  throw new Error(
    `${L("Zuchtnachweise ungültig (", "Племенные записи недействительны (")}${path}): ${msg}`,
  );
}
function only(o, keys, path) {
  if (!isObj(o)) fail(path, L("Objekt erwartet", "ожидается объект"));
  for (const k of Object.keys(o))
    if (!keys.includes(k))
      fail(
        path,
        `${L("unbekanntes Feld „", "неизвестное поле «")}${k}${L("“", "»")}`,
      );
}
function text(v, path, max) {
  if (v === undefined) return;
  if (
    typeof v !== "string" ||
    v.length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)
  )
    fail(
      path,
      `${L("Text bis ", "ожидается текст до ")}${max}${L(" Zeichen erwartet", " символов")}`,
    );
}
function date(v, path, optional = true) {
  if (optional && (v === undefined || v === "")) return;
  if (!isDate(v))
    fail(path, L("Datum JJJJ-MM-TT erwartet", "ожидается дата ГГГГ-ММ-ДД"));
}
function oneOf(v, set, path, optional = true) {
  if (optional && (v === undefined || v === "")) return;
  if (!has(set, v)) fail(path, L("unzulässiger Wert", "недопустимое значение"));
}
function year(v, path) {
  if (v === undefined) return;
  if (!Number.isInteger(v) || v < 1900 || v > 2100)
    fail(path, L("Jahr 1900–2100 erwartet", "ожидается год 1900–2100"));
}
function list(v, path, max, each) {
  if (v === undefined) return;
  if (!Array.isArray(v) || v.length > max)
    fail(
      path,
      `${L("Liste bis ", "ожидается список до ")}${max}${L(" Einträge erwartet", " записей")}`,
    );
  const ids = new Set();
  v.forEach((e, i) => {
    const p = `${path}[${i}]`;
    each(e, p);
    if (typeof e.id !== "string" || !ID.test(e.id))
      fail(`${p}.id`, L("Kennung fehlt", "нет идентификатора"));
    if (ids.has(e.id))
      fail(`${p}.id`, L("Kennung doppelt", "идентификатор повторяется"));
    ids.add(e.id);
  });
}

/** Prüft einen Rohwert; liefert true oder wirft. */
function checkRaw(e, path, t) {
  only(e, ["id", "d", "trait", "method", "value", "note"], path);
  date(e.d, `${path}.d`, false);
  oneOf(e.trait, t, `${path}.trait`, false);
  oneOf(e.method, t[e.trait].methods, `${path}.method`, false);
  const [, , lo, hi, step] = t[e.trait].methods[e.method];
  const v = e.value;
  if (
    typeof v !== "number" ||
    !Number.isFinite(v) ||
    v < lo ||
    v > hi ||
    Math.abs(v / step - Math.round(v / step)) > 1e-6
  )
    fail(
      `${path}.value`,
      `${L("Zahl ", "число ")}${lo}–${hi}${L(" in Schritten von ", " с шагом ")}${step}${L(" erwartet", "")}`,
    );
  text(e.note, `${path}.note`, 500);
}

/** Wirft einen Fehler, wenn extra.records nicht gespeichert oder importiert werden darf. */
export function validateRecords(extra, series = [], boxes = []) {
  const R = extra?.records;
  if (R === undefined) return true;
  if (boxes != null && !Array.isArray(boxes))
    fail("boxes", L("Liste erwartet", "ожидается список"));
  only(R, ["v", "stands", "queens"], "records");
  if (R.v !== 1)
    fail("records.v", L("Version 1 erwartet", "ожидается версия 1"));
  const stands = new Set();
  list(R.stands, "records.stands", 100, (s, p) => {
    only(s, ["id", "name", "place", "operator", "note"], p);
    text(s.name, `${p}.name`, 120);
    if (!s.name?.trim()) fail(`${p}.name`, L("Name fehlt", "нет названия"));
    text(s.place, `${p}.place`, 200);
    text(s.operator, `${p}.operator`, 120);
    text(s.note, `${p}.note`, 1000);
  });
  for (const s of R.stands ?? []) stands.add(s.id);
  if (!isObj(R.queens))
    fail("records.queens", L("Objekt erwartet", "ожидается объект"));
  const keys = Object.keys(R.queens);
  if (keys.length > 5000)
    fail("records.queens", L("zu viele Einträge", "слишком много записей"));
  const t = traits();
  const nrs = new Map();
  for (const key of keys) {
    const q = R.queens[key];
    const pk = parseKey(key);
    if (!pk) fail(key, L("unbekannter Schlüssel", "неизвестный ключ"));
    if (pk.id !== undefined) {
      const s = Array.isArray(series)
        ? series.find((x) => x?.id === pk.id)
        : null;
      if (pk.num < 1 || (s && pk.num > s.count))
        fail(
          key,
          L("Tochternummer außerhalb der Serie", "номер дочери вне серии"),
        );
    }
    only(q, ["card", "mating", "koer", "tests"], key);
    if (q.card !== undefined) {
      only(q.card, [...Object.keys(CARD_TEXT), "year", "color"], `${key}.card`);
      for (const [f, max] of Object.entries(CARD_TEXT))
        text(q.card[f], `${key}.card.${f}`, max);
      year(q.card.year, `${key}.card.year`);
      oneOf(q.card.color, COLORS(), `${key}.card.color`);
      const n = q.card.nr?.trim().toLowerCase();
      if (n && nrs.has(n))
        fail(
          `${key}.card.nr`,
          `${L("Nummer doppelt (auch ", "номер повторяется (также у ")}${nrs.get(n)})`,
        );
      if (n) nrs.set(n, key);
    }
    if (q.mating !== undefined) {
      only(
        q.mating,
        [...Object.keys(MATING_TEXT), "type", "date"],
        `${key}.mating`,
      );
      for (const [f, max] of Object.entries(MATING_TEXT))
        text(q.mating[f], `${key}.mating.${f}`, max);
      oneOf(q.mating.type, MATING(), `${key}.mating.type`);
      date(q.mating.date, `${key}.mating.date`);
    }
    const K = KOER();
    list(q.koer, `${key}.koer`, 100, (e, p) => {
      only(e, ["id", "date", "kind", "body", "ref", "result", "note"], p);
      date(e.date, `${p}.date`, false);
      oneOf(e.kind, K, `${p}.kind`, false);
      oneOf(e.result, K[e.kind][1], `${p}.result`, false);
      text(e.body, `${p}.body`, 200);
      text(e.ref, `${p}.ref`, 120);
      text(e.note, `${p}.note`, 2000);
    });
    const years = new Set();
    list(q.tests, `${key}.tests`, 50, (e, p) => {
      only(e, ["id", "year", "stand", "start", "end", "note", "raw"], p);
      if (e.year === undefined)
        fail(`${p}.year`, L("Prüfjahr fehlt", "нет года оценки"));
      year(e.year, `${p}.year`);
      if (years.has(e.year))
        fail(`${p}.year`, L("Prüfjahr doppelt", "год оценки повторяется"));
      years.add(e.year);
      text(e.stand, `${p}.stand`, 40);
      if (e.stand && !stands.has(e.stand))
        fail(
          `${p}.stand`,
          L("unbekannter Prüfstand", "неизвестный пункт оценки"),
        );
      date(e.start, `${p}.start`);
      date(e.end, `${p}.end`);
      if (e.start && e.end && e.start > e.end)
        fail(`${p}.end`, L("Ende vor Beginn", "конец раньше начала"));
      text(e.note, `${p}.note`, 2000);
      list(e.raw, `${p}.raw`, 1000, (r, rp) => {
        checkRaw(r, rp, t);
        const y = Number(r.d.slice(0, 4));
        if (y !== e.year && y !== e.year + 1)
          fail(
            `${rp}.d`,
            L("Datum außerhalb des Prüfjahrs", "дата вне года оценки"),
          );
        if ((e.start && r.d < e.start) || (e.end && r.d > e.end))
          fail(
            `${rp}.d`,
            L("Datum außerhalb des Prüfzeitraums", "дата вне периода оценки"),
          );
      });
    });
  }
  return true;
}

/* ---------- Auswertung ---------- */

/** Zusammenfassung einer Prüfung: { werte: { merkmal: { methode: { n, value } } }, missing: [Text] }. */
export function testSummary(test) {
  const t = traits();
  const groups = {};
  for (const r of test?.raw ?? [])
    ((groups[r.trait] ??= {})[r.method] ??= []).push(r.value);
  const values = {};
  for (const [tr, ms] of Object.entries(groups))
    for (const [m, xs] of Object.entries(ms)) {
      const agg = t[tr]?.agg;
      const v =
        agg === "min"
          ? Math.min(...xs)
          : agg === "sum"
            ? xs.reduce((a, b) => a + b, 0)
            : xs.reduce((a, b) => a + b, 0) / xs.length;
      (values[tr] ??= {})[m] = { n: xs.length, value: round(v) };
    }
  const missing = REQUIRED.filter(
    ([tr, ms]) => !(values[tr] && (!ms || ms.some((m) => values[tr][m]))),
  ).map(([tr, ms]) =>
    ms
      ? `${t[tr].name}: ${ms.map((m) => t[tr].methods[m][0]).join(L(" oder ", " или "))}`
      : t[tr].name,
  );
  return { values, missing };
}

const queenName = (key, series, q) => {
  const p = parseKey(key);
  let base = String(key);
  if (p?.m !== undefined) base = `${L("Mutter ", "Мать ")}${p.m}`;
  else if (p) {
    const s = series?.find?.((x) => x?.id === p.id);
    base = `${L("Serie ", "Серия ")}${p.id}${L(" · Tochter ", " · дочь ")}${p.num}${s?.m ? `${L(" von ", " от ")}${s.m}` : ""}`;
  }
  const extra = [q?.card?.nr && `${L("Nr. ", "№ ")}${q.card.nr}`, q?.card?.name]
    .filter(Boolean)
    .join(" · ");
  return extra ? `${base} (${extra})` : base;
};

/** Jahresbericht: Königinnen mit Prüfung, Registereintrag oder Paarung im Jahr. */
export function yearReport(extra, series, y) {
  const R = extra?.records;
  const out = [];
  for (const [key, q] of Object.entries(R?.queens ?? {})) {
    const test = q.tests?.find((x) => x.year === y);
    const koer = (q.koer ?? []).filter((e) => e.date.startsWith(`${y}-`));
    const mating = q.mating?.date?.startsWith(`${y}-`) ? q.mating : null;
    if (!test && !koer.length && !mating) continue;
    const stand = test?.stand
      ? R.stands?.find((s) => s.id === test.stand)
      : null;
    out.push({
      key,
      label: queenName(key, series, q),
      test: test ?? null,
      stand: stand ?? null,
      summary: test ? testSummary(test) : null,
      koer,
      mating,
    });
  }
  return out.sort((a, b) =>
    a.key.localeCompare(b.key, "de", { numeric: true }),
  );
}

/** Alle Registereinträge, neueste zuerst. */
export function registerRows(extra, series) {
  const rows = [];
  for (const [key, q] of Object.entries(extra?.records?.queens ?? {}))
    for (const e of q.koer ?? [])
      rows.push({ key, label: queenName(key, series, q), ...e });
  return rows.sort(
    (a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key),
  );
}

/* ---------- Altdaten (optional, nur lesend) ---------- */

const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
function legacyCard(extra, key) {
  const s = extra?.pedigree?.queens?.[key]?.stamm;
  if (!isObj(s)) return null;
  const c = {};
  for (const f of ["name", "nr", "race", "breeder", "note"])
    if (str(s[f], CARD_TEXT[f])) c[f] = str(s[f], CARD_TEXT[f]);
  if (Number.isInteger(s.year) && s.year >= 1900 && s.year <= 2100)
    c.year = s.year;
  if (has(COLORS(), s.color)) c.color = s.color;
  return Object.keys(c).length ? c : null;
}
function legacyMating(extra, key) {
  const m = extra?.pedigree?.queens?.[key]?.mating;
  if (!isObj(m)) return null;
  const c = {};
  if (has(MATING(), m.type)) c.type = m.type;
  if (isDate(m.date)) c.date = m.date;
  if (str(m.place, 200)) c.place = str(m.place, 200);
  if (str(m.sireText, 300)) c.sire = str(m.sireText, 300);
  if (str(m.proof, 120)) c.proof = str(m.proof, 120);
  if (str(m.note, 2000)) c.note = str(m.note, 2000);
  return Object.keys(c).length ? c : null;
}
const LEGACY_PERF = {
  sanft: ["sanft", "note"],
  wabe: ["wabe", "note"],
  schwarm: ["schwarm", "note"],
  winter: ["winter", "note"],
  honig: ["honig", "ertrag"],
  hyg: ["hyg", "anders"],
  varroa: ["varroa", "befall"],
  staerke: ["entw", "waben"],
};
/** Alte Prüfwerte aus extra.pedigree als Rohwerte eines Jahres; ungültige Werte werden übersprungen. */
export function legacyRaw(extra, key, y) {
  const perf = extra?.pedigree?.queens?.[key]?.perf;
  if (!Array.isArray(perf)) return [];
  const t = traits();
  const out = [];
  for (const e of perf) {
    if (!isObj(e) || !isDate(e.d) || Number(e.d.slice(0, 4)) !== y) continue;
    for (const [f, [trait, method]] of Object.entries(LEGACY_PERF)) {
      const r = {
        id: uid("r"),
        d: e.d,
        trait,
        method,
        value: e[f],
        note: L("aus Zuchtbuch übernommen", "перенесено из племенной книги"),
      };
      try {
        checkRaw(r, "alt", t);
        out.push(r);
      } catch {
        /* unbrauchbarer Altwert */
      }
    }
  }
  return out;
}

/* ---------- Oberfläche ---------- */

function strip(o) {
  for (const k of Object.keys(o))
    if (o[k] === "" || o[k] === undefined || o[k] === null) delete o[k];
  return o;
}
function tidy(R) {
  for (const [k, q] of Object.entries(R.queens)) {
    if (q.card && !Object.keys(strip(q.card)).length) delete q.card;
    if (q.mating && !Object.keys(strip(q.mating)).length) delete q.mating;
    if (q.koer && !q.koer.length) delete q.koer;
    if (q.tests && !q.tests.length) delete q.tests;
    if (!Object.keys(q).length) delete R.queens[k];
  }
  return R;
}

/**
 * Rendert in root. id > 0 und num > 0: Zuchtkarte der Königin `${id}-${num}`; sonst Übersicht
 * (Königin wählen, Jahresbericht, Register, Prüfstände). Navigation über ctx.go(id, num).
 */
export function records(root, ctx, id = 0, num = 0) {
  RU = typeof ctx.ru === "boolean" ? ctx.ru : detect();
  const doc = root.ownerDocument || globalThis.document;
  const series = Array.isArray(ctx.series) ? ctx.series : [];
  const boxes = Array.isArray(ctx.boxes) ? ctx.boxes : [];
  const today = isDate(day(ctx.today))
    ? day(ctx.today)
    : new Date().toISOString().slice(0, 10);
  const thisYear = Number(today.slice(0, 4));
  const el = (tag, props = {}, ...kids) => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "on")
        for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
      else if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else n[k] = v;
    }
    for (const c of kids)
      if (c != null && c !== false)
        n.append(typeof c === "string" ? doc.createTextNode(c) : c);
    return n;
  };
  const button = (text, fn, cls = "secondary") =>
    el("button", { type: "button", class: cls, text, on: { click: fn } });
  const field = (label, input) => el("label", {}, `${label} `, input);
  const input = (value, type = "text", max = 200) =>
    el("input", {
      type,
      value: value ?? "",
      ...(type === "text" ? { maxLength: max } : {}),
    });
  const select = (set, cur, empty = true) =>
    el(
      "select",
      {},
      ...(empty ? [["", "—"]] : []).concat(Object.entries(set)).map(([v, t]) =>
        el("option", {
          value: v,
          text: t,
          selected: v === String(cur ?? ""),
        }),
      ),
    );
  const row = (k, v) =>
    v === "" || v == null
      ? null
      : el(
          "div",
          { class: "row" },
          el("span", { text: k }),
          el("strong", { text: String(v) }),
        );
  const step = (title, open, ...kids) =>
    el("details", { open }, el("summary", { text: title }), ...kids);
  const msg = el("p", { class: "notice", hidden: true });
  const report = (e) => {
    msg.textContent = e.message;
    msg.hidden = false;
  };
  const go = (...a) => typeof ctx.go === "function" && ctx.go(...a);

  root.replaceChildren();
  let stored = ctx.extra?.records;
  try {
    validateRecords(ctx.extra ?? {}, series, boxes);
  } catch (e) {
    root.append(
      el(
        "section",
        { class: "hero" },
        el("h3", { text: L("Zuchtnachweise", "Племенные записи") }),
        el("p", { class: "notice", text: e.message }),
      ),
    );
    return;
  }
  const current = () => (stored ? clone(stored) : EMPTY());
  const commit = (event, mutate) => () => {
    try {
      const next = current();
      if (mutate(next) === false) return;
      tidy(next);
      validateRecords({ records: next }, series, boxes);
      ctx.extra.records = next;
      stored = next;
      ctx.save(event);
    } catch (e) {
      report(e);
    }
  };
  const printAll = (sheet, editors) => () => {
    sheet.open = true;
    for (const d of editors) d.hidden = true;
    try {
      globalThis.print?.();
    } finally {
      for (const d of editors) d.hidden = false;
    }
  };
  const R = current();
  const key =
    num < 0 && ctx.mothers?.[-num - 1]
      ? "m:" + ctx.mothers[-num - 1]
      : id > 0 && num > 0
        ? `${id}-${num}`
        : "";
  const t = traits();

  if (!key) return overview();

  const s = series.find((x) => x?.id === id);
  if (num > 0 && (!s || num > (s.count || 0))) {
    root.append(
      el(
        "section",
        { class: "hero" },
        el("h3", { text: L("Zuchtkarte", "Племенная карта") }),
        el("p", {
          class: "notice",
          text: L("Unbekannte Königin.", "Неизвестная матка."),
        }),
        button(L("Übersicht", "Обзор"), () => go(0, 0)),
      ),
    );
    return;
  }
  const q = R.queens[key] ?? {};
  const label = queenName(key, series, q);
  const T = q.tests ?? [];

  // Lesbare Karte (druckbar).
  const origin = typeof ctx.origin === "function" ? ctx.origin(key) : null;
  const motherKey = parseKey(origin?.mother?.key);
  const m = q.mating ?? {};
  const laying = ctx.laying?.has?.(key);
  const boxAt = boxes.findIndex((b) => b && b.id === id && b.num === num);
  const K = KOER();
  const sheet = step(
    L(
      "Zuchtkarte und Paarungsnachweis ansehen",
      "Племенная карта и подтверждение спаривания",
    ),
    false,
    el("h4", { text: L("Stammdaten", "Основные данные") }),
    row(L("Königin", "Матка"), label),
    row("BeeBreed 1A", ctx.extra.selection?.[key]?.code),
    row(L("Jahrgang", "Год"), q.card?.year),
    row(L("Zeichenfarbe", "Цвет метки"), COLORS()[q.card?.color] ?? ""),
    row(L("Rasse", "Порода"), q.card?.race),
    row(L("Linie", "Линия"), q.card?.line),
    row(L("Züchter", "Селекционер"), q.card?.breeder),
    row(
      L("Kästchen", "Нуклеус"),
      boxAt >= 0 ? `${L("Platz ", "место ")}${boxAt + 1}` : "",
    ),
    row(L("Bemerkung", "Примечание"), q.card?.note),
    el("h4", { text: L("Herkunft", "Происхождение") }),
    row(
      L("Mutter", "Мать"),
      [origin?.mother?.key, origin?.mother?.text].filter(Boolean).join(" · ") ||
        L("unbekannt", "неизвестно"),
    ),
    row(
      L("Vaterseite", "Отцовская сторона"),
      [origin?.sire?.key, origin?.sire?.text].filter(Boolean).join(" · ") ||
        L("unbekannt", "неизвестно"),
    ),
    motherKey?.id !== undefined
      ? button(L("Mutter öffnen", "Открыть мать"), () =>
          go(motherKey.id, motherKey.num),
        )
      : null,
    el("h4", { text: L("Paarungsnachweis", "Подтверждение спаривания") }),
    row(
      L("Art", "Способ"),
      MATING()[m.type] ?? L("nicht eingetragen", "не указан"),
    ),
    row(L("Datum", "Дата"), fmt(m.date)),
    row(L("Ort", "Место"), m.place),
    row(
      L("Belegstelle / Besamungsstelle", "Случной пункт / пункт осеменения"),
      m.station,
    ),
    row(L("Vatervolk / Drohnenherkunft", "Отцовская семья / трутни"), m.sire),
    row(L("Drohnenvölker", "Трутневые семьи"), m.drones),
    row(L("Bescheinigung Nr.", "Справка №"), m.proof),
    row(L("Angabe bestätigt von", "Подтвердил"), m.witness),
    row(
      L("Eilage", "Яйцекладка"),
      laying
        ? L(
            "festgestellt (eigene Beobachtung)",
            "отмечена (собственное наблюдение)",
          )
        : L("nicht vermerkt", "не отмечена"),
    ),
    row(L("Bemerkung", "Примечание"), m.note),
    el("h4", { text: L("Körung und Anerkennung", "Оценка и признание") }),
    ...(q.koer?.length
      ? q.koer.map((e) =>
          row(
            `${fmt(e.date)} · ${K[e.kind][0]}`,
            [
              K[e.kind][1][e.result],
              e.body,
              e.ref && `${L("Az. ", "№ ")}${e.ref}`,
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        )
      : [el("p", { text: L("Keine Einträge.", "Записей нет.") })]),
    el("h4", { text: L("Leistungsprüfung", "Оценка продуктивности") }),
    ...(T.length
      ? T.flatMap((x) => testRows(x))
      : [
          el("p", {
            text: L("Keine Prüfung eingetragen.", "Оценка не внесена."),
          }),
        ]),
    el("p", { class: "notice", text: DISCLAIMER() }),
  );

  const legacyC = !q.card && legacyCard(ctx.extra, key);
  const legacyM = !q.mating && legacyMating(ctx.extra, key);

  // Schritt 1: Stammdaten.
  const c = { ...(q.card ?? legacyC ?? {}) };
  const fc = {
    name: input(c.name, "text", 120),
    nr: input(c.nr, "text", 60),
    year: el("input", {
      type: "number",
      min: 1900,
      max: 2100,
      value: c.year ?? "",
    }),
    color: select(COLORS(), c.color),
    race: input(c.race, "text", 80),
    line: input(c.line, "text", 120),
    breeder: input(c.breeder, "text", 120),
    note: el("textarea", { rows: 2, maxLength: 2000, value: c.note ?? "" }),
  };
  fc.year.addEventListener("change", () => {
    const y = Number(fc.year.value);
    if (!fc.color.value && Number.isInteger(y)) fc.color.value = yearColor(y);
  });
  const s1 = step(
    L("1 · Stammdaten", "1 · Основные данные"),
    false,
    legacyC
      ? el("p", {
          class: "notice",
          text: L(
            "Vorbelegt aus dem Zuchtbuch. Erst Speichern übernimmt die Angaben.",
            "Заполнено из племенной книги. Данные сохраняются только кнопкой «Сохранить».",
          ),
        })
      : null,
    el(
      "div",
      { class: "row" },
      field(L("Name", "Имя"), fc.name),
      field(L("Nummer", "Номер"), fc.nr),
      field(L("Jahrgang", "Год"), fc.year),
      field(L("Farbe", "Цвет"), fc.color),
      field(L("Rasse", "Порода"), fc.race),
      field(L("Linie", "Линия"), fc.line),
      field(L("Züchter", "Селекционер"), fc.breeder),
    ),
    field(L("Bemerkung", "Примечание"), fc.note),
    button(
      L("Stammdaten speichern", "Сохранить данные"),
      commit(
        `${label}: ${L("Stammdaten gespeichert", "основные данные сохранены")}`,
        (N) => {
          const y = fc.year.value === "" ? undefined : Number(fc.year.value);
          const card = {
            name: fc.name.value.trim(),
            nr: fc.nr.value.trim(),
            year: y,
            color: fc.color.value,
            race: fc.race.value.trim(),
            line: fc.line.value.trim(),
            breeder: fc.breeder.value.trim(),
            note: fc.note.value.trim(),
          };
          (N.queens[key] ??= {}).card = card;
        },
      ),
      "primary",
    ),
  );

  // Schritt 2: Paarung.
  const mm = { ...(q.mating ?? legacyM ?? {}) };
  const fm = {
    type: select(MATING(), mm.type),
    date: el("input", { type: "date", value: mm.date ?? "" }),
    place: input(mm.place),
    station: input(mm.station),
    sire: input(mm.sire, "text", 300),
    drones: input(mm.drones),
    proof: input(mm.proof, "text", 120),
    witness: input(mm.witness, "text", 120),
    note: el("textarea", { rows: 2, maxLength: 2000, value: mm.note ?? "" }),
  };
  const s2 = step(
    L("2 · Paarung", "2 · Спаривание"),
    !!q.card && !q.mating,
    legacyM
      ? el("p", {
          class: "notice",
          text: L(
            "Vorbelegt aus dem Zuchtbuch. Erst Speichern übernimmt die Angaben.",
            "Заполнено из племенной книги. Данные сохраняются только кнопкой «Сохранить».",
          ),
        })
      : null,
    el(
      "div",
      { class: "row" },
      field(L("Art", "Способ"), fm.type),
      field(L("Datum", "Дата"), fm.date),
      field(L("Ort", "Место"), fm.place),
      field(L("Belegstelle", "Случной пункт"), fm.station),
      field(L("Vatervolk", "Отцовская семья"), fm.sire),
      field(L("Drohnenvölker", "Трутневые семьи"), fm.drones),
      field(L("Bescheinigung Nr.", "Справка №"), fm.proof),
      field(L("Bestätigt von", "Подтвердил"), fm.witness),
    ),
    field(L("Bemerkung", "Примечание"), fm.note),
    el("p", {
      class: "notice",
      text: L(
        "Nummer und Aussteller einer Belegstellenbescheinigung nur aus dem Original übertragen.",
        "Номер и выдавшую справку организацию переносите только с оригинала.",
      ),
    }),
    button(
      L("Paarung speichern", "Сохранить спаривание"),
      commit(
        `${label}: ${L("Paarung gespeichert", "спаривание сохранено")}`,
        (N) => {
          const out = { type: fm.type.value, date: fm.date.value };
          for (const f of Object.keys(MATING_TEXT)) out[f] = fm[f].value.trim();
          (N.queens[key] ??= {}).mating = out;
        },
      ),
      "primary",
    ),
  );

  // Schritt 3: Körung und Anerkennung.
  const fk = {
    kind: select(
      Object.fromEntries(Object.entries(K).map(([k, v]) => [k, v[0]])),
      "koerung",
      false,
    ),
    date: el("input", { type: "date", value: today }),
    body: input(""),
    ref: input("", "text", 120),
    note: input("", "text", 2000),
  };
  fk.result = select(K.koerung[1], "offen", false);
  fk.kind.addEventListener("change", () => {
    fk.result.replaceChildren(
      ...Object.entries(K[fk.kind.value]?.[1] ?? {}).map(([v, x]) =>
        el("option", { value: v, text: x }),
      ),
    );
    fk.result.value = "offen";
  });
  const s3 = step(
    `${L("3 · Körung und Anerkennung", "3 · Оценка и признание")} (${q.koer?.length ?? 0})`,
    false,
    el("p", {
      class: "notice",
      text: L(
        "Nur übertragen, was ein Bescheid oder Körschein enthält. Die App stellt nichts aus und erkennt nichts an.",
        "Переносите только то, что указано в решении или свидетельстве. Приложение ничего не выдаёт и не признаёт.",
      ),
    }),
    ...(q.koer ?? []).map((e, i) =>
      el(
        "div",
        { class: "row" },
        el("span", { text: `${fmt(e.date)} · ${K[e.kind][0]}` }),
        el("strong", {
          text: [K[e.kind][1][e.result], e.body, e.ref]
            .filter(Boolean)
            .join(" · "),
        }),
        button(
          L("Löschen", "Удалить"),
          commit(
            `${label}: ${L("Registereintrag gelöscht", "запись удалена")}`,
            (N) => void N.queens[key].koer.splice(i, 1),
          ),
        ),
      ),
    ),
    el(
      "div",
      { class: "row" },
      field(L("Art", "Вид"), fk.kind),
      field(L("Datum", "Дата"), fk.date),
      field(L("Ergebnis", "Результат"), fk.result),
      field(L("Stelle", "Организация"), fk.body),
      field(L("Aktenzeichen", "Номер дела"), fk.ref),
      field(L("Notiz", "Заметка"), fk.note),
    ),
    button(
      L("Eintrag hinzufügen", "Добавить запись"),
      commit(`${label}: ${L("Registereintrag", "запись реестра")}`, (N) => {
        const e = {
          id: uid("k"),
          date: fk.date.value,
          kind: fk.kind.value,
          result: fk.result.value,
          body: fk.body.value.trim(),
          ref: fk.ref.value.trim(),
          note: fk.note.value.trim(),
        };
        strip(e);
        ((N.queens[key] ??= {}).koer ??= []).push(e);
      }),
      "primary",
    ),
  );

  // Schritt 4: Leistungsprüfung (ein Prüfjahr je Schritt).
  const s4 = testStep();

  const editors = [s1, s2, s3, s4];
  root.append(
    el(
      "section",
      { class: "hero" },
      el("h3", { text: `${L("Zuchtkarte", "Племенная карта")} · ${label}` }),
      el("p", { class: "notice", text: DISCLAIMER() }),
      el(
        "div",
        { class: "row" },
        button(L("Drucken", "Печать"), printAll(sheet, editors), "primary"),
        button(L("Übersicht", "Обзор"), () => go(0, 0)),
      ),
    ),
    msg,
    sheet,
    ...editors,
  );
  return;

  function testRows(x) {
    const sum = testSummary(x);
    const stand = R.stands.find((y) => y.id === x.stand);
    const out = [
      row(
        `${L("Prüfjahr ", "Год оценки ")}${x.year}`,
        [
          stand?.name,
          stand?.place,
          x.start && `${fmt(x.start)}–${fmt(x.end) || "…"}`,
        ]
          .filter(Boolean)
          .join(" · ") || L("ohne Prüfstand", "без пункта оценки"),
      ),
    ];
    for (const tr of traitOrder)
      for (const [mk, v] of Object.entries(sum.values[tr] ?? {})) {
        const [mn, unit] = t[tr].methods[mk];
        out.push(
          row(
            `${t[tr].name} · ${mn}`,
            `${v.value}${unit ? ` ${unit}` : ""} (n=${v.n})`,
          ),
        );
      }
    if (sum.missing.length)
      out.push(
        el("p", {
          class: "notice",
          text: `${L("Prüfpunkte · D.I.B. Carnica 2024 · offen: ", "Проверка · D.I.B. Carnica 2024: ")}${sum.missing.join("; ")}`,
        }),
      );
    return out.filter(Boolean);
  }

  function testStep() {
    const years = [...new Set([thisYear, ...T.map((x) => x.year)])].sort(
      (a, b) => b - a,
    );
    const wrap = el("div");
    const pick = el(
      "select",
      {},
      ...years.map((y) => el("option", { value: String(y), text: String(y) })),
    );
    const d = step(
      L("4 · Leistungsprüfung", "4 · Оценка продуктивности"),
      !!q.card && !!q.mating,
      ctx.present
        ? step(
            L("Prüfrichtlinien", "Правила оценки"),
            false,
            el("p", { class: "notice", text: SOURCE() }),
          )
        : el("p", { class: "notice", text: SOURCE() }),
      field(L("Prüfjahr", "Год оценки"), pick),
      wrap,
    );
    const draw = () => wrap.replaceChildren(...yearEditor(Number(pick.value)));
    pick.addEventListener("change", draw);
    draw();
    return d;
  }

  function yearEditor(y) {
    const test = T.find((x) => x.year === y);
    const ti = T.indexOf(test);
    const out = [];
    const ensure = (N) => {
      const Q = (N.queens[key] ??= {});
      const list = (Q.tests ??= []);
      let x = list.find((z) => z.year === y);
      if (!x) list.push((x = { id: uid("t"), year: y, raw: [] }));
      x.raw ??= [];
      return x;
    };
    // Prüfstand und Zeitraum.
    const stand = select(
      Object.fromEntries(R.stands.map((s) => [s.id, s.name])),
      test?.stand,
    );
    const start = el("input", { type: "date", value: test?.start ?? "" });
    const end = el("input", { type: "date", value: test?.end ?? "" });
    const note = input(test?.note ?? "", "text", 2000);
    out.push(
      el(
        "div",
        { class: "row" },
        field(L("Prüfstand", "Пункт оценки"), stand),
        field(L("Beginn", "Начало"), start),
        field(L("Ende", "Конец"), end),
        field(L("Notiz", "Заметка"), note),
      ),
      R.stands.length
        ? null
        : el("p", {
            class: "notice",
            text: L(
              "Prüfstände in der Übersicht anlegen.",
              "Пункты оценки добавляются в обзоре.",
            ),
          }),
      button(
        L("Prüfung speichern", "Сохранить оценку"),
        commit(`${label}: ${L("Leistungsprüfung ", "оценка ")}${y}`, (N) => {
          const x = ensure(N);
          Object.assign(x, {
            stand: stand.value,
            start: start.value,
            end: end.value,
            note: note.value.trim(),
          });
          strip(x);
        }),
      ),
    );
    if (ctx.present) {
      const setup = out.splice(0);
      out.push(
        step(L("Prüfstand und Zeitraum", "Пункт и сроки"), false, ...setup),
      );
    }
    // Rohwerte.
    const raw = test?.raw ?? [];
    if (raw.length) {
      const sorted = raw
        .map((r, i) => [r, i])
        .sort((a, b) => a[0].d.localeCompare(b[0].d));
      out.push(
        el(
          "details",
          {},
          el("summary", {
            text: `${L("Rohwerte", "Исходные значения")} (${raw.length})`,
          }),
          ...sorted.map(([r, i]) => {
            const [mn, unit] = t[r.trait].methods[r.method];
            return el(
              "div",
              { class: "row" },
              el("span", { text: `${fmt(r.d)} · ${t[r.trait].name}` }),
              el("strong", { text: `${r.value}${unit ? ` ${unit}` : ""}` }),
              el("small", { text: [mn, r.note].filter(Boolean).join(" · ") }),
              button(
                L("Löschen", "Удалить"),
                commit(
                  `${label}: ${L("Rohwert gelöscht", "значение удалено")}`,
                  (N) => void N.queens[key].tests[ti].raw.splice(i, 1),
                ),
              ),
            );
          }),
        ),
      );
      if (ctx.present)
        out.push(step(L("Auswertung", "Результаты"), false, ...testRows(test)));
      else out.push(...testRows(test));
    }
    const trait = el(
      "select",
      {},
      ...traitOrder.map((k) => el("option", { value: k, text: t[k].name })),
    );
    const method = el("select");
    const fill = () =>
      method.replaceChildren(
        ...Object.entries(t[trait.value]?.methods ?? {}).map(([k, v]) =>
          el("option", { value: k, text: v[0] }),
        ),
      );
    trait.addEventListener("change", fill);
    fill();
    const value = el("input", {
      type: "number",
      step: "any",
      inputMode: "decimal",
    });
    const when = el("input", {
      type: "date",
      value: Number(today.slice(0, 4)) === y ? today : `${y}-07-15`,
    });
    const rnote = input("", "text", 500);
    out.push(
      el(
        "div",
        { class: "row" },
        field(L("Merkmal", "Признак"), trait),
        field(L("Methode", "Метод"), method),
        field(L("Wert", "Значение"), value),
        field(L("Datum", "Дата"), when),
        field(L("Notiz", "Заметка"), rnote),
      ),
      button(
        L("Rohwert hinzufügen", "Добавить значение"),
        commit(`${label}: ${L("Rohwert ", "значение ")}${y}`, (N) => {
          if (String(value.value).trim() === "")
            throw new Error(L("Wert fehlt.", "Нет значения."));
          const r = {
            id: uid("r"),
            d: when.value,
            trait: trait.value,
            method: method.value || Object.keys(t[trait.value].methods)[0],
            value: Number(String(value.value).replace(",", ".")),
            note: rnote.value.trim(),
          };
          strip(r);
          ensure(N).raw.push(r);
        }),
        "primary",
      ),
    );
    if (ctx.present) {
      const [row, save] = out.splice(-2);
      const [feature, methodField, ...rest] = row.children;
      const start = el("div", { class: "measureStep" }, feature, methodField);
      const next = button(
        L("Weiter", "Далее"),
        () => {
          start.hidden = true;
          entry.hidden = false;
          change.textContent =
            t[trait.value].name +
            " · " +
            method.selectedOptions[0].textContent +
            " ›";
          value.focus();
        },
        "primary",
      );
      const change = button("", () => {
        entry.hidden = true;
        start.hidden = false;
        trait.focus();
      });
      const entry = el(
        "div",
        { class: "measureStep", hidden: true },
        change,
        ...rest,
        save,
      );
      start.append(next);
      trait.addEventListener("change", () => {
        value.value = "";
      });
      method.addEventListener("change", () => {
        value.value = "";
      });
      out.push(start, entry);
    }
    const old = legacyRaw(ctx.extra, key, y);
    if (old.length && !raw.some((r) => r.note === old[0].note))
      out.push(
        button(
          `${L("Alte Prüfwerte übernehmen", "Перенести старые оценки")} (${old.length})`,
          commit(
            `${label}: ${L("Prüfwerte aus Zuchtbuch übernommen", "оценки перенесены из племенной книги")}`,
            (N) => void ensure(N).raw.push(...old),
          ),
        ),
      );
    if (test)
      out.push(
        button(
          `${L("Prüfjahr löschen", "Удалить год оценки")} ${y}`,
          commit(
            `${label}: ${L("Leistungsprüfung gelöscht ", "оценка удалена ")}${y}`,
            (N) => void N.queens[key].tests.splice(ti, 1),
          ),
        ),
      );
    return out.filter(Boolean);
  }

  function overview() {
    const K = KOER();
    // Königin wählen.
    const live = series.filter((x) => x && !x.archived);
    const qs = live.flatMap((x) =>
      Array.from({ length: x.count || 0 }, (_, i) => `${x.id}-${i + 1}`),
    );
    for (const k of Object.keys(R.queens))
      if (parseKey(k)?.id !== undefined && !qs.includes(k)) qs.push(k);
    for (const m of ctx.mothers || []) qs.push("m:" + m);
    const pick = el(
      "select",
      {},
      ...qs.map((k) =>
        el("option", {
          value: k,
          text: `${R.queens[k] ? "● " : ""}${queenName(k, series, R.queens[k])}`,
        }),
      ),
    );
    const s1 = step(
      L("1 · Königin wählen", "1 · Выбрать матку"),
      true,
      qs.length
        ? el(
            "div",
            { class: "row" },
            field(L("Königin", "Матка"), pick),
            button(
              L("Zuchtkarte öffnen", "Открыть карту"),
              () => {
                const p = parseKey(pick.value);
                if (p?.id !== undefined) go(p.id, p.num);
                else if (p?.m) go(0, -1 - ctx.mothers.indexOf(p.m));
              },
              "primary",
            ),
          )
        : el("p", {
            text: L(
              "Noch keine Königinnen in Serien.",
              "В сериях ещё нет маток.",
            ),
          }),
    );

    // Jahresbericht.
    const years = new Set([
      thisYear,
      ...series.map((s) => Number(s.start?.slice(0, 4))).filter(Boolean),
    ]);
    for (const q of Object.values(R.queens)) {
      for (const x of q.tests ?? []) years.add(x.year);
      for (const e of q.koer ?? []) years.add(Number(e.date.slice(0, 4)));
      if (q.mating?.date) years.add(Number(q.mating.date.slice(0, 4)));
    }
    const ys = [...years].sort((a, b) => b - a);
    const ypick = el(
      "select",
      {},
      ...ys.map((y) => el("option", { value: String(y), text: String(y) })),
    );
    const rep = el("div");
    const drawYear = () => {
      const y = Number(ypick.value);
      const rows = yearReport({ records: R }, series, y);
      const annual = series.filter((s) => Number(s.start?.slice(0, 4)) === y);
      const sum = (k) => annual.reduce((total, x) => total + (x[k] || 0), 0);
      rep.replaceChildren(
        el("h4", { text: L("Aufzucht", "Вывод") + " · " + y }),
        row(L("Serien", "Серии"), String(annual.length)),
        row(L("Näpfchen", "Мисочки"), String(sum("n"))),
        row(L("Annahme bestätigt", "Принято"), String(sum("accepted"))),
        row(L("Geschlüpft", "Вышло"), String(sum("count"))),
        ...(rows.length
          ? rows
              .flatMap((r) => [
                el("h4", { text: r.label }),
                r.mating
                  ? row(
                      L("Paarung", "Спаривание"),
                      [
                        MATING()[r.mating.type],
                        r.mating.station || r.mating.place,
                        fmt(r.mating.date),
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    )
                  : null,
                ...r.koer.map((e) =>
                  row(
                    `${fmt(e.date)} · ${KOER()[e.kind][0]}`,
                    KOER()[e.kind][1][e.result],
                  ),
                ),
                ...(r.test ? testRows(r.test) : []),
              ])
              .filter(Boolean)
          : [
              el("p", {
                text: L(
                  "Für dieses Jahr gibt es keine Einträge.",
                  "За этот год записей нет.",
                ),
              }),
            ]),
      );
    };
    ypick.addEventListener("change", drawYear);
    drawYear();
    const s2 = step(
      L("2 · Jahresbericht", "2 · Годовой отчёт"),
      false,
      field(L("Jahr", "Год"), ypick),
      rep,
    );

    // Register.
    const reg = registerRows({ records: R }, series);
    const s3 = step(
      `${L("3 · Register Körung und Anerkennung", "3 · Реестр оценки и признания")} (${reg.length})`,
      false,
      el("p", {
        class: "notice",
        text: L(
          "Eigene Liste übertragener Bescheide. Kein amtliches Register.",
          "Собственный список перенесённых решений. Не официальный реестр.",
        ),
      }),
      ...(reg.length
        ? reg.map((e) =>
            row(
              `${fmt(e.date)} · ${e.label}`,
              [K[e.kind][0], K[e.kind][1][e.result], e.body, e.ref]
                .filter(Boolean)
                .join(" · "),
            ),
          )
        : [el("p", { text: L("Keine Einträge.", "Записей нет.") })]),
    );

    // Prüfstände.
    const used = new Set(
      Object.values(R.queens).flatMap((q) =>
        (q.tests ?? []).map((x) => x.stand),
      ),
    );
    const fs = {
      name: input("", "text", 120),
      place: input(""),
      operator: input("", "text", 120),
      note: input("", "text", 1000),
    };
    const s4 = step(
      `${L("4 · Prüfstände", "4 · Пункты оценки")} (${R.stands.length})`,
      false,
      ...R.stands.map((st, i) =>
        el(
          "div",
          { class: "row" },
          el("span", { text: st.name }),
          el("strong", {
            text: [st.place, st.operator].filter(Boolean).join(" · "),
          }),
          used.has(st.id)
            ? el("small", { text: L("in Verwendung", "используется") })
            : button(
                L("Löschen", "Удалить"),
                commit(
                  `${L("Prüfstand gelöscht: ", "пункт оценки удалён: ")}${st.name}`,
                  (N) => void N.stands.splice(i, 1),
                ),
              ),
        ),
      ),
      el(
        "div",
        { class: "row" },
        field(L("Name", "Название"), fs.name),
        field(L("Ort", "Место"), fs.place),
        field(L("Betreuer", "Ответственный"), fs.operator),
        field(L("Notiz", "Заметка"), fs.note),
      ),
      button(
        L("Prüfstand anlegen", "Добавить пункт"),
        commit(
          `${L("Prüfstand angelegt: ", "пункт оценки добавлен: ")}${fs.name.value}`,
          (N) => {
            if (!fs.name.value.trim())
              throw new Error(L("Name fehlt.", "Нет названия."));
            N.stands.push(
              strip({
                id: uid("s"),
                name: fs.name.value.trim(),
                place: fs.place.value.trim(),
                operator: fs.operator.value.trim(),
                note: fs.note.value.trim(),
              }),
            );
          },
        ),
        "primary",
      ),
    );

    const editors = [s1, s4];
    root.append(
      el(
        "section",
        { class: "hero" },
        el("h3", { text: L("Zuchtnachweise", "Племенные записи") }),
        el("p", { class: "notice", text: DISCLAIMER() }),
        el(
          "div",
          { class: "row" },
          button(
            L("Bericht drucken", "Печать отчёта"),
            () => {
              s3.open = true;
              printAll(s2, editors)();
            },
            "primary",
          ),
        ),
      ),
      msg,
      s1,
      s2,
      s3,
      s4,
    );
  }
}
