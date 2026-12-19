import test from "node:test";
import assert from "node:assert/strict";
import {
  season,
  validateSeason,
  seasonConflicts,
  seasonLoad,
  seasonPhases,
} from "../public/zucht/season.js";

const dates = (d0) =>
  [0, 1, 4, 11, 12, 13, 16].map((o) =>
    new Date(Date.parse(d0 + "T00:00:00Z") + o * 864e5)
      .toISOString()
      .slice(0, 10),
  );
const series = [
  { id: 1, m: "Anna", n: 20, dates: dates("2026-05-01") },
  { id: 2, m: "Berta", n: 20, dates: dates("2026-05-05") },
  { id: 3, m: "Alt", n: 10, dates: dates("2026-05-01"), archived: true },
];
const boxes = new Array(40).fill(null);
const use = (o = {}) => ({
  colony: "pv",
  incubator: "bs",
  bar: "lt",
  box: "kb",
  bars: 1,
  boxes: 20,
  drones: ["dv"],
  mating: 28,
  ...o,
});
const base = () => ({
  season: {
    v: 1,
    from: "2026-04-15",
    to: "2026-08-31",
    res: [
      {
        id: "pv",
        kind: "colony",
        name: "Pflegevolk 1",
        cap: 30,
        from: null,
        to: null,
      },
      {
        id: "bs",
        kind: "incubator",
        name: "Brutschrank",
        cap: 60,
        from: null,
        to: null,
      },
      { id: "lt", kind: "bar", name: "Latten", cap: 4, from: null, to: null },
      {
        id: "kb",
        kind: "box",
        name: "Kästchen",
        cap: 40,
        from: null,
        to: null,
      },
      {
        id: "dv",
        kind: "drone",
        name: "Drohnen A",
        cap: 1,
        from: "2026-05-01",
        to: "2026-07-31",
      },
    ],
    use: { 1: use() },
  },
});

test("Phasen folgen den Seriendaten", () => {
  const p = seasonPhases(series[0], use());
  assert.deepEqual(
    p.map((x) => [x.kind, x.from, x.to]),
    [
      ["colony", "2026-05-01", "2026-05-12"],
      ["bar", "2026-05-01", "2026-05-12"],
      ["incubator", "2026-05-12", "2026-05-17"],
      ["box", "2026-05-17", "2026-06-14"],
      ["drone", "2026-05-17", "2026-06-14"],
    ],
  );
});

test("Validierung: gültig, ohne Daten, und strikte Fehler", () => {
  assert.equal(validateSeason({}, series, boxes), true);
  assert.equal(validateSeason(base(), series, boxes), true);
  const bad = [
    (x) => (x.season.v = 2),
    (x) => (x.season.extra = 1),
    (x) => (x.season.from = "2026-02-30"),
    (x) => (x.season.from = "2026-09-01"),
    (x) => (x.season.res[0].cap = 0),
    (x) => (x.season.res[0].name = " "),
    (x) => (x.season.res[0].kind = "x"),
    (x) => (x.season.res[1].id = "pv"),
    (x) => (x.season.res[0].html = "<b>"),
    (x) => (x.season.use[9] = use()),
    (x) => (x.season.use[1].colony = "bs"),
    (x) => (x.season.use[1].drones = ["dv", "dv"]),
    (x) => (x.season.use[1].mating = 3),
    (x) => delete x.season.use[1].bars,
    (x) => (x.season.use[1].bars = 1.5),
  ];
  for (const f of bad) {
    const x = base();
    f(x);
    assert.throws(
      () => validateSeason(x, series, boxes),
      /Saisonplan ungültig/,
    );
  }
});

test("Kapazitätskonflikt bei überlappenden Serien, archivierte ignoriert", () => {
  const x = base();
  x.season.use[2] = use();
  x.season.use[3] = use();
  const c = seasonConflicts(x, series);
  const pv = c.filter((k) => k.res === "pv");
  assert.equal(pv.length, 1);
  assert.match(pv[0].text, /40\/30/);
  assert.ok(c.some((k) => k.res === "kb" && /40\/40/.test(k.text)) === false);
  const load = new Map(seasonLoad(x, series).map((l) => [l.id, l]));
  assert.equal(load.get("pv").peak, 40);
  assert.equal(load.get("pv").free, -10);
  assert.equal(load.get("bs").free, 20);
});

test("Verfügbarkeit, fehlende Zuteilung und Saisonfenster", () => {
  const x = base();
  x.season.res[4].to = "2026-06-01";
  x.season.use[1] = use({ colony: null, drones: ["dv"] });
  x.season.to = "2026-06-01";
  const c = seasonConflicts(x, series);
  assert.ok(c.some((k) => k.level === "fehler" && k.kind === "drone"));
  assert.ok(c.some((k) => k.level === "hinweis" && k.kind === "colony"));
  assert.ok(c.some((k) => k.kind === "season"));
  x.season.use[1].drones = [];
  assert.ok(
    seasonConflicts(x, series).some(
      (k) => k.kind === "drone" && k.level === "hinweis",
    ),
  );
});

// ---------- Minimaler DOM ----------
class Node {
  constructor(tag) {
    this.tagName = tag?.toUpperCase();
    this.children = [];
    this.listeners = {};
    this._text = "";
  }
  append(...k) {
    this.children.push(...k);
  }
  replaceChildren(...k) {
    this.children = [...k];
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
  click() {
    for (const fn of this.listeners.click || []) fn();
  }
  all(pred, out = []) {
    for (const c of this.children) {
      if (pred(c)) out.push(c);
      c.all(pred, out);
    }
    return out;
  }
}
const doc = {
  createElement: (t) => new Node(t),
  createTextNode: (t) => Object.assign(new Node(), { _text: t }),
};
const setup = (extra) => {
  const root = new Node("div");
  root.ownerDocument = doc;
  const saved = [];
  const ctx = {
    series,
    boxes,
    laying: new Set(),
    extra,
    today: "2026-05-01",
    ru: false,
    save: (e) => saved.push(e),
    go() {},
  };
  return { root, ctx, saved };
};
const buttons = (root, text) =>
  root.all((n) => n.tagName === "BUTTON" && n.textContent === text);

test("Oberfläche: Ressource anlegen, Serie belegen, Nutzertext bleibt Text", () => {
  const { root, ctx, saved } = setup({});
  season(root, ctx);
  assert.match(root.textContent, /Saisonplanung/);
  assert.equal(root.all((n) => n.tagName === "FORM").length, 0);
  const inputs = root.all((n) => n.tagName === "INPUT" && n.placeholder);
  inputs[0].value = "<img src=x onerror=alert(1)>";
  buttons(root, "Hinzufügen")[0].click();
  assert.deepEqual(saved, ["Ressource angelegt"]);
  assert.equal(ctx.extra.season.res[0].name, "<img src=x onerror=alert(1)>");
  assert.equal(root.all((n) => n.tagName === "IMG").length, 0);
  assert.match(root.textContent, /<img src=x/);

  season(root, ctx, 1);
  buttons(root, "Belegung planen")[0].click();
  assert.equal(ctx.extra.season.use[1].boxes, 20);
  root.all((n) => n.tagName === "SELECT")[0].value = ctx.extra.season.res[0].id;
  buttons(root, "Speichern")[0].click();
  assert.equal(ctx.extra.season.use[1].colony, ctx.extra.season.res[0].id);
  assert.equal(validateSeason(ctx.extra, series, boxes), true);
});

test("Oberfläche: ungültige Eingabe speichert nicht, Serie unbekannt, Russisch", () => {
  const x = base();
  const { root, ctx, saved } = setup(x);
  season(root, ctx);
  const add = root.all((n) => n.tagName === "INPUT" && n.placeholder)[0];
  add.value = "";
  buttons(root, "Hinzufügen")[0].click();
  assert.equal(saved.length, 0);
  assert.match(root.textContent, /Name/);
  assert.equal(x.season.res.length, 5);
  season(root, ctx, 99);
  assert.match(root.textContent, /nicht gefunden/);
  ctx.ru = true;
  season(root, ctx, 1);
  assert.match(root.textContent, /Сезон/);
});
