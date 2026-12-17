// Imker Zucht · Kunden, Bestellungen und Verkauf. Browser-ES-Modul ohne Abhängigkeiten.
// Daten liegen unter extra.orders = { v:1, seq, customers:[...], orders:[...] }.

const PAID = { open: "Offen", partial: "Anzahlung", paid: "Bezahlt" };
const MODE = { pickup: "Abholung", ship: "Versand" };
const SHIP = {
  open: "Nicht verpackt",
  packed: "Verpackt",
  sent: "Versendet",
  delivered: "Zugestellt",
};
const SHIP_BEFORE = ["open", "packed"];
const SHIP_AFTER = ["sent", "delivered"];
const STATE = {
  open: "Offen",
  reserved: "Reserviert",
  handed: "Abgegeben",
  cancelled: "Storniert",
};
const BLOCKED = new Set(["lost", "sold", "hive"]);
const KEY = /^[1-9]\d*-[1-9]\d*$/;
const ID = /^[kb][1-9]\d*$/;

const fail = (m) => {
  throw new Error(m);
};
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const str = (v, max, label, required = false) => {
  if (v === undefined || v === null) v = "";
  if (typeof v !== "string") fail(`${label}: Text erwartet.`);
  v = v.trim();
  if (required && !v) fail(`${label} fehlt.`);
  if (v.length > max) fail(`${label} ist zu lang (max. ${max} Zeichen).`);
  return v;
};
export const isDate = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + "T00:00:00Z")) &&
  new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const dateOrEmpty = (v, label) => {
  v = v ?? "";
  if (v !== "" && !isDate(v)) fail(`${label}: ungültiges Datum.`);
  return v;
};
const int = (v, min, max, label) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max)
    fail(`${label}: ganze Zahl von ${min} bis ${max} erwartet.`);
  return n;
};
const oneOf = (v, map, label) =>
  Object.hasOwn(map, v) ? v : fail(`${label}: ungültiger Wert.`);

export const money = (c) => `${(c / 100).toFixed(2).replace(".", ",")} €`;
export function parseMoney(s) {
  const t = String(s ?? "")
    .replace(/[\s€]/g, "")
    .replace(",", ".");
  if (t === "") return 0;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t))
    fail("Betrag bitte als Zahl angeben, z. B. 45,00.");
  return Math.round(Number(t) * 100);
}
export const fmtDate = (s) =>
  isDate(s) ? `${s.slice(8)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : "";
export const total = (o) => o.qty * o.unit;
export const outstanding = (o) =>
  o.cancelled || o.paid === "paid"
    ? 0
    : Math.max(0, total(o) - (o.paid === "partial" ? o.deposit : 0));
export const orderState = (o) =>
  o.cancelled
    ? "cancelled"
    : o.handed
      ? "handed"
      : o.reserved.length >= o.qty
        ? "reserved"
        : "open";
const active = (o) => !o.cancelled && !o.handed;
const pending = (o) =>
  active(o) ||
  (!o.cancelled &&
    (outstanding(o) > 0 || (o.delivery === "ship" && o.ship === "sent")));
const day = (t) => String(t || new Date().toISOString()).slice(0, 10);

export function ensure(extra) {
  if (!extra.orders) extra.orders = { v: 1, seq: 0, customers: [], orders: [] };
  return extra.orders;
}
const empty = { v: 1, seq: 0, customers: [], orders: [] };
const data = (extra) => extra?.orders || empty;
const findOrder = (extra, id) =>
  data(extra).orders.find((o) => o.id === id) ||
  fail("Bestellung nicht gefunden.");
const findCustomer = (extra, id) =>
  data(extra).customers.find((c) => c.id === id);

function keyInfo(series, key) {
  if (typeof key !== "string" || !KEY.test(key)) return null;
  const [id, num] = key.split("-").map(Number);
  const s = series.find((x) => x.id === id);
  return s && num <= s.count ? { s, num } : null;
}
const seriesLabel = (series, key) => {
  const k = keyInfo(series, key);
  return k
    ? `${key} · ${k.s.m} (Serie ${k.s.id}) · Tochter ${k.num}`
    : `${key} · unbekannt`;
};

/** Ist die Königin durch eine offene (nicht abgegebene, nicht stornierte) Bestellung gesperrt? */
export function reserved(extra, key) {
  return data(extra).orders.some((o) => active(o) && o.reserved.includes(key));
}

/** Freie Töchter für eine Bestellung, Wunschlinie und Eilage zuerst. */
export function candidates(extra, series, laying, orderId) {
  const o = orderId ? findOrder(extra, orderId) : null;
  const taken = new Set(
    data(extra)
      .orders.filter((x) => !x.cancelled)
      .flatMap((x) => x.reserved),
  );
  const status = extra?.status || {};
  const lay = laying || new Set();
  const want = (o?.line || "").toLowerCase();
  const out = [];
  for (const s of series) {
    if (s.archived) continue;
    for (let num = 1; num <= s.count; num++) {
      const key = `${s.id}-${num}`;
      if (taken.has(key) || BLOCKED.has(status[key])) continue;
      out.push({
        key,
        match: !want || String(s.m).toLowerCase().includes(want),
        laying: lay.has(key),
        watch: status[key] === "watch",
        id: s.id,
        num,
      });
    }
  }
  return out.sort(
    (a, b) =>
      b.match - a.match || b.laying - a.laying || a.id - b.id || a.num - b.num,
  );
}

function customerInput(c) {
  return {
    name: str(c.name, 100, "Name", true),
    contact: str(c.contact, 200, "Kontakt"),
    address: str(c.address, 300, "Adresse"),
    note: str(c.note, 500, "Notiz"),
  };
}

export function addCustomer(extra, input) {
  const clean = customerInput(input);
  const d = ensure(extra);
  const c = { id: `k${++d.seq}`, ...clean };
  d.customers.push(c);
  return c;
}

export function updateCustomer(extra, id, patch) {
  const c = findCustomer(extra, id) || fail("Kunde nicht gefunden.");
  Object.assign(c, customerInput({ ...c, ...patch }));
  return c;
}

export function deleteCustomer(extra, id) {
  const d = data(extra);
  if (!findCustomer(extra, id)) fail("Kunde nicht gefunden.");
  if (d.orders.some((o) => o.customer === id))
    fail("Kunde hat Bestellungen und kann nicht gelöscht werden.");
  d.customers = d.customers.filter((c) => c.id !== id);
}

export function addOrder(extra, input, today) {
  if (!findCustomer(extra, input.customer)) fail("Bitte einen Kunden wählen.");
  const o = {
    qty: int(input.qty ?? 1, 1, 999, "Menge"),
    line: str(input.line, 80, "Wunschlinie"),
    due: dateOrEmpty(input.due, "Liefertermin"),
    unit: int(input.unit ?? 0, 0, 99999999, "Preis"),
    delivery: oneOf(input.delivery ?? "pickup", MODE, "Lieferart"),
    note: str(input.note, 500, "Notiz"),
  };
  const d = ensure(extra);
  const no = ++d.seq;
  const order = {
    id: `b${no}`,
    no,
    customer: input.customer,
    ...o,
    paid: "open",
    deposit: 0,
    ship: "open",
    tracking: "",
    reserved: [],
    handed: null,
    cancelled: false,
    created: day(today),
  };
  d.orders.push(order);
  return order;
}

export function updateOrder(extra, id, patch) {
  const o = findOrder(extra, id);
  if (o.cancelled) fail("Stornierte Bestellung zuerst wieder öffnen.");
  const next = { ...o };
  for (const [k, v] of Object.entries(patch)) {
    if (o.handed && ["qty", "line", "due", "delivery"].includes(k))
      fail("Nach der Abgabe nicht mehr änderbar.");
    if (k === "qty")
      next.qty = int(
        v,
        Math.max(1, o.reserved.length),
        999,
        "Menge (mindestens Zahl der Reservierungen)",
      );
    else if (k === "line") next.line = str(v, 80, "Wunschlinie");
    else if (k === "due") next.due = dateOrEmpty(v, "Liefertermin");
    else if (k === "unit") next.unit = int(v, 0, 99999999, "Preis");
    else if (k === "delivery") next.delivery = oneOf(v, MODE, "Lieferart");
    else if (k === "paid") next.paid = oneOf(v, PAID, "Zahlung");
    else if (k === "deposit") next.deposit = int(v, 0, 99999999, "Anzahlung");
    else if (k === "ship") next.ship = oneOf(v, SHIP, "Versandstatus");
    else if (k === "tracking") next.tracking = str(v, 100, "Sendungsnummer");
    else if (k === "note") next.note = str(v, 500, "Notiz");
    else fail(`Unbekanntes Feld ${k}.`);
  }
  if (
    next.ship !== o.ship &&
    !(o.handed ? SHIP_AFTER : SHIP_BEFORE).includes(next.ship)
  ) {
    fail(
      o.handed
        ? "Nach der Abgabe: versendet oder zugestellt."
        : "Vor der Abgabe: nicht verpackt oder verpackt.",
    );
  }
  if (next.paid === "partial" && next.deposit > total(next))
    fail("Anzahlung ist höher als der Gesamtbetrag.");
  Object.assign(o, next);
  return o;
}

export function reserve(extra, series, orderId, key) {
  const o = findOrder(extra, orderId);
  if (!active(o)) fail("Nur offene Bestellungen können reservieren.");
  if (!keyInfo(series, key)) fail(`Königin ${key} existiert nicht.`);
  if (o.reserved.length >= o.qty)
    fail("Bestellmenge ist bereits vollständig reserviert.");
  const st = extra?.status?.[key];
  if (BLOCKED.has(st))
    fail(
      `Königin ${key} ist nicht verfügbar (${st === "lost" ? "verloren" : st === "sold" ? "verkauft" : "im Volk"}).`,
    );
  const other = data(extra).orders.find(
    (x) => !x.cancelled && x.reserved.includes(key),
  );
  if (other) fail(`Königin ${key} ist bereits für B-${other.no} reserviert.`);
  o.reserved.push(key);
}

export function release(extra, orderId, key) {
  const o = findOrder(extra, orderId);
  if (!active(o))
    fail("Reservierung kann nur bei offenen Bestellungen gelöst werden.");
  if (!o.reserved.includes(key))
    fail(`Königin ${key} ist hier nicht reserviert.`);
  o.reserved = o.reserved.filter((k) => k !== key);
}

export function autoReserve(extra, series, laying, orderId) {
  const o = findOrder(extra, orderId);
  if (!active(o)) fail("Nur offene Bestellungen können reservieren.");
  const free = candidates(extra, series, laying, orderId).filter(
    (c) => c.match,
  );
  const added = free.slice(0, o.qty - o.reserved.length).map((c) => c.key);
  if (!added.length)
    fail(
      o.line
        ? `Keine freie Tochter der Linie „${o.line}“.`
        : "Keine freie Tochter verfügbar.",
    );
  o.reserved.push(...added);
  return added;
}

export function handOver(extra, boxes, orderId, today) {
  const o = findOrder(extra, orderId);
  if (!active(o)) fail("Bestellung ist nicht offen.");
  if (o.reserved.length !== o.qty)
    fail(
      `Erst alle ${o.qty} Königinnen reservieren (${o.reserved.length} reserviert).`,
    );
  const status = extra.status || (extra.status = {});
  for (const key of o.reserved) {
    if (BLOCKED.has(status[key]))
      fail(`Königin ${key} ist inzwischen nicht mehr verfügbar.`);
  }
  for (const key of o.reserved) {
    status[key] = "sold";
    const [id, num] = key.split("-").map(Number);
    if (Array.isArray(boxes))
      boxes.forEach((b, i) => {
        if (b && b.id === id && b.num === num) boxes[i] = null;
      });
  }
  o.handed = day(today);
  if (o.delivery === "ship" && SHIP_BEFORE.includes(o.ship)) o.ship = "sent";
}

export function cancelOrder(extra, orderId) {
  const o = findOrder(extra, orderId);
  if (!active(o)) fail("Nur offene Bestellungen können storniert werden.");
  o.cancelled = true;
  o.reserved = [];
}

export function reopenOrder(extra, orderId) {
  const o = findOrder(extra, orderId);
  if (!o.cancelled) fail("Bestellung ist nicht storniert.");
  o.cancelled = false;
}

export function deleteOrder(extra, orderId) {
  const o = findOrder(extra, orderId);
  if (o.handed) fail("Abgegebene Bestellungen bleiben als Nachweis erhalten.");
  if (o.reserved.length) fail("Erst Reservierungen lösen oder stornieren.");
  const d = data(extra);
  d.orders = d.orders.filter((x) => x !== o);
}

/** Prüft importierte Daten. Wirft bei Fehlern, sonst true. */
export function validateOrders(extra, series) {
  const d = extra?.orders;
  if (d === undefined) return true;
  if (!isObj(d)) fail("Bestelldaten: Objekt erwartet.");
  if (d.v !== undefined && d.v !== 1) fail("Bestelldaten: unbekannte Version.");
  if (!Number.isInteger(d.seq) || d.seq < 0)
    fail("Bestelldaten: Zähler ungültig.");
  if (!Array.isArray(d.customers) || !Array.isArray(d.orders))
    fail("Bestelldaten: Listen fehlen.");
  const ids = new Set();
  const num = (id) => Number(id.slice(1));
  for (const c of d.customers) {
    if (
      !isObj(c) ||
      typeof c.id !== "string" ||
      !ID.test(c.id) ||
      c.id[0] !== "k"
    )
      fail("Kunde: ungültige Kennung.");
    if (ids.has(c.id)) fail(`Kunde ${c.id} doppelt.`);
    if (num(c.id) > d.seq) fail(`Kunde ${c.id}: Kennung über Zähler.`);
    ids.add(c.id);
    customerInput(c);
  }
  const used = new Map();
  for (const o of d.orders) {
    if (
      !isObj(o) ||
      typeof o.id !== "string" ||
      !ID.test(o.id) ||
      o.id[0] !== "b"
    )
      fail("Bestellung: ungültige Kennung.");
    const at = `Bestellung ${o.id}`;
    if (ids.has(o.id)) fail(`${at} doppelt.`);
    ids.add(o.id);
    if (o.no !== num(o.id) || o.no > d.seq)
      fail(`${at}: Belegnummer passt nicht.`);
    if (!d.customers.some((c) => c.id === o.customer))
      fail(`${at}: Kunde fehlt.`);
    int(o.qty, 1, 999, `${at} Menge`);
    if (typeof o.line !== "string" || o.line.length > 80)
      fail(`${at}: Wunschlinie ungültig.`);
    if (o.due !== "" && !isDate(o.due)) fail(`${at}: Liefertermin ungültig.`);
    int(o.unit, 0, 99999999, `${at} Preis`);
    int(o.deposit, 0, 99999999, `${at} Anzahlung`);
    oneOf(o.paid, PAID, `${at} Zahlung`);
    oneOf(o.delivery, MODE, `${at} Lieferart`);
    oneOf(o.ship, SHIP, `${at} Versandstatus`);
    for (const f of ["tracking", "note"])
      if (typeof o[f] !== "string" || o[f].length > 500)
        fail(`${at}: ${f} ungültig.`);
    if (typeof o.cancelled !== "boolean") fail(`${at}: Stornostatus ungültig.`);
    if (o.handed !== null && !isDate(o.handed))
      fail(`${at}: Abgabedatum ungültig.`);
    if (o.handed && o.cancelled)
      fail(`${at}: gleichzeitig abgegeben und storniert.`);
    if (!isDate(o.created)) fail(`${at}: Anlagedatum ungültig.`);
    if (!Array.isArray(o.reserved) || o.reserved.length > o.qty)
      fail(`${at}: Reservierungen ungültig.`);
    if (o.handed && o.reserved.length !== o.qty)
      fail(`${at}: Abgabe ohne vollständige Reservierung.`);
    if (o.cancelled && o.reserved.length)
      fail(`${at}: storniert, aber Königinnen reserviert.`);
    for (const k of o.reserved) {
      if (!keyInfo(series || [], k))
        fail(`${at}: Königin ${k} existiert nicht.`);
      if (used.has(k))
        fail(
          `Königin ${k} ist doppelt reserviert (${used.get(k)} und ${o.id}).`,
        );
      used.set(k, o.id);
    }
  }
  return true;
}

/** Offene Termine für Kalender/Aufgabenliste. */
export function orderTasks(extra) {
  const d = data(extra);
  const name = (id) =>
    d.customers.find((c) => c.id === id)?.name || "Unbekannt";
  const out = [];
  for (const o of d.orders) {
    if (o.cancelled) continue;
    const who = `B-${o.no} ${o.qty}× ${name(o.customer)}${o.line ? ` · ${o.line}` : ""}`;
    if (!o.handed) {
      if (o.due)
        out.push({
          date: o.due,
          title: `${o.delivery === "ship" ? "Versand" : "Abgabe"}: ${who}`,
        });
    } else if (outstanding(o) > 0) {
      out.push({
        date: o.handed,
        title: `Zahlung offen: ${who} (${money(outstanding(o))})`,
      });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

/** Vollständiges, escaptes HTML-Dokument des Abgabebelegs. */
export function receiptHtml(extra, series, orderId, today) {
  const o = findOrder(extra, orderId);
  const c = findCustomer(extra, o.customer) || {
    name: "Unbekannt",
    contact: "",
    address: "",
  };
  const rows = o.reserved.length
    ? o.reserved
        .map(
          (k) =>
            `<tr><td>${esc(seriesLabel(series, k))}</td><td class="r">${esc(money(o.unit))}</td></tr>`,
        )
        .join("")
    : `<tr><td>${esc(`${o.qty}× Königin${o.line ? ` · ${o.line}` : ""} (noch nicht zugeordnet)`)}</td><td class="r">${esc(money(o.unit))} / Stück</td></tr>`;
  const paid =
    o.paid === "partial" ? `Anzahlung ${money(o.deposit)}` : PAID[o.paid];
  const lines = [
    ["Belegdatum", fmtDate(o.handed || day(today))],
    ["Bestellt am", fmtDate(o.created)],
    ["Liefertermin", fmtDate(o.due) || "—"],
    [
      "Lieferart",
      MODE[o.delivery] +
        (o.delivery === "ship"
          ? ` · ${SHIP[o.ship]}${o.tracking ? ` · Sendung ${o.tracking}` : ""}`
          : ""),
    ],
    ["Status", STATE[orderState(o)]],
    ["Zahlung", paid],
  ];
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(`Beleg B-${o.no}`)}</title>
<style>body{font:14px/1.45 system-ui,sans-serif;margin:2rem;color:#222}h1{font-size:1.3rem}table{border-collapse:collapse;width:100%;margin:1rem 0}td,th{border-bottom:1px solid #ccc;padding:.35rem .2rem;text-align:left}.r{text-align:right}dl{display:grid;grid-template-columns:max-content 1fr;gap:.2rem 1rem}dt{color:#666}.small{color:#666;font-size:12px;margin-top:2rem}</style></head><body>
<h1>${esc(`Abgabebeleg B-${o.no}`)}</h1>
<p><strong>${esc(c.name)}</strong><br>${esc(c.address).replace(/\n/g, "<br>")}${c.contact ? `<br>${esc(c.contact)}` : ""}</p>
<dl>${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
<table><thead><tr><th>Königin</th><th class="r">Preis</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><th>Summe (${esc(o.qty)} Stück)</th><th class="r">${esc(money(total(o)))}</th></tr><tr><td>Offen</td><td class="r">${esc(money(outstanding(o)))}</td></tr></tfoot></table>
${o.note ? `<p>${esc(o.note)}</p>` : ""}<p class="small">Erstellt mit Imker Zucht. Kein Ersatz für eine Rechnung.</p></body></html>`;
}

// ───────────── Oberfläche ─────────────

const PROPS = new Set([
  "value",
  "checked",
  "open",
  "disabled",
  "hidden",
  "className",
  "selected",
]);
const UI = new WeakMap();

export function orders(root, ctx) {
  const doc = root.ownerDocument || document;
  const ui = UI.get(root) || {
    open: new Set(),
    filter: "active",
    q: "",
    newCustomer: "",
  };
  UI.set(root, ui);
  const extra = ctx.extra;
  const series = ctx.series || [];
  const laying = ctx.laying || new Set();
  const today = day(ctx.today);
  const d = data(extra);
  const cname = (id) => findCustomer(extra, id)?.name || "Unbekannt";

  const E = (tag, props = {}, ...kids) => {
    const e = doc.createElement(tag);
    for (const k of kids.flat())
      if (k != null && k !== false)
        e.append(typeof k === "string" ? doc.createTextNode(k) : k);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (PROPS.has(k)) e[k] = v;
      else e.setAttribute(k, v === true ? "" : String(v));
    }
    return e;
  };
  const button = (text, cls, onclick, extraProps = {}) =>
    E("button", { type: "button", class: cls, onclick, ...extraProps }, text);
  const field = (label, input) => E("label", {}, label, input);
  const input = (props) => E("input", { type: "text", ...props });
  const select = (map, value, props = {}, keys = Object.keys(map)) =>
    E(
      "select",
      { ...props, value },
      keys.map((k) => E("option", { value: k, selected: k === value }, map[k])),
    );
  const ask = (m) =>
    typeof doc.defaultView?.confirm === "function"
      ? doc.defaultView.confirm(m)
      : true;

  const notice = E("p", { class: "notice", role: "alert", hidden: true });
  const showError = (m) => {
    notice.textContent = m;
    notice.hidden = false;
  };
  const act = (fn) => {
    let msg;
    try {
      msg = fn();
    } catch (e) {
      showError(e.message);
      return;
    }
    if (msg) ctx.save(msg);
  };

  // Überblick
  const open = d.orders.filter(active);
  const lockedCount = open.reduce((n, o) => n + o.reserved.length, 0);
  const due = d.orders.reduce((n, o) => n + outstanding(o), 0);
  const late = open.filter((o) => o.due && o.due < today).length;
  const hero = E(
    "section",
    { class: "hero" },
    E("h2", {}, "Kunden & Bestellungen"),
    E(
      "p",
      {},
      `${open.length} offene Bestellungen · ${lockedCount} Königinnen reserviert · ${money(due)} offen${late ? ` · ${late} überfällig` : ""}`,
    ),
  );

  // Neue Bestellung
  const listId = `zucht-lines-${Math.random().toString(36).slice(2, 8)}`;
  const lines = [...new Set(series.map((s) => s.m).filter(Boolean))];
  const custSel = E(
    "select",
    { "aria-label": "Kunde", value: ui.newCustomer },
    E("option", { value: "", selected: !ui.newCustomer }, "Neuer Kunde …"),
    [...d.customers]
      .sort((a, b) => a.name.localeCompare(b.name, "de"))
      .map((c) =>
        E("option", { value: c.id, selected: c.id === ui.newCustomer }, c.name),
      ),
  );
  const nName = input({ placeholder: "Name", autocomplete: "off" });
  const nContact = input({ placeholder: "Telefon oder E-Mail" });
  const nAddress = input({ placeholder: "Anschrift (für Versand)" });
  const newBox = E(
    "div",
    { class: "row", hidden: !!ui.newCustomer },
    field("Name", nName),
    field("Kontakt", nContact),
    field("Anschrift", nAddress),
  );
  custSel.addEventListener("change", () => {
    ui.newCustomer = custSel.value;
    newBox.hidden = !!custSel.value;
  });
  const nQty = input({
    type: "number",
    min: 1,
    max: 999,
    value: "1",
    inputmode: "numeric",
  });
  const nLine = input({ list: listId, placeholder: "beliebig" });
  const nDue = input({ type: "date" });
  const nUnit = input({ inputmode: "decimal", placeholder: "0,00" });
  const nMode = select(MODE, "pickup");
  const nNote = input({ placeholder: "optional" });
  const create = () =>
    act(() => {
      const qty = int(nQty.value, 1, 999, "Menge");
      const unit = parseMoney(nUnit.value);
      let customer = custSel.value;
      const seq = data(extra).seq;
      if (!customer) {
        customerInput({
          name: nName.value,
          contact: nContact.value,
          address: nAddress.value,
        });
        customer = addCustomer(extra, {
          name: nName.value,
          contact: nContact.value,
          address: nAddress.value,
        }).id;
      }
      try {
        const o = addOrder(
          extra,
          {
            customer,
            qty,
            line: nLine.value,
            due: nDue.value,
            unit,
            delivery: nMode.value,
            note: nNote.value,
          },
          today,
        );
        ui.open.add(o.id);
        ui.newCustomer = customer;
        return `Bestellung B-${o.no} für ${cname(customer)} angelegt`;
      } catch (e) {
        if (!custSel.value) {
          deleteCustomer(extra, customer);
          extra.orders.seq = seq;
        }
        throw e;
      }
    });
  const newOrder = E(
    "section",
    {},
    E("h3", {}, "Neue Bestellung"),
    E("div", { class: "row" }, field("Kunde", custSel)),
    newBox,
    E(
      "div",
      { class: "row" },
      field("Menge", nQty),
      field("Wunschlinie", nLine),
      field("Liefertermin", nDue),
      field("Preis je Königin (€)", nUnit),
      field("Lieferart", nMode),
    ),
    E("div", { class: "row" }, field("Notiz", nNote)),
    E(
      "datalist",
      { id: listId },
      lines.map((m) => E("option", { value: m })),
    ),
    E("div", { class: "row" }, button("Bestellung anlegen", "primary", create)),
  );

  // Liste
  const filterSel = select(
    {
      active: "Zu erledigen",
      handed: "Abgegeben",
      cancelled: "Storniert",
      all: "Alle",
    },
    ui.filter,
    { "aria-label": "Filter" },
  );
  const search = input({
    type: "search",
    placeholder: "Kunde, Linie, Königin …",
    value: ui.q,
    "aria-label": "Suche",
  });
  const list = E("div", {});
  const renderList = () => {
    const q = ui.q.trim().toLowerCase();
    const shown = d.orders
      .filter(
        (o) =>
          ui.filter === "all" ||
          (ui.filter === "active"
            ? pending(o)
            : ui.filter === "handed"
              ? !!o.handed
              : o.cancelled),
      )
      .filter(
        (o) =>
          !q ||
          [
            `b-${o.no}`,
            cname(o.customer),
            o.line,
            o.note,
            o.tracking,
            ...o.reserved,
          ]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .sort(
        (a, b) =>
          (a.due || "9999").localeCompare(b.due || "9999") || a.no - b.no,
      );
    list.replaceChildren(
      ...(shown.length
        ? shown.map(card)
        : [
            E(
              "p",
              { class: "note" },
              d.orders.length
                ? "Keine passenden Bestellungen."
                : "Noch keine Bestellungen.",
            ),
          ]),
    );
  };
  filterSel.addEventListener("change", () => {
    ui.filter = filterSel.value;
    renderList();
  });
  search.addEventListener("input", () => {
    ui.q = search.value;
    renderList();
  });

  function card(o) {
    const st = orderState(o);
    const late = active(o) && o.due && o.due < today;
    const editable = !o.cancelled;
    const pre = !o.handed && editable;
    const change = (k, parse, label) => (ev) =>
      act(() => {
        updateOrder(extra, o.id, { [k]: parse(ev.target.value) });
        return `B-${o.no}: ${label} geändert`;
      });
    const same = (v) => v;
    const summary = E(
      "summary",
      {},
      `B-${o.no} · ${cname(o.customer)} · ${o.qty}× ${o.line || "beliebige Linie"} · ${o.due ? `bis ${fmtDate(o.due)}` : "ohne Termin"} · ${STATE[st]}${late ? " · überfällig" : ""} · ${o.paid === "paid" ? "bezahlt" : `${money(outstanding(o))} offen`}`,
    );
    const body = [];
    body.push(
      E(
        "div",
        { class: "row" },
        field(
          "Menge",
          input({
            type: "number",
            min: Math.max(1, o.reserved.length),
            max: 999,
            value: String(o.qty),
            disabled: !pre,
            onchange: change("qty", Number, "Menge"),
          }),
        ),
        field(
          "Wunschlinie",
          input({
            value: o.line,
            list: listId,
            disabled: !pre,
            onchange: change("line", same, "Wunschlinie"),
          }),
        ),
        field(
          "Liefertermin",
          input({
            type: "date",
            value: o.due,
            disabled: !pre,
            onchange: change("due", same, "Liefertermin"),
          }),
        ),
        field(
          "Preis je Königin (€)",
          input({
            inputmode: "decimal",
            value: money(o.unit).replace(" €", ""),
            disabled: !editable,
            onchange: change("unit", parseMoney, "Preis"),
          }),
        ),
        field(
          "Lieferart",
          select(MODE, o.delivery, {
            disabled: !pre,
            onchange: change("delivery", same, "Lieferart"),
          }),
        ),
      ),
    );
    body.push(
      E(
        "div",
        { class: "row" },
        field(
          "Zahlung",
          select(PAID, o.paid, {
            disabled: !editable,
            onchange: change("paid", same, "Zahlung"),
          }),
        ),
        o.paid === "partial" &&
          field(
            "Anzahlung (€)",
            input({
              inputmode: "decimal",
              value: money(o.deposit).replace(" €", ""),
              disabled: !editable,
              onchange: change("deposit", parseMoney, "Anzahlung"),
            }),
          ),
        E(
          "p",
          { class: "note" },
          `Summe ${money(total(o))} · offen ${money(outstanding(o))}`,
        ),
      ),
    );
    if (o.delivery === "ship") {
      const keys = o.handed ? SHIP_AFTER : SHIP_BEFORE;
      body.push(
        E(
          "div",
          { class: "row" },
          field(
            "Versandstatus",
            select(
              SHIP,
              o.ship,
              {
                disabled: !editable,
                onchange: change("ship", same, "Versandstatus"),
              },
              keys,
            ),
          ),
          field(
            "Sendungsnummer",
            input({
              value: o.tracking,
              disabled: !editable,
              onchange: change("tracking", same, "Sendungsnummer"),
            }),
          ),
        ),
      );
    }
    body.push(
      E(
        "div",
        { class: "row" },
        field(
          "Notiz",
          input({
            value: o.note,
            disabled: !editable,
            onchange: change("note", same, "Notiz"),
          }),
        ),
      ),
    );

    // Reservierung
    body.push(
      E(
        "p",
        { class: "note" },
        o.handed
          ? `Abgegeben am ${fmtDate(o.handed)}: ${o.reserved.length} Königinnen`
          : o.cancelled
            ? "Storniert – keine Reservierungen."
            : `Reserviert ${o.reserved.length} von ${o.qty}`,
      ),
    );
    for (const key of o.reserved) {
      body.push(
        E(
          "div",
          { class: "row" },
          E(
            "span",
            {},
            seriesLabel(series, key) + (laying.has(key) ? " · in Eilage" : ""),
          ),
          active(o) &&
            button(
              "Lösen",
              "secondary",
              () =>
                act(() => {
                  release(extra, o.id, key);
                  return `Reservierung ${key} gelöst`;
                }),
              { "aria-label": `Reservierung ${key} lösen` },
            ),
        ),
      );
    }
    if (active(o) && o.reserved.length < o.qty) {
      const free = candidates(extra, series, laying, o.id);
      if (free.length) {
        const pick = E(
          "select",
          { "aria-label": "Tochter wählen" },
          free.map((c) =>
            E(
              "option",
              { value: c.key },
              `${seriesLabel(series, c.key)}${c.laying ? " · in Eilage" : ""}${c.watch ? " · beobachten" : ""}${c.match ? "" : " · andere Linie"}`,
            ),
          ),
        );
        body.push(
          E(
            "div",
            { class: "row" },
            field("Tochter", pick),
            button("Reservieren", "secondary", () =>
              act(() => {
                reserve(extra, series, o.id, pick.value);
                return `Königin ${pick.value} für B-${o.no} reserviert`;
              }),
            ),
            button("Automatisch auffüllen", "secondary", () =>
              act(() => {
                const a = autoReserve(extra, series, laying, o.id);
                return `${a.length} Königinnen für B-${o.no} reserviert`;
              }),
            ),
          ),
        );
      } else
        body.push(E("p", { class: "note" }, "Keine freie Tochter verfügbar."));
    }

    // Aktionen
    const acts = [];
    if (active(o)) {
      acts.push(
        button(
          o.delivery === "ship" ? "Abgeben & versenden" : "Abgeben",
          "primary",
          () =>
            act(() => {
              if (
                !ask(
                  `B-${o.no}: ${o.reserved.length} Königinnen als verkauft markieren?`,
                )
              )
                return null;
              handOver(extra, ctx.boxes, o.id, today);
              return `B-${o.no} an ${cname(o.customer)} abgegeben`;
            }),
          { disabled: o.reserved.length !== o.qty },
        ),
      );
    }
    acts.push(
      button("Beleg drucken", "secondary", () =>
        act(() => {
          const w = doc.defaultView?.open("", "_blank");
          if (!w)
            fail(
              "Druckfenster blockiert. Bitte Pop-ups für den Belegdruck erlauben.",
            );
          w.document.open();
          w.document.write(receiptHtml(extra, series, o.id, today));
          w.document.close();
          w.focus();
          w.print();
          return null;
        }),
      ),
    );
    if (active(o))
      acts.push(
        button("Stornieren", "secondary", () =>
          act(() => {
            if (!ask(`B-${o.no} stornieren? Reservierungen werden frei.`))
              return null;
            cancelOrder(extra, o.id);
            return `B-${o.no} storniert`;
          }),
        ),
      );
    if (o.cancelled)
      acts.push(
        button("Wieder öffnen", "secondary", () =>
          act(() => {
            reopenOrder(extra, o.id);
            return `B-${o.no} wieder geöffnet`;
          }),
        ),
      );
    if (!o.handed && !o.reserved.length)
      acts.push(
        button("Löschen", "secondary", () =>
          act(() => {
            if (!ask(`B-${o.no} endgültig löschen?`)) return null;
            deleteOrder(extra, o.id);
            return `B-${o.no} gelöscht`;
          }),
        ),
      );
    body.push(E("div", { class: "row" }, acts));

    const det = E("details", { open: ui.open.has(o.id) }, summary, body);
    det.addEventListener("toggle", () => {
      if (det.open) ui.open.add(o.id);
      else ui.open.delete(o.id);
    });
    return det;
  }

  // Kunden
  const cards = [...d.customers]
    .sort((a, b) => a.name.localeCompare(b.name, "de"))
    .map((c) => {
      const own = d.orders.filter((o) => o.customer === c.id);
      const upd = (k, label) => (ev) =>
        act(() => {
          updateCustomer(extra, c.id, { [k]: ev.target.value });
          return `Kunde ${c.name}: ${label} geändert`;
        });
      return E(
        "details",
        {},
        E(
          "summary",
          {},
          `${c.name} · ${own.length} Bestellungen · ${money(own.reduce((n, o) => n + outstanding(o), 0))} offen`,
        ),
        E(
          "div",
          { class: "row" },
          field(
            "Name",
            input({ value: c.name, onchange: upd("name", "Name") }),
          ),
          field(
            "Kontakt",
            input({ value: c.contact, onchange: upd("contact", "Kontakt") }),
          ),
          field(
            "Anschrift",
            input({ value: c.address, onchange: upd("address", "Anschrift") }),
          ),
          field(
            "Notiz",
            input({ value: c.note, onchange: upd("note", "Notiz") }),
          ),
        ),
        own.length
          ? E(
              "p",
              { class: "note" },
              own.map((o) => `B-${o.no} (${STATE[orderState(o)]})`).join(", "),
            )
          : E(
              "div",
              { class: "row" },
              button("Kunde löschen", "secondary", () =>
                act(() => {
                  if (!ask(`${c.name} löschen?`)) return null;
                  deleteCustomer(extra, c.id);
                  return `Kunde ${c.name} gelöscht`;
                }),
              ),
            ),
      );
    });
  const customers = E(
    "section",
    {},
    E("h3", {}, `Kunden (${d.customers.length})`),
    cards.length
      ? cards
      : E(
          "p",
          { class: "note" },
          "Kunden entstehen mit der ersten Bestellung.",
        ),
  );

  renderList();
  root.replaceChildren(
    hero,
    notice,
    newOrder,
    E(
      "section",
      {},
      E("h3", {}, "Bestellungen"),
      E(
        "div",
        { class: "row" },
        field("Anzeigen", filterSel),
        field("Suche", search),
      ),
      list,
    ),
    customers,
  );
}
