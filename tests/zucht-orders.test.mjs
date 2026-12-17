import test from "node:test";
import assert from "node:assert/strict";
import {
  orders,
  validateOrders,
  orderTasks,
  reserved,
  addCustomer,
  addOrder,
  reserve,
  release,
  autoReserve,
  handOver,
  cancelOrder,
  reopenOrder,
  deleteOrder,
  deleteCustomer,
  updateOrder,
  candidates,
  receiptHtml,
  parseMoney,
  outstanding,
} from "../public/zucht/orders.js";

const series = [
  { id: 4, m: "Carnica Anna", n: 1, count: 3, dates: [] },
  { id: 5, m: "Buckfast Berta", n: 2, count: 2, dates: [] },
  { id: 6, m: "Alt", n: 3, count: 2, dates: [], archived: true },
];
const fresh = () => ({ status: {} });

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

function mount(extra, boxes = [null, { id: 4, num: 1 }]) {
  const root = new Node("div");
  const ctx = {
    series,
    boxes,
    laying: new Set(["4-2"]),
    extra,
    today: "2026-06-01T08:00:00.000Z",
    saves: [],
  };
  ctx.save = (msg) => {
    ctx.saves.push(msg);
    orders(root, ctx);
  };
  orders(root, ctx);
  return { root, ctx };
}

test("Bestellung anlegen, reservieren, abgeben", () => {
  const extra = fresh();
  const c = addCustomer(extra, { name: "Eva", address: "Weg 1" });
  const o = addOrder(
    extra,
    {
      customer: c.id,
      qty: 2,
      line: "carnica",
      due: "2026-06-10",
      unit: 4500,
      delivery: "ship",
    },
    "2026-05-01",
  );
  assert.equal(o.id, "b2");
  reserve(extra, series, o.id, "4-1");
  assert.ok(reserved(extra, "4-1"));
  const o2 = addOrder(extra, { customer: c.id, qty: 1 }, "2026-05-01");
  assert.throws(() => reserve(extra, series, o2.id, "4-1"), /bereits für B-2/);
  assert.throws(() => reserve(extra, series, o2.id, "4-9"), /existiert nicht/);
  extra.status["5-1"] = "lost";
  assert.throws(() => reserve(extra, series, o2.id, "5-1"), /verloren/);
  assert.throws(() => handOver(extra, [], o.id, "2026-06-01"), /alle 2/);
  assert.deepEqual(autoReserve(extra, series, new Set(["4-3"]), o.id), ["4-3"]);
  assert.throws(() => reserve(extra, series, o.id, "4-2"), /vollständig/);
  assert.throws(() => updateOrder(extra, o.id, { qty: 1 }), /Menge/);
  const boxes = [{ id: 4, num: 1 }, null, { id: 4, num: 3 }, { id: 5, num: 2 }];
  handOver(extra, boxes, o.id, "2026-06-02");
  assert.deepEqual(boxes, [null, null, null, { id: 5, num: 2 }]);
  assert.equal(extra.status["4-1"], "sold");
  assert.equal(extra.status["4-3"], "sold");
  assert.equal(o.ship, "sent");
  assert.equal(reserved(extra, "4-1"), false);
  assert.throws(
    () => reserve(extra, series, o2.id, "4-1"),
    /nicht verfügbar|bereits/,
  );
  assert.throws(
    () => updateOrder(extra, o.id, { ship: "packed" }),
    /Nach der Abgabe/,
  );
  updateOrder(extra, o.id, {
    ship: "delivered",
    paid: "partial",
    deposit: 2000,
  });
  assert.equal(outstanding(o), 7000);
  assert.throws(() => updateOrder(extra, o.id, { deposit: 999999 }), /höher/);
  assert.throws(() => deleteOrder(extra, o.id), /Nachweis/);
  assert.throws(() => deleteCustomer(extra, c.id), /Bestellungen/);
  assert.doesNotThrow(() => validateOrders(extra, series));
});

test("Kandidaten: Wunschlinie und Eilage zuerst, archiviert und gesperrt ausgeschlossen", () => {
  const extra = fresh();
  extra.status["4-1"] = "hive";
  extra.status["5-2"] = "watch";
  const c = addCustomer(extra, { name: "Max" });
  const o = addOrder(
    extra,
    { customer: c.id, qty: 3, line: "buck" },
    "2026-05-01",
  );
  const keys = candidates(extra, series, new Set(["4-3", "5-2"]), o.id).map(
    (x) => x.key,
  );
  assert.deepEqual(keys, ["5-2", "5-1", "4-3", "4-2"]);
  assert.deepEqual(autoReserve(extra, series, new Set(), o.id), ["5-1", "5-2"]);
  assert.throws(
    () => autoReserve(extra, series, new Set(), o.id),
    /Linie „buck“/,
  );
});

test("Storno gibt Reservierungen frei, Wiedereröffnen und Löschen", () => {
  const extra = fresh();
  const c = addCustomer(extra, { name: "Ida" });
  const o = addOrder(extra, { customer: c.id, qty: 1 }, "2026-05-01");
  reserve(extra, series, o.id, "4-2");
  assert.throws(() => deleteOrder(extra, o.id), /Reservierungen/);
  cancelOrder(extra, o.id);
  assert.equal(reserved(extra, "4-2"), false);
  assert.deepEqual(orderTasks(extra), []);
  reopenOrder(extra, o.id);
  reserve(extra, series, o.id, "4-2");
  release(extra, o.id, "4-2");
  deleteOrder(extra, o.id);
  deleteCustomer(extra, c.id);
  assert.deepEqual(extra.orders.orders, []);
});

test("orderTasks liefert offene Termine sortiert", () => {
  const extra = fresh();
  assert.deepEqual(orderTasks(extra), []);
  const c = addCustomer(extra, { name: "Ute" });
  addOrder(
    extra,
    { customer: c.id, qty: 2, due: "2026-07-01", line: "Carnica" },
    "2026-05-01",
  );
  addOrder(extra, { customer: c.id, qty: 1 }, "2026-05-01");
  const s = addOrder(
    extra,
    { customer: c.id, qty: 1, due: "2026-06-05", delivery: "ship", unit: 3000 },
    "2026-05-01",
  );
  assert.deepEqual(orderTasks(extra), [
    { date: "2026-06-05", title: "Versand: B-4 1× Ute" },
    { date: "2026-07-01", title: "Abgabe: B-2 2× Ute · Carnica" },
  ]);
  reserve(extra, series, s.id, "5-1");
  handOver(extra, [], s.id, "2026-06-04");
  assert.deepEqual(orderTasks(extra)[0], {
    date: "2026-06-04",
    title: "Zahlung offen: B-4 1× Ute (30,00 €)",
  });
});

test("validateOrders weist fehlerhafte Importe zurück", () => {
  assert.equal(validateOrders({}, series), true);
  const good = () => {
    const extra = fresh();
    const c = addCustomer(extra, { name: "A" });
    const o = addOrder(extra, { customer: c.id, qty: 2 }, "2026-05-01");
    reserve(extra, series, o.id, "4-1");
    return JSON.parse(JSON.stringify(extra));
  };
  assert.equal(validateOrders(good(), series), true);
  const bad = [
    (e) => {
      e.orders = [];
    },
    (e) => {
      e.orders.orders[0].qty = 0;
    },
    (e) => {
      e.orders.orders[0].due = "2026-02-30";
    },
    (e) => {
      e.orders.orders[0].customer = "k9";
    },
    (e) => {
      e.orders.orders[0].reserved.push("9-1");
    },
    (e) => {
      e.orders.orders[0].reserved.push("4-1");
    },
    (e) => {
      e.orders.orders.push({ ...e.orders.orders[0], id: "b3", no: 3 });
      e.orders.seq = 3;
    },
    (e) => {
      e.orders.orders[0].paid = "maybe";
    },
    (e) => {
      e.orders.orders[0].cancelled = true;
    },
    (e) => {
      e.orders.orders[0].handed = "2026-06-01";
    },
    (e) => {
      e.orders.customers.push({ ...e.orders.customers[0] });
    },
    (e) => {
      e.orders.customers[0].name = "";
    },
    (e) => {
      e.orders.seq = 0;
    },
  ];
  for (const [i, mutate] of bad.entries()) {
    const e = good();
    mutate(e);
    assert.throws(() => validateOrders(e, series), Error, `Fall ${i}`);
  }
});

test("Beleg escapt Kundendaten", () => {
  const extra = fresh();
  const c = addCustomer(extra, {
    name: "<script>alert(1)</script>",
    address: 'A & B\n"x"',
  });
  const o = addOrder(
    extra,
    { customer: c.id, qty: 1, unit: 4550, note: "<img onerror=x>" },
    "2026-05-01",
  );
  const html = receiptHtml(extra, series, o.id, "2026-05-02");
  assert.ok(!html.includes("<script>alert"));
  assert.ok(!html.includes("<img"));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /A &amp; B<br>&quot;x&quot;/);
  assert.match(html, /45,50 €/);
  assert.equal(parseMoney("45,5"), 4550);
  assert.throws(() => parseMoney("abc"), /Betrag/);
});

test("Oberfläche: kompletter Ablauf über Klicks", () => {
  const extra = fresh();
  const { root, ctx } = mount(extra);
  assert.equal(all(root, "form").length, 0);
  for (const b of all(root, "button")) {
    assert.equal(b.attrs.type, "button");
    assert.ok(!("data-action" in b.attrs));
  }

  btn(root, "Bestellung anlegen").fire("click");
  assert.match(root.children[1].textContent, /Name fehlt/);
  assert.equal(extra.orders?.customers.length ?? 0, 0);

  labelled(root, "Name").value = "<b>Fritz</b>";
  labelled(root, "Menge").value = "2";
  labelled(root, "Wunschlinie").value = "Carnica";
  labelled(root, "Liefertermin").value = "2026-05-20";
  labelled(root, "Preis je Königin (€)").value = "40";
  btn(root, "Bestellung anlegen").fire("click");
  assert.equal(ctx.saves.at(-1), "Bestellung B-2 für <b>Fritz</b> angelegt");
  assert.equal(extra.orders.orders[0].unit, 4000);
  const summary = all(root, "summary").find((s) =>
    s.textContent.startsWith("B-2"),
  );
  assert.match(summary.textContent, /überfällig/);
  // Kein HTML-Parsing: Name landet nur als Textknoten.
  assert.ok(all(root, "b").length === 0);

  btn(root, "Automatisch auffüllen").fire("click");
  assert.deepEqual(extra.orders.orders[0].reserved, ["4-2", "4-1"]);
  assert.ok(reserved(extra, "4-1"));
  btn(root, "Beleg drucken").fire("click");
  assert.match(printed.at(-1), /&lt;b&gt;Fritz&lt;\/b&gt;/);
  btn(root, "Abgeben").fire("click");
  assert.equal(extra.status["4-1"], "sold");
  assert.deepEqual(ctx.boxes, [null, null]);
  assert.match(ctx.saves.at(-1), /abgegeben/);

  const payment = all(root, "select").find(
    (s) =>
      s.value === "open" && s.children.some((o) => o.textContent === "Bezahlt"),
  );
  payment.value = "paid";
  payment.fire("change");
  assert.equal(extra.orders.orders[0].paid, "paid");
  assert.deepEqual(orderTasks(extra), []);
  assert.doesNotThrow(() => validateOrders(extra, series));
});
