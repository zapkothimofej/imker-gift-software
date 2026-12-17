import test from "node:test";
import assert from "node:assert/strict";
import {
  pedigree,
  validatePedigree,
  queenLabel,
  pedigreeTree,
  perfSummary,
  compareRows,
  yearColor,
} from "../public/zucht/pedigree.js";

// Minimaler DOM-Ersatz: liest data-f/data-b/data-pd-*-Elemente aus dem gerenderten HTML.
const unesc = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
function fakeEl(attrs, value = "") {
  const handlers = {};
  return {
    dataset: { f: attrs["data-f"], b: attrs["data-b"] },
    attrs,
    value,
    checked: "checked" in attrs,
    hidden: "hidden" in attrs,
    textContent: "",
    innerHTML: "",
    open: false,
    addEventListener: (t, fn) => (handlers[t] ??= []).push(fn),
    fire: (t) => (handlers[t] ?? []).forEach((fn) => fn()),
  };
}
function fakeRoot() {
  let html = "";
  let els = [];
  const parseAttrs = (s) =>
    Object.fromEntries(
      [...s.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [
        m[1],
        m[2] === undefined ? "" : unesc(m[2]),
      ]),
    );
  return {
    get innerHTML() {
      return html;
    },
    set innerHTML(v) {
      html = v;
      els = [];
      for (const m of v.matchAll(/<(input|button|p|div|details)\b([^>]*)>/g)) {
        const a = parseAttrs(m[2]);
        if (m[1] === "details") els.push({ ...fakeEl(a), tag: "details" });
        else if (Object.keys(a).some((k) => k.startsWith("data-")))
          els.push({ ...fakeEl(a, a.value ?? ""), tag: m[1] });
      }
      for (const m of v.matchAll(
        /<select data-f="([^"]+)">([\s\S]*?)<\/select>/g,
      )) {
        const sel = /<option value="([^"]*)" selected>/.exec(m[2]);
        els.push({
          ...fakeEl({ "data-f": m[1] }, sel ? unesc(sel[1]) : ""),
          tag: "select",
        });
      }
      for (const m of v.matchAll(
        /<textarea data-f="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g,
      ))
        els.push({
          ...fakeEl({ "data-f": m[1] }, unesc(m[2])),
          tag: "textarea",
        });
    },
    querySelectorAll(sel) {
      if (sel === "details") return els.filter((e) => e.tag === "details");
      const attr = /^\[([\w-]+)\]$/.exec(sel)[1];
      return els.filter((e) => attr in e.attrs);
    },
    querySelector(sel) {
      const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel);
      return (
        els.find(
          (e) =>
            m[1] in e.attrs && (m[2] === undefined || e.attrs[m[1]] === m[2]),
        ) ?? null
      );
    },
    field: (f) => els.find((e) => e.attrs["data-f"] === f),
    click: (b) => els.find((e) => e.attrs["data-b"] === b).fire("click"),
  };
}

const series = [
  {
    id: 4,
    m: "M12",
    n: 7,
    count: 3,
    dates: ["2026-05-10", "", "", "", "", "", ""],
  },
  {
    id: 5,
    m: "4-1",
    n: 8,
    count: 2,
    dates: ["2027-05-01", "", "", "", "", "", ""],
    archived: true,
  },
];
function setup(key, extra = {}) {
  const root = fakeRoot();
  const events = [];
  const ctx = {
    series,
    boxes: [null, { id: 4, num: 1 }],
    laying: new Set(["4-1"]),
    extra,
    today: "2026-07-01T08:00:00.000Z",
    save: (t) => {
      events.push(t);
      pedigree(root, ctx, key);
    },
  };
  pedigree(root, ctx, key);
  return { root, ctx, events };
}

test("Tochter: Stammdaten, Zeichnung, Kästchen und Eilage", () => {
  const { root, ctx, events } = setup("4-1");
  assert.equal(ctx.extra.pedigree, undefined);
  assert.match(root.innerHTML, /Serie 4 · Tochter 1 von M12/);
  assert.match(root.innerHTML, /Platz 2/);
  assert.match(root.innerHTML, /in Eilage/);
  assert.equal(root.field("year").value, "2026");
  assert.equal(root.field("color").value, "weiss"); // 2026 → weiß
  root.field("name").value = 'Troiseck <b>"A"</b>';
  root.field("zb").value = "DE-12-2026-0042";
  root.field("mark").value = "plaettchen";
  root.click("stamm");
  assert.deepEqual(ctx.extra.pedigree.queens["4-1"].stamm, {
    name: 'Troiseck <b>"A"</b>',
    zb: "DE-12-2026-0042",
    year: 2026,
    mark: "plaettchen",
    color: "weiss",
  });
  assert.equal(
    events[0],
    "Serie 4 · Tochter 1 von M12: Stammdaten gespeichert",
  );
  assert.ok(!root.innerHTML.includes("<b>"), "Text wird escaped");
  assert.match(root.innerHTML, /Troiseck &lt;b&gt;&quot;A&quot;/);
  assert.equal(
    queenLabel(ctx.extra, "4-1"),
    'ZB DE-12-2026-0042 · Troiseck <b>"A"</b>',
  );
  assert.equal(queenLabel(ctx.extra, "4-2"), "");
  assert.equal(queenLabel(undefined, "4-1"), "");
});

test("Abstammung über Generationen mit Anpaarung der Mutter als Vaterseite", () => {
  const { root, ctx } = setup("m:M12");
  root.field("motherText").value = "DE-12-2024-0007";
  root.field("osireKey").value = "";
  root.field("osireText").value = "Belegstelle Puan Klent 2024";
  root.click("origin");
  root.field("mtype").value = "beleg";
  root.field("mplace").value = "Puan Klent";
  root.field("mdate").value = "2025-06-12";
  root.field("msireText").value = "Linie Troiseck";
  root.click("mating");
  const m2 = setup("m:4-1", ctx.extra);
  m2.root.field("motherKey").value = "m:M12";
  m2.root.click("origin");
  const P = ctx.extra.pedigree;
  const t = pedigreeTree(P, series, "5-2", 3);
  assert.equal(t.mother.key, "m:4-1");
  assert.equal(t.mother.mother.key, "m:M12");
  assert.equal(
    t.mother.sire.text,
    "Linie Troiseck · Belegstelle · Puan Klent · 12.06.2025",
  );
  assert.equal(t.mother.mother.mother.text, "DE-12-2024-0007");
  const d = setup("4-1", ctx.extra);
  assert.match(
    d.root.innerHTML,
    /Vaterseite<\/span> <strong>Linie Troiseck · Belegstelle · Puan Klent/,
  );
  assert.equal(
    d.root.field("motherKey"),
    undefined,
    "Mutter einer Tochter kommt aus der Serie",
  );
});

test("Zirkelbezug wird angezeigt, Selbstbezug und doppelte Zuchtbuchnummer abgelehnt", () => {
  const extra = {
    pedigree: {
      v: 1,
      queens: {
        "m:A": { origin: { motherKey: "m:B" } },
        "m:B": { origin: { motherKey: "m:A" } },
      },
    },
  };
  assert.ok(validatePedigree(extra, series));
  const t = pedigreeTree(extra.pedigree, series, "m:A", 4);
  assert.equal(t.mother.mother.loop, true);
  const { root } = setup("m:A", extra);
  assert.match(root.innerHTML, /Zirkelbezug/);
  assert.throws(
    () =>
      validatePedigree({
        pedigree: { v: 1, queens: { "m:A": { origin: { motherKey: "m:A" } } } },
      }),
    /sich selbst/,
  );

  const dup = {
    pedigree: { v: 1, queens: { "4-1": { stamm: { zb: "X1" } } } },
  };
  const s = setup("4-2", dup);
  s.root.field("zb").value = "x1";
  s.root.click("stamm");
  assert.equal(s.events.length, 0);
  assert.equal(s.ctx.extra.pedigree.queens["4-2"], undefined);
  assert.match(
    s.root.querySelector("[data-pd-msg]").textContent,
    /Zuchtbuchnummer doppelt/,
  );
  assert.equal(s.root.querySelector("[data-pd-msg]").hidden, false);
});

test("Beobachtungen und Leistungsprüfung mit Verlauf, Durchschnitt und Löschen", () => {
  const { root, ctx } = setup("4-2");
  root.click("obs-add");
  assert.match(
    root.querySelector("[data-pd-msg]").textContent,
    /Beobachtung eingeben/,
  );
  root.field("ot").value = "ruhig auf der Wabe";
  root.click("obs-add");
  for (const [d, sanft, honig] of [
    ["2026-06-01", "4", "12,5"],
    ["2026-08-01", "2", "20"],
    ["2027-06-01", "3", ""],
  ]) {
    root.field("pd").value = d;
    root.field("p_sanft").value = sanft;
    root.field("p_honig").value = honig;
    root.click("perf-add");
  }
  const r = ctx.extra.pedigree.queens["4-2"];
  assert.deepEqual(r.obs, [{ d: "2026-07-01", t: "ruhig auf der Wabe" }]);
  assert.equal(r.perf.length, 3);
  assert.deepEqual(r.perf[0], { d: "2026-06-01", sanft: 4, honig: 12.5 });
  const s = perfSummary(r.perf);
  assert.equal(s.all.sanft, 3);
  assert.equal(s.years["2026"].honig, 16.3);
  assert.equal(s.years["2027"].n, 1);
  assert.match(root.innerHTML, /Ø 2026 \(2\)/);
  root.field("p_wabe").value = "5";
  root.field("p_sanft").value = "";
  root.click("perf-add");
  assert.equal(
    ctx.extra.pedigree.queens["4-2"].perf.length,
    3,
    "Note 5 abgelehnt",
  );
  root.click("perf-del:0");
  assert.deepEqual(
    ctx.extra.pedigree.queens["4-2"].perf.map((p) => p.d),
    ["2026-08-01", "2027-06-01"],
  );
  assert.equal(
    ctx.extra.pedigree.queens["4-2"].log[0].t,
    "Leistungsprüfung gelöscht",
  );
  assert.match(root.innerHTML, /Änderungsverlauf/);
  root.click("obs-del:0");
  assert.deepEqual(ctx.extra.pedigree.queens["4-2"].obs, []);
});

test("Vergleich: Filter, Sortierung, archivierte Serien und Druck", () => {
  const extra = {
    pedigree: {
      v: 1,
      queens: {
        "4-1": {
          stamm: { zb: "Z-1", name: "Alpha" },
          perf: [{ d: "2026-06-01", honig: 10, varroa: 3 }],
        },
        "4-3": {
          stamm: { zb: "Z-3" },
          perf: [{ d: "2026-06-01", honig: 30, varroa: 1 }],
        },
      },
    },
  };
  assert.ok(validatePedigree(extra, series));
  const P = extra.pedigree;
  assert.deepEqual(
    compareRows(P, series, { sort: "honig", tested: true }).map((r) => r.key),
    ["4-3", "4-1"],
  );
  assert.deepEqual(
    compareRows(P, series, { sort: "varroa", tested: true }).map((r) => r.key),
    ["4-3", "4-1"],
  );
  assert.equal(
    compareRows(P, series, {}).some((r) => r.key === "5-1"),
    false,
  );
  assert.equal(
    compareRows(P, series, { archived: true }).some((r) => r.key === "5-1"),
    true,
  );
  assert.deepEqual(
    compareRows(P, series, { q: "alpha" }).map((r) => r.key),
    ["4-1"],
  );

  const { root } = setup("", extra);
  assert.match(root.innerHTML, /Leistungsvergleich/);
  root.field("q").value = "z-3";
  root.field("q").fire("input");
  const table = root.querySelector("[data-pd-table]").innerHTML;
  assert.match(table, /Tochter 3/);
  assert.doesNotMatch(table, /Tochter 1 /);
  let printed = 0;
  globalThis.print = () => printed++;
  root.click("print");
  delete globalThis.print;
  assert.equal(printed, 1);
});

test("Import-Prüfung", () => {
  assert.ok(validatePedigree({}, series));
  assert.ok(validatePedigree(undefined, series));
  const bad = [
    { pedigree: [] },
    { pedigree: { v: 2, queens: {} } },
    { pedigree: { v: 1, queens: { foo: {} } } },
    { pedigree: { v: 1, queens: { "4-9": {} } } },
    { pedigree: { v: 1, queens: { "4-1": { evil: 1 } } } },
    { pedigree: { v: 1, queens: { "4-1": { stamm: { color: "lila" } } } } },
    { pedigree: { v: 1, queens: { "4-1": { stamm: { year: "2026" } } } } },
    {
      pedigree: { v: 1, queens: { "4-1": { mating: { date: "2026-02-30" } } } },
    },
    {
      pedigree: {
        v: 1,
        queens: { "4-1": { obs: [{ d: "2026-01-01", t: "" }] } },
      },
    },
    { pedigree: { v: 1, queens: { "4-1": { perf: [{ d: "2026-01-01" }] } } } },
    {
      pedigree: {
        v: 1,
        queens: { "4-1": { perf: [{ d: "2026-01-01", hyg: 140 }] } },
      },
    },
    { pedigree: { v: 1, queens: { "4-1": { origin: { sireKey: "nix" } } } } },
  ];
  for (const extra of bad)
    assert.throws(
      () => validatePedigree(extra, series),
      /Abstammung ungültig/,
      JSON.stringify(extra),
    );
  assert.equal(yearColor(2025), "blau");
  assert.equal(yearColor(2029), "gruen");
});

test("Unbekannter Schlüssel und fehlende Tochter", () => {
  const a = setup("<x>");
  assert.match(a.root.innerHTML, /Unbekannte Königin: &lt;x&gt;/);
  const b = setup("9-1");
  assert.match(b.root.innerHTML, /gibt es in der Serie nicht/);
});
