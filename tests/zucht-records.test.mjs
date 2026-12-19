import test from "node:test";
import assert from "node:assert/strict";
import {
  records,
  validateRecords,
  testSummary,
  yearReport,
  registerRows,
  legacyRaw,
  yearColor,
} from "../public/zucht/records.js";

// Minimaler DOM-Ersatz: createElement, Text, Listener, Suche. Kein innerHTML.
class Node {
  constructor(tag) {
    this.tagName = tag?.toUpperCase();
    this.children = [];
    this.listeners = {};
    this.parentNode = null;
    this._text = "";
  }
  append(...kids) {
    for (const k of kids) {
      if (!(k instanceof Node)) throw new Error("Nur Knoten erlaubt");
      k.parentNode = this;
      this.children.push(k);
    }
  }
  replaceChildren(...kids) {
    this.children = [];
    this.append(...kids);
  }
  get value() {
    if (this._value !== undefined || this.tagName !== "SELECT")
      return this._value ?? "";
    const o = this.children.find((c) => c.selected) || this.children[0];
    return o ? o.value : "";
  }
  set value(v) {
    this._value = v;
  }
  set innerHTML(v) {
    throw new Error("innerHTML darf nicht verwendet werden");
  }
  set textContent(v) {
    this.children = [];
    this._text = String(v);
  }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent).join("");
  }
  addEventListener(ev, fn) {
    (this.listeners[ev] ||= []).push(fn);
  }
  fire(ev) {
    for (const fn of this.listeners[ev] || []) fn({ target: this });
  }
  all(pred, out = []) {
    for (const c of this.children) {
      if (pred(c)) out.push(c);
      c.all?.(pred, out);
    }
    return out;
  }
}
const doc = {
  createElement: (t) => new Node(t),
  createTextNode: (t) => {
    const n = new Node();
    n._text = t;
    return n;
  },
};
const tree = () => {
  const r = new Node("div");
  r.ownerDocument = doc;
  return r;
};
const btn = (root, text) =>
  root.all((n) => n.tagName === "BUTTON" && n.textContent.startsWith(text))[0];
const byTag = (root, tag) => root.all((n) => n.tagName === tag);
const summary = (root, text) =>
  root.all(
    (n) =>
      n.tagName === "DETAILS" && n.children[0]?.textContent.startsWith(text),
  )[0];
const inputsOf = (node) =>
  node.all((n) => /^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName));

const series = [
  { id: 1, m: "M12", count: 4, dates: [] },
  { id: 2, m: "<b>X</b>", count: 2, dates: [], archived: true },
];
const boxes = [null, { id: 1, num: 1 }, null];

const sample = () => ({
  records: {
    v: 1,
    stands: [{ id: "s1", name: "Prüfstand Nord", place: "Hof" }],
    queens: {
      "1-1": {
        card: {
          name: "Lisa",
          nr: "A-1",
          year: 2026,
          color: "weiss",
          race: "Carnica",
        },
        mating: {
          type: "beleg",
          date: "2026-06-12",
          station: "Insel",
          proof: "B-77",
        },
        koer: [
          {
            id: "k1",
            date: "2026-09-01",
            kind: "koerung",
            result: "rassetypisch",
            body: "LV",
          },
        ],
        tests: [
          {
            id: "t1",
            year: 2026,
            stand: "s1",
            start: "2026-04-01",
            end: "2027-03-31",
            raw: [
              {
                id: "r1",
                d: "2026-05-01",
                trait: "sanft",
                method: "note",
                value: 4,
              },
              {
                id: "r2",
                d: "2026-06-01",
                trait: "sanft",
                method: "note",
                value: 3.5,
              },
              {
                id: "r3",
                d: "2026-05-15",
                trait: "schwarm",
                method: "note",
                value: 4,
              },
              {
                id: "r4",
                d: "2026-06-15",
                trait: "schwarm",
                method: "note",
                value: 2.5,
              },
              {
                id: "r5",
                d: "2026-06-20",
                trait: "honig",
                method: "ertrag",
                value: 12.5,
              },
              {
                id: "r6",
                d: "2026-07-20",
                trait: "honig",
                method: "ertrag",
                value: 8,
              },
              {
                id: "r7",
                d: "2026-07-10",
                trait: "varroa",
                method: "puder",
                value: 1.2,
              },
              {
                id: "r8",
                d: "2027-03-20",
                trait: "hyg",
                method: "nadeltest",
                value: 92,
              },
            ],
          },
        ],
      },
      "m:M12": { mating: { type: "stand" } },
    },
  },
});

function app(extra, id = 1, num = 1, more = {}) {
  const root = tree();
  const log = [];
  const nav = [];
  const ctx = {
    series,
    boxes,
    laying: new Set(["1-1"]),
    extra,
    today: "2026-08-01",
    ru: false,
    origin: (k) => ({
      mother: { key: "1-3", text: "<script>alert(1)</script>" },
      sire: { key: "", text: "Drohnen Insel" },
    }),
    go: (...a) => nav.push(a),
    save: (e) => {
      log.push(e);
      records(root, ctx, id, num);
    },
    ...more,
  };
  records(root, ctx, id, num);
  return { root, ctx, log, nav };
}

test("gültige Daten und fehlende Daten werden angenommen", () => {
  assert.equal(validateRecords({}, series, boxes), true);
  assert.equal(validateRecords(sample(), series, boxes), true);
  assert.equal(validateRecords({ records: { v: 1, queens: {} } }), true);
});

test("strikte Prüfung lehnt fehlerhafte Daten ab", () => {
  const bad = [
    (r) => (r.v = 2),
    (r) => (r.extra = 1),
    (r) => (r.queens["1-9"] = {}),
    (r) => (r.queens["x"] = {}),
    (r) => (r.queens["1-1"].foo = 1),
    (r) => (r.queens["1-1"].card.year = 2026.5),
    (r) => (r.queens["1-1"].card.color = "lila"),
    (r) => (r.queens["1-1"].card.name = "a\u0000b"),
    (r) => (r.queens["1-1"].card.note = "x".repeat(2001)),
    (r) => (r.queens["1-2"] = { card: { nr: "a-1" } }),
    (r) => (r.queens["1-1"].mating.date = "2026-02-30"),
    (r) => (r.queens["1-1"].mating.type = "wild"),
    (r) => (r.queens["1-1"].koer[0].result = "positiv"),
    (r) => (r.queens["1-1"].koer[0].kind = "amtlich"),
    (r) => r.queens["1-1"].koer.push({ ...r.queens["1-1"].koer[0] }),
    (r) => (r.queens["1-1"].tests[0].stand = "nix"),
    (r) => (r.queens["1-1"].tests[0].end = "2026-01-01"),
    (r) => r.queens["1-1"].tests.push({ id: "t2", year: 2026, raw: [] }),
    (r) => delete r.queens["1-1"].tests[0].year,
    (r) => (r.queens["1-1"].tests[0].raw[0].value = 5),
    (r) => (r.queens["1-1"].tests[0].raw[0].value = 3.05),
    (r) => (r.queens["1-1"].tests[0].raw[0].value = "4"),
    (r) => (r.queens["1-1"].tests[0].raw[0].method = "nadeltest"),
    (r) => (r.queens["1-1"].tests[0].raw[0].trait = "toString"),
    (r) => (r.queens["1-1"].tests[0].raw[0].d = "2028-05-01"),
    (r) => (r.queens["1-1"].tests[0].raw[0].d = "2026-03-01"),
    (r) => (r.queens["1-1"].tests[0].raw[0].id = "a b"),
    (r) => (r.stands[0].name = " "),
    (r) => r.stands.push({ id: "s1", name: "doppelt" }),
  ];
  bad.forEach((mut, i) => {
    const x = sample();
    mut(x.records);
    assert.throws(
      () => validateRecords(x, series, boxes),
      /Zuchtnachweise ungültig/,
      `Fall ${i}`,
    );
  });
  const proto = JSON.parse('{"records":{"v":1,"queens":{"__proto__":{}}}}');
  assert.throws(() => validateRecords(proto, series, boxes));
  assert.throws(() => validateRecords(sample(), series, "x"));
});

test("Auswertung: Mittel, ungünstigster Schwarmwert, Summe Honig, fehlende DIB-Prüfpunkte", () => {
  const s = testSummary(sample().records.queens["1-1"].tests[0]);
  assert.deepEqual(s.values.sanft.note, { n: 2, value: 3.75 });
  assert.deepEqual(s.values.schwarm.note, { n: 2, value: 2.5 });
  assert.deepEqual(s.values.honig.ertrag, { n: 2, value: 20.5 });
  assert.equal(s.missing.length, 2);
  assert.match(s.missing[0], /Wabensitz/);
  assert.match(s.missing[1], /Milbenfall/);
  assert.equal(testSummary({ raw: [] }).missing.length, 6);
  assert.equal(yearColor(2026), "weiss");
  assert.equal(yearColor(2025), "blau");
});

test("Jahresbericht und Register nach Jahr", () => {
  const x = sample();
  const r26 = yearReport(x, series, 2026);
  assert.equal(r26.length, 1);
  assert.equal(r26[0].stand.name, "Prüfstand Nord");
  assert.equal(r26[0].koer.length, 1);
  assert.match(r26[0].label, /Serie 1 · Tochter 1 von M12 \(Nr\. A-1 · Lisa\)/);
  assert.deepEqual(yearReport(x, series, 2025), []);
  const reg = registerRows(x, series);
  assert.equal(reg[0].result, "rassetypisch");
});

test("Zuchtkarte: Hinweis statt Anerkennung, Text sicher, Eilage und Herkunft", () => {
  const { root, nav } = app(sample());
  const text = root.textContent;
  assert.match(text, /Kein amtlicher Nachweis/);
  assert.doesNotMatch(
    text.replace(/Kein amtlicher Nachweis|Kein amtliches Register/g, ""),
    /amtlich|offiziell anerkannt|zertifiziert/i,
  );
  assert.match(text, /<script>alert\(1\)<\/script>/); // als Text, nicht als Markup
  assert.match(text, /festgestellt \(eigene Beobachtung\)/);
  assert.match(text, /rassetypisch \(Abschrift\)/);
  assert.match(text, /Platz 2/);
  assert.match(text, /Prüfpunkte · D.I.B. Carnica 2024/);
  assert.equal(byTag(root, "FORM").length, 0);
  assert.ok(byTag(root, "BUTTON").every((b) => b.type === "button"));
  btn(root, "Mutter öffnen").fire("click");
  btn(root, "Übersicht").fire("click");
  assert.deepEqual(nav, [
    [1, 3],
    [0, 0],
  ]);
});

test("Stammdaten und Rohwert speichern, ungültiger Wert bleibt ungespeichert", () => {
  const extra = {};
  const { root, log, ctx } = app(extra, 1, 2);
  const step1 = summary(root, "1 · Stammdaten");
  const [name, nr, year] = inputsOf(step1);
  name.value = "<i>Erna</i>";
  nr.value = "B-2";
  year.value = "2026";
  year.fire("change");
  btn(root, "Stammdaten speichern").fire("click");
  assert.equal(log.length, 1);
  assert.deepEqual(ctx.extra.records.queens["1-2"].card, {
    name: "<i>Erna</i>",
    nr: "B-2",
    year: 2026,
    color: "weiss",
  });
  assert.match(root.textContent, /<i>Erna<\/i>/);

  const step4 = summary(root, "4 · Leistungsprüfung");
  const [, , , , , trait, method, value, when] = inputsOf(step4);
  trait.value = "sanft";
  trait.fire("change");
  value.value = "7";
  btn(root, "Rohwert hinzufügen").fire("click");
  assert.equal(log.length, 1);
  assert.match(root.textContent, /Zahl 1–4/);

  value.value = "3,5";
  when.value = "2026-07-01";
  btn(root, "Rohwert hinzufügen").fire("click");
  assert.equal(log.length, 2);
  const t = ctx.extra.records.queens["1-2"].tests[0];
  assert.equal(t.year, 2026);
  assert.equal(t.raw[0].value, 3.5);
  assert.equal(t.raw[0].method, "note");
  validateRecords(ctx.extra, series, boxes);
});

test("Körung eintragen und Prüfstand anlegen", () => {
  const extra = {};
  const q = app(extra, 1, 3);
  const step3 = summary(q.root, "3 · Körung");
  const [kind, , result] = inputsOf(step3);
  kind.value = "anerkennung";
  kind.fire("change");
  result.value = "positiv";
  btn(q.root, "Eintrag hinzufügen").fire("click");
  assert.equal(extra.records.queens["1-3"].koer[0].result, "positiv");
  assert.match(q.root.textContent, /Bescheid positiv \(Abschrift\)/);

  const o = app(extra, 0, 0);
  btn(o.root, "Prüfstand anlegen").fire("click");
  assert.match(o.root.textContent, /Name fehlt/);
  const [name, place] = inputsOf(summary(o.root, "4 · Prüfstände"));
  name.value = "Stand <Süd>";
  place.value = "Feld";
  btn(o.root, "Prüfstand anlegen").fire("click");
  assert.equal(extra.records.stands[0].name, "Stand <Süd>");
  btn(o.root, "Löschen").fire("click");
  assert.equal(extra.records.stands.length, 0);
});

test("Übersicht: Königin wählen, Jahresbericht, Druck öffnet Bericht", () => {
  const x = sample();
  const { root, nav } = app(x, 0, 0);
  assert.match(root.textContent, /Register Körung und Anerkennung \(1\)/);
  assert.match(root.textContent, /Kein amtliches Register/);
  const pick = inputsOf(summary(root, "1 · Königin"))[0];
  pick.value = "1-4";
  btn(root, "Zuchtkarte öffnen").fire("click");
  assert.deepEqual(nav, [[1, 4]]);
  const rep = summary(root, "2 · Jahresbericht");
  assert.match(rep.textContent, /Sanftmut · Note 1–4 \(4 = beste\)3\.75/);
  const ys = inputsOf(rep)[0];
  ys.value = "2027";
  ys.fire("change");
  assert.match(rep.textContent, /keine Einträge/);
  // Archivierte Serie nicht wählbar.
  assert.doesNotMatch(pick.textContent, /Serie 2/);

  let during;
  globalThis.print = () => (during = summary(root, "1 · Königin").hidden);
  btn(root, "Bericht drucken").fire("click");
  delete globalThis.print;
  assert.equal(during, true);
  assert.equal(rep.open, true);
  assert.equal(summary(root, "1 · Königin").hidden, false);
});

test("Altdaten aus dem Zuchtbuch: Vorbelegung und Übernahme, Zuchtbuch bleibt unverändert", () => {
  const pedigree = {
    v: 1,
    queens: {
      "1-1": {
        stamm: { name: "Alt", year: 2026, color: "weiss", zb: "Z1" },
        mating: { type: "ki", date: "2026-06-01", sireText: "Vater" },
        perf: [
          { d: "2026-06-01", sanft: 3, honig: 10, varroa: 2, hyg: 150 },
          { d: "2025-06-01", sanft: 2 },
        ],
      },
    },
  };
  const before = JSON.stringify(pedigree);
  assert.equal(legacyRaw({ pedigree }, "1-1", 2026).length, 3);
  const extra = { pedigree };
  const { root } = app(extra);
  assert.match(root.textContent, /Vorbelegt aus dem Zuchtbuch/);
  assert.equal(extra.records, undefined);
  btn(root, "Paarung speichern").fire("click");
  assert.deepEqual(extra.records.queens["1-1"].mating, {
    type: "ki",
    date: "2026-06-01",
    sire: "Vater",
  });
  btn(root, "Alte Prüfwerte übernehmen").fire("click");
  assert.equal(extra.records.queens["1-1"].tests[0].raw.length, 3);
  assert.equal(btn(root, "Alte Prüfwerte übernehmen"), undefined);
  assert.equal(JSON.stringify(pedigree), before);
});

test("ungültige gespeicherte Daten: nur Hinweis, keine Bearbeitung", () => {
  const extra = { records: { v: 9 } };
  const { root } = app(extra);
  assert.match(root.textContent, /Version 1 erwartet/);
  assert.equal(byTag(root, "BUTTON").length, 0);
});

test("Russisch über ctx.ru", () => {
  const { root } = app(sample(), 1, 1, { ru: true });
  assert.match(root.textContent, /Племенная карта/);
  assert.match(root.textContent, /Не официальный документ/);
  assert.doesNotMatch(root.textContent, /Zuchtkarte/);
  app({}, 0, 0, { ru: false });
});
