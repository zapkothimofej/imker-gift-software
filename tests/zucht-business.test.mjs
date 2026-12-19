import test from "node:test";
import assert from "node:assert/strict";
import {
  business,
  validateBusiness,
  readyDate,
  supply,
  capacity,
  planAllocation,
  confirmAllocation,
  releaseAllocation,
  pruneAllocations,
  allocations,
  orderForecast,
  waitForecast,
  addWaiting,
  removeWaiting,
  addCost,
  removeCost,
  economics,
  setSeller,
  createDoc,
  issueDoc,
  removeDoc,
  docHtml,
  setLanguage,
} from "../public/zucht/business.js";
import {
  addCustomer,
  addOrder,
  reserve,
  handOver,
  cancelOrder,
} from "../public/zucht/orders.js";

const dates = (start) =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + [0, 1, 4, 9, 11, 12, 16][i]);
    return d.toISOString().slice(0, 10);
  });
const done = (n) => Array.from({ length: 7 }, (_, i) => i < n);
// Serie 4: geschlüpft, 3 Töchter, bereit 2026-06-07 · Serie 5: geplant, Schätzung · Serie 6: archiviert
const series = () => [
  {
    id: 4,
    m: "Carnica-Anna",
    n: 10,
    accepted: 4,
    count: 3,
    start: "2026-05-01",
    dates: dates("2026-05-01"),
    done: done(5),
  },
  {
    id: 5,
    m: "Buckfast-Berta",
    n: 20,
    accepted: 0,
    count: 0,
    start: "2026-06-01",
    dates: dates("2026-06-01"),
    done: done(0),
    amount: { goal: 8, reserve: 0, acceptance: 50, hatch: 100, laying: 80 },
  },
  {
    id: 6,
    m: "Carnica-Alt",
    n: 5,
    accepted: 5,
    count: 5,
    start: "2026-04-01",
    dates: dates("2026-04-01"),
    done: done(7),
    archived: true,
  },
];

function shop() {
  const extra = { status: {} };
  const c = addCustomer(extra, { name: "Eva <script>", address: "Weg 1" });
  const a = addOrder(
    extra,
    { customer: c.id, qty: 3, line: "carnica", due: "2026-07-31", unit: 4500 },
    "2026-05-01",
  );
  const b = addOrder(
    extra,
    { customer: c.id, qty: 4, line: "buck", unit: 5000 },
    "2026-05-01",
  );
  const late = addOrder(
    extra,
    { customer: c.id, qty: 2, line: "buck", due: "2026-06-10", unit: 5000 },
    "2026-05-01",
  );
  return { extra, c, a, b, late };
}

test("Prognose: Liefertermin und Menge je Serie", () => {
  setLanguage(false);
  const s = series();
  assert.equal(readyDate(s[0]), "2026-06-07");
  assert.equal(readyDate(s[1]), "2026-07-08");
  assert.equal(readyDate({}), null);
  const extra = { status: { "4-3": "lost" } };
  assert.equal(supply(s[0], extra, new Set()), 2);
  assert.equal(supply(s[1], extra, new Set()), 8); // 20 · 50 % · 100 % · 80 %
  assert.equal(supply(s[2], extra, new Set()), 0);
});

test("Automatische Zuordnung: Linie, Termin, Vorschau, Bestätigung, keine Doppelzählung", () => {
  const s = series();
  const { extra, a, b, late } = shop();
  reserve(extra, s, a.id, "4-1");
  const plan = planAllocation(extra, s, new Set());
  assert.deepEqual(
    plan.proposals.map((p) => [p.order, p.series, p.qty]),
    [
      [a.id, 4, 2],
      [b.id, 5, 4],
    ],
  );
  // B-4 (buck, Termin 10.06.) passt zu keiner rechtzeitigen Serie.
  assert.deepEqual(
    plan.unmet.map((u) => [u.order, u.missing]),
    [[late.id, 2]],
  );
  assert.equal(extra.business, undefined, "Vorschau schreibt nichts");
  // Bestellungen bleiben unverändert.
  const before = JSON.stringify(extra.orders);
  assert.equal(
    confirmAllocation(extra, s, new Set(), plan.signature, "2026-05-02"),
    6,
  );
  assert.equal(JSON.stringify(extra.orders), before);
  assert.throws(
    () => confirmAllocation(extra, s, new Set(), plan.signature, "2026-05-02"),
    /veraltet/,
  );
  assert.deepEqual(planAllocation(extra, s, new Set()).proposals, []);
  const cap = Object.fromEntries(
    capacity(extra, s, new Set()).map((c) => [c.id, c]),
  );
  assert.deepEqual([cap[4].bound, cap[4].planned, cap[4].free], [1, 2, 0]);
  assert.deepEqual([cap[5].planned, cap[5].free], [4, 4]);
  // Reservierung nach Planung zählt nicht doppelt.
  reserve(extra, s, a.id, "4-2");
  const eff = allocations(extra, s).find((x) => x.order === a.id);
  assert.equal(eff.eff, 1);
  assert.equal(capacity(extra, s, new Set()).find((c) => c.id === 4).free, 0);
  const f = orderForecast(extra, s).find((x) => x.order === a.id);
  assert.deepEqual(
    [f.reserved, f.planned, f.missing, f.date, f.late],
    [2, 1, 0, "2026-06-07", false],
  );
  assert.equal(
    orderForecast(extra, s).find((x) => x.order === late.id).date,
    null,
  );
  // Storno macht die Zuordnung veraltet; Aufräumen entfernt sie.
  cancelOrder(extra, b.id);
  assert.match(
    allocations(extra, s).find((x) => x.order === b.id).stale,
    /storniert/,
  );
  assert.equal(pruneAllocations(extra, s), 1);
  releaseAllocation(extra, a.id, 4);
  assert.throws(() => releaseAllocation(extra, a.id, 4), /nicht gefunden/);
  assert.equal(
    validateBusiness(JSON.parse(JSON.stringify(extra)), s, []),
    true,
  );
});

test("Warteliste mit Prognose nach den Bestellungen", () => {
  const s = series();
  const extra = { status: {} };
  const w1 = addWaiting(
    extra,
    { name: " Ida ", line: "buck", qty: 5 },
    "2026-05-01",
  );
  const w2 = addWaiting(
    extra,
    { name: "Max", line: "buck", qty: 5 },
    "2026-05-02",
  );
  const w3 = addWaiting(
    extra,
    { name: "Ola", line: "carnica", qty: 1 },
    "2026-05-03",
  );
  assert.equal(w1.name, "Ida");
  const f = waitForecast(extra, s, new Set());
  assert.deepEqual(
    f.map((x) => [x.id, x.pos, x.missing, x.date]),
    [
      [w1.id, 1, 0, "2026-07-08"],
      [w2.id, 2, 2, null],
      [w3.id, 3, 0, "2026-06-07"],
    ],
  );
  assert.throws(() => addWaiting(extra, { name: "" }), /Name fehlt/);
  assert.throws(() => addWaiting(extra, { name: "X", qty: 0 }), /Menge/);
  removeWaiting(extra, w2.id);
  assert.throws(() => removeWaiting(extra, w2.id), /nicht gefunden/);
  assert.equal(validateBusiness(extra, s, []), true);
});

test("Kosten, Erlös und Gewinn je Serie und Königin", () => {
  const s = series();
  const { extra, a } = shop();
  reserve(extra, s, a.id, "4-1");
  reserve(extra, s, a.id, "4-2");
  reserve(extra, s, a.id, "4-3");
  handOver(extra, [], a.id, "2026-07-10");
  addCost(
    extra,
    s,
    { series: 4, label: "Belegstelle", cents: 3000 },
    "2026-05-01",
  );
  const c2 = addCost(
    extra,
    s,
    { series: 4, label: "Futter", cents: 900 },
    "2026-05-01",
  );
  assert.throws(
    () => addCost(extra, s, { series: 99, label: "x", cents: 1 }),
    /Serie nicht/,
  );
  assert.throws(
    () => addCost(extra, s, { series: 4, label: "", cents: 1 }),
    /fehlt/,
  );
  const e = economics(extra, s, new Set()).find((x) => x.id === 4);
  assert.deepEqual(
    [e.cost, e.perQueen, e.realized, e.profit],
    [3900, 1300, 13500, 9600],
  );
  assert.deepEqual(
    e.queens.map((q) => [q.key, q.profit, q.sold]),
    [
      ["4-1", 3200, true],
      ["4-2", 3200, true],
      ["4-3", 3200, true],
    ],
  );
  removeCost(extra, c2.id);
  assert.equal(economics(extra, s, new Set())[0].cost, 3000);
});

test("Belege speichern Daten und drucken escaped als Entwurf", () => {
  const s = series();
  const { extra, a, c } = shop();
  reserve(extra, s, a.id, "4-1");
  setSeller(extra, { name: "Imkerei <b>", address: "Hof 2" });
  const inv = createDoc(extra, s, "invoice", a.id, "2026-05-05");
  const note = createDoc(extra, s, "note", a.id, "2026-05-05");
  // Spätere Änderungen ändern den gespeicherten Beleg nicht.
  c.name = "Anders";
  setSeller(extra, { name: "Neu" });
  const html = docHtml(inv);
  assert.match(html, /ENTWURF/);
  assert.match(html, /Eva &lt;script&gt;/);
  assert.match(html, /Imkerei &lt;b&gt;/);
  assert.doesNotMatch(html, /<script>|Anders/);
  assert.match(html, /135,00 €/);
  assert.match(html, /Königin 4-1 · Carnica-Anna/);
  assert.doesNotMatch(docHtml(note), /€/);
  assert.throws(() => createDoc(extra, s, "bill", a.id), /Belegart/);
  cancelOrder(extra, a.id);
  assert.throws(() => createDoc(extra, s, "invoice", a.id), /Storniert/i);
  const copy = JSON.parse(JSON.stringify(extra));
  assert.equal(validateBusiness(copy, s, []), true);
});

test("validateBusiness weist fehlerhafte Daten zurück", () => {
  const s = series();
  assert.equal(validateBusiness({}, s, []), true);
  const good = () => {
    const { extra, a } = shop();
    addWaiting(extra, { name: "W" }, "2026-05-01");
    addCost(extra, s, { series: 4, label: "K", cents: 100 }, "2026-05-01");
    createDoc(extra, s, "invoice", a.id, "2026-05-01");
    confirmAllocation(
      extra,
      s,
      new Set(),
      planAllocation(extra, s, new Set()).signature,
      "2026-05-01",
    );
    return JSON.parse(JSON.stringify(extra));
  };
  assert.equal(validateBusiness(good(), s, []), true);
  const bad = [
    (b) => (b.v = 2),
    (b) => (b.seq = -1),
    (b) => (b.hack = 1),
    (b) => (b.waitlist[0].qty = 0),
    (b) => (b.waitlist[0].name = " x"),
    (b) => (b.waitlist[0].id = "w99"),
    (b) => b.waitlist.push({ ...b.waitlist[0] }),
    (b) => (b.waitlist[0].since = "2026-02-30"),
    (b) => (b.allocations[0].order = "x1"),
    (b) => (b.allocations[0].qty = 1000),
    (b) => b.allocations.push({ ...b.allocations[0] }),
    (b) => (b.costs[0].cents = 1.5),
    (b) => (b.costs[0].extra = true),
    (b) => (b.docs[0].kind = "x"),
    (b) => (b.docs[0].items = []),
    (b) => (b.docs[0].items[0].text = "x".repeat(121)),
    (b) => (b.docs[0].customer.name = 5),
    (b) => (b.docs[0].paid = "yes"),
    (b) => (b.docs[0].orderNo = 99),
    (b) => (b.seller = "x"),
  ];
  for (const [i, f] of bad.entries()) {
    const e = good();
    f(e.business);
    assert.throws(() => validateBusiness(e, s, []), Error, `Fall ${i}`);
  }
  assert.throws(() => validateBusiness({ business: [] }, s, []));
});

// Minimaler DOM für Render- und Klicktests ohne Abhängigkeiten.
class Node {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.value = "";
    this.className = "";
  }
  append(...n) {
    for (const c of n) {
      c.parent = this;
      this.children.push(c);
    }
  }
  replaceChildren(...n) {
    this.children = [];
    this.append(...n);
  }
  setAttribute(k, v) {
    this.attrs[k] = v;
  }
  addEventListener(t, f) {
    (this.listeners[t] ||= []).push(f);
  }
  fire(t) {
    for (const f of this.listeners[t] || []) f({ target: this });
  }
  set textContent(v) {
    this.children = [new Text(v)];
  }
  get textContent() {
    return this.children.map((c) => c.textContent).join("");
  }
  get ownerDocument() {
    return doc;
  }
  *walk() {
    yield this;
    for (const c of this.children) if (c instanceof Node) yield* c.walk();
  }
}
class Text {
  constructor(t) {
    this.data = String(t);
  }
  get textContent() {
    return this.data;
  }
}
const printed = [];
const doc = {
  createElement: (t) => new Node(t),
  createTextNode: (t) => new Text(t),
  defaultView: {
    confirm: () => true,
    open: () => ({
      document: { open() {}, write: (h) => printed.push(h), close() {} },
      focus() {},
      print() {},
    }),
  },
};
const all = (root, tag) => [...root.walk()].filter((n) => n.tagName === tag);
const btn = (root, text) =>
  all(root, "button").find((b) => b.textContent === text) ||
  assert.fail(`Button ${text} fehlt`);
const labelled = (root, label) =>
  all(root, "label").find((l) => l.children[0]?.textContent === label)
    ?.children[1];

function mount(extra, ru = false, id = 0) {
  const root = new Node("div");
  const ctx = {
    series: series(),
    boxes: [],
    laying: new Set(),
    extra,
    today: "2026-05-02T08:00:00.000Z",
    ru,
    saves: [],
    gone: [],
    go: (...a) => ctx.gone.push(a),
  };
  ctx.save = (msg) => {
    ctx.saves.push(msg);
    business(root, ctx, id);
  };
  business(root, ctx, id);
  return { root, ctx };
}

test("Oberfläche: Schritte, Vorschau, Bestätigung, Beleg drucken", () => {
  const { extra } = shop();
  const { root, ctx } = mount(extra);
  assert.equal(all(root, "form").length, 0);
  assert.ok(all(root, "details").length >= 5);
  assert.ok([...root.walk()].every((n) => !("data-action" in n.attrs)));
  assert.match(all(root, "section")[0].textContent, /3 offene Bestellungen/);
  btn(root, "Vorschau berechnen").fire("click");
  assert.equal(ctx.saves.length, 0);
  assert.match(root.textContent, /B-3 → Serie 5 · Buckfast-Berta/);
  btn(root, "Bestätigen").fire("click");
  assert.match(ctx.saves.at(-1), /7 Königinnen/);
  assert.equal(extra.business.allocations.length, 2);
  btn(root, "Bestellungen öffnen").fire("click");
  assert.deepEqual(ctx.gone, [[5, 2]]);
  labelled(root, "Name").value = "<img onerror=x>";
  btn(root, "Auf Warteliste").fire("click");
  assert.equal(extra.business.waitlist[0].name, "<img onerror=x>");
  assert.ok(
    all(root, "img").length === 0,
    "Nutzertext wird nicht als HTML geparst",
  );
  btn(root, "Rechnung").fire("click");
  btn(root, "Drucken").fire("click");
  assert.match(printed.at(-1), /Rechnungsentwurf E-/);
  assert.match(printed.at(-1), /&lt;script&gt;/);
  // Fehler erscheinen im Hinweis statt zu speichern.
  const n = ctx.saves.length;
  btn(root, "Kosten erfassen").fire("click");
  assert.equal(ctx.saves.length, n);
  assert.equal(
    all(root, "p").find((p) => p.attrs.role === "alert").hidden,
    false,
  );
  assert.equal(
    validateBusiness(JSON.parse(JSON.stringify(extra)), ctx.series, []),
    true,
  );
});

test("Oberfläche auf Russisch und mit Serienfokus", () => {
  const { extra } = shop();
  const { root } = mount(extra, true, 4);
  assert.match(root.textContent, /Прогноз поставки/);
  assert.match(root.textContent, /Расходы и прибыль/);
  const moneyStep = all(root, "details").find((d) =>
    /^4 ·/.test(d.children[0].textContent),
  );
  assert.equal(moneyStep.open, true);
  assert.equal(all(moneyStep, "option").length, 1);
  setLanguage(false);
});

test("Anlieferung statt Kundenwunsch und manuelle Belegstellenplanung", () => {
  const s = series()[0];
  s.delivery = "2026-07-30";
  assert.equal(readyDate(s), "2026-06-07");
  const extra = {
    stations: { plans: { 4: { delivery: "2026-05-21" } } },
    business: { leadDays: 12 },
  };
  assert.equal(readyDate(s, extra), "2026-06-02");
});
test("Eingebrochene Kapazität begrenzt bereits verplante Mengen", () => {
  const s = series(),
    { extra, a } = shop();
  const plan = planAllocation(extra, s, new Set());
  confirmAllocation(extra, s, new Set(), plan.signature, "2026-05-02");
  s[0].count = 1;
  assert.equal(
    orderForecast(extra, s).find((x) => x.order === a.id).missing,
    2,
  );
});

test("Ausstellen, Steuerbetrag aus Bruttopreis, Nummernsperre und Lieferschein", () => {
  setLanguage(false);
  const { extra, a } = shop();
  const s = series();
  setSeller(extra, { name: "Imkerei", address: "Hof 2" });
  const bill = createDoc(extra, s, "invoice", a.id, "2026-05-04");
  const note = createDoc(extra, s, "note", a.id, "2026-05-04");
  const issue = {
    number: "RE-26-01",
    delivered: "2026-05-04",
    day: "2026-05-05",
    taxId: "TEST-<nummer>",
    rate: 1900,
  };
  assert.throws(() => issueDoc(extra, bill.id, { ...issue, rate: 0 }));
  assert.throws(() =>
    issueDoc(extra, bill.id, { ...issue, delivered: "2026-05-06" }),
  );
  issueDoc(extra, bill.id, issue);
  const html = docHtml(bill);
  assert.match(html, /Rechnung RE-26-01/);
  assert.match(html, /113,45 €/);
  assert.match(html, /21,55 €/);
  assert.match(html, /TEST-&lt;nummer&gt;/);
  assert.doesNotMatch(html, /ENTWURF/);
  assert.throws(() => removeDoc(extra, bill.id));
  assert.throws(() => issueDoc(extra, note.id, issue));
  issueDoc(extra, note.id, { ...issue, number: "LS-26-01" });
  assert.match(docHtml(note), /Lieferschein LS-26-01/);
  assert.doesNotMatch(docHtml(note), /€|TEST-/);
  assert.equal(validateBusiness(extra, s, []), true);
  const other = createDoc(extra, s, "invoice", a.id, "2026-05-04");
  issueDoc(extra, other.id, { ...issue, number: "RE-26-02", rate: "small" });
  assert.match(docHtml(other), /§ 19 UStG/);
  assert.throws(() =>
    validateBusiness(
      {
        ...extra,
        business: { ...extra.business, docs: [bill, { ...note, issue }] },
      },
      s,
      [],
    ),
  );
});
