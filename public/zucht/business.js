// Imker Zucht · Geschäft: Warteliste, Lieferprognose, Zuordnung offener
// Bestellungen zu geplanten Serien, Kosten/Erlös/Gewinn und Belegentwürfe.
// Browser-ES-Modul ohne Imports und Abhängigkeiten.
//
// Eigene Daten liegen ausschließlich unter extra.business:
// { v:1, seq, seller:{name,address,note}, waitlist:[...], allocations:[...],
//   costs:[...], docs:[...] }
// Bestellungen (extra.orders) und Serien werden nur gelesen, nie verändert.

let RU = false;
const t = (de, ru) => (RU ? ru : de);

/** Sprache für Fehlermeldungen der Datenfunktionen setzen (business() tut das selbst). */
export function setLanguage(ru) {
  RU = !!ru;
}

/** Tage nach Anlieferung auf der Belegstelle bis zur erwarteten Eilage (Schätzung). */
export const LAYING_DAYS = 21;
const BLOCKED = new Set(["lost", "sold", "hive"]);
const KINDS = ["invoice", "note"];
const ORDER_ID = /^b[1-9]\d*$/;
const KEY = /^[1-9]\d*-[1-9]\d*$/;

const fail = (m) => {
  throw new Error(m);
};
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const isDate = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + "T00:00:00Z")) &&
  new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
export const addDays = (iso, n) => {
  if (!isDate(iso)) return null;
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const day = (v) => {
  const s = String(v || new Date().toISOString()).slice(0, 10);
  return isDate(s) ? s : new Date().toISOString().slice(0, 10);
};
const str = (v, max, label, required = false) => {
  if (v === undefined || v === null) v = "";
  if (typeof v !== "string")
    fail(`${label}: ${t("Text erwartet.", "ожидается текст.")}`);
  v = v.trim();
  if (required && !v) fail(`${label} ${t("fehlt.", "не указано.")}`);
  if (v.length > max)
    fail(
      `${label} ${t("ist zu lang (max. ", "слишком длинное (макс. ")}${max}).`,
    );
  return v;
};
const int = (v, min, max, label) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max)
    fail(
      `${label}: ${t("ganze Zahl von ", "целое число от ")}${min}${t(" bis ", " до ")}${max}.`,
    );
  return n;
};
const only = (o, keys, label) => {
  for (const k of Object.keys(o))
    if (!keys.includes(k))
      fail(`${label}: ${t("unbekanntes Feld ", "неизвестное поле ")}${k}.`);
};

export const money = (c) =>
  `${c < 0 ? "−" : ""}${(Math.abs(c) / 100).toFixed(2).replace(".", ",")} €`;
export function parseMoney(s) {
  const v = String(s ?? "")
    .replace(/[\s€]/g, "")
    .replace(",", ".");
  if (v === "") return 0;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(v))
    fail(
      t(
        "Betrag bitte als Zahl angeben, z. B. 45,00.",
        "Укажите сумму числом, например 45,00.",
      ),
    );
  return Math.round(Number(v) * 100);
}
export const fmtDate = (s) =>
  isDate(s) ? `${s.slice(8)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : "";

// ───────────── Daten ─────────────

const EMPTY = () => ({
  v: 1,
  seq: 0,
  seller: { name: "", address: "", note: "" },
  waitlist: [],
  allocations: [],
  costs: [],
  docs: [],
});
export function ensure(extra) {
  if (!extra.business) extra.business = EMPTY();
  const b = extra.business;
  b.seller ||= { name: "", address: "", note: "" };
  for (const k of ["waitlist", "allocations", "costs", "docs"]) b[k] ||= [];
  return b;
}
const data = (extra) => {
  const b = extra?.business;
  const e = EMPTY();
  if (!isObj(b)) return e;
  return {
    ...e,
    seq: b.seq || 0,
    seller: isObj(b.seller) ? { ...e.seller, ...b.seller } : e.seller,
    waitlist: Array.isArray(b.waitlist) ? b.waitlist : [],
    allocations: Array.isArray(b.allocations) ? b.allocations : [],
    costs: Array.isArray(b.costs) ? b.costs : [],
    docs: Array.isArray(b.docs) ? b.docs : [],
  };
};
const orderData = (extra) => {
  const d = extra?.orders;
  return {
    orders: Array.isArray(d?.orders) ? d.orders.filter(isObj) : [],
    customers: Array.isArray(d?.customers) ? d.customers.filter(isObj) : [],
  };
};
const activeOrder = (o) => !o.cancelled && !o.handed;
const reservedOf = (o) => (Array.isArray(o.reserved) ? o.reserved : []);
const lineMatch = (want, s) =>
  !want ||
  String(s.m || "")
    .toLowerCase()
    .includes(String(want).toLowerCase());

/** Erwarteter Liefertermin (Eilage) einer Serie oder null. */
export function readyDate(s, extra) {
  const base =
    extra?.stations?.plans?.[s?.id]?.delivery ||
    (Array.isArray(s?.dates) ? s.dates[6] : null);
  return addDays(base, extra?.business?.leadDays ?? LAYING_DAYS);
}

/** Geschätzte Zahl verkaufsfähiger Königinnen einer Serie (ohne verlorene). */
export function supply(s, extra, laying) {
  if (!s || s.archived) return 0;
  const status = extra?.status || {};
  const lay = laying || new Set();
  const count = Number.isInteger(s.count) ? s.count : 0;
  const a = isObj(s.amount) ? s.amount : null;
  const pct = (k) => (a && Number.isFinite(a[k]) ? a[k] / 100 : 1);
  let base;
  if (s.done?.[4]) {
    let confirmed = 0;
    for (let i = 1; i <= count; i++) if (lay.has(`${s.id}-${i}`)) confirmed++;
    base = a ? Math.max(confirmed, Math.round(count * pct("laying"))) : count;
  } else if (a) {
    const accepted = s.done?.[1]
      ? (s.accepted || 0) - (s.damaged || 0)
      : (s.n || 0) * pct("acceptance");
    base = Math.round(accepted * pct("hatch") * pct("laying"));
  } else base = Number.isInteger(s.accepted) ? s.accepted : s.n || 0;
  let lost = 0;
  for (let i = 1; i <= count; i++)
    if (status[`${s.id}-${i}`] === "lost") lost++;
  return Math.max(0, base - lost);
}

/** Bereits fest gebundene Königinnen einer Serie (reserviert, verkauft, im Volk). */
function taken(s, extra) {
  const status = extra?.status || {};
  const keys = new Set();
  for (const o of orderData(extra).orders)
    if (!o.cancelled)
      for (const k of reservedOf(o)) if (k.startsWith(`${s.id}-`)) keys.add(k);
  for (let i = 1; i <= (s.count || 0); i++) {
    const st = status[`${s.id}-${i}`];
    if (st === "sold" || st === "hive") keys.add(`${s.id}-${i}`);
  }
  return keys.size;
}

/**
 * Wirksame Zuordnungen: je offener Bestellung höchstens die noch nicht
 * reservierte Menge, damit Reservierung und Planung nie doppelt zählen.
 */
export function allocations(extra, series) {
  const b = data(extra);
  const orders = new Map(orderData(extra).orders.map((o) => [o.id, o]));
  const available = new Map(
    series.map((s) => [s.id, Math.max(0, supply(s, extra) - taken(s, extra))]),
  );
  const left = new Map();
  return b.allocations.map((a) => {
    const o = orders.get(a.order);
    const s = series.find((x) => x.id === a.series);
    let stale = "";
    if (!o) stale = t("Bestellung fehlt", "заказ отсутствует");
    else if (o.cancelled) stale = t("storniert", "отменён");
    else if (o.handed) stale = t("abgegeben", "передан");
    else if (!s) stale = t("Serie fehlt", "серия отсутствует");
    else if (s.archived) stale = t("Serie archiviert", "серия в архиве");
    else if (!lineMatch(o.line, s))
      stale = t("Linie geändert", "Линия изменилась");
    else if (o.due && readyDate(s, extra) > o.due)
      stale = t("Termin überschritten", "Срок превышен");
    if (stale) return { ...a, eff: 0, stale };
    if (!left.has(o.id))
      left.set(o.id, Math.max(0, o.qty - reservedOf(o).length));
    const eff = Math.min(a.qty, left.get(o.id), available.get(s.id));
    available.set(s.id, available.get(s.id) - eff);
    left.set(o.id, left.get(o.id) - eff);
    return {
      ...a,
      eff,
      stale: eff ? "" : t("bereits reserviert", "уже зарезервировано"),
    };
  });
}

/** Freie Planmenge je Serie nach Reservierungen und bestätigten Zuordnungen. */
export function capacity(extra, series, laying) {
  const eff = allocations(extra, series);
  return series
    .filter((s) => !s.archived)
    .map((s) => {
      const total = supply(s, extra, laying);
      const bound = taken(s, extra);
      const planned = eff
        .filter((a) => a.series === s.id)
        .reduce((n, a) => n + a.eff, 0);
      return {
        id: s.id,
        m: s.m,
        ready: readyDate(s, extra),
        total,
        bound,
        planned,
        free: Math.max(0, total - bound - planned),
      };
    });
}

const byReady = (a, b) =>
  (a.ready || "9999-99-99").localeCompare(b.ready || "9999-99-99") ||
  a.id - b.id;
const byDue = (a, b) =>
  (a.due || "9999-99-99").localeCompare(b.due || "9999-99-99") || a.no - b.no;

/** Vorschau: offene Mengen nach Linie und Termin auf freie Serien verteilen. */
export function planAllocation(extra, series, laying) {
  const cap = capacity(extra, series, laying);
  const free = new Map(cap.map((c) => [c.id, c.free]));
  const eff = allocations(extra, series);
  const proposals = [];
  const unmet = [];
  for (const o of orderData(extra).orders.filter(activeOrder).sort(byDue)) {
    const planned = eff
      .filter((a) => a.order === o.id)
      .reduce((n, a) => n + a.eff, 0);
    let need = Math.max(0, o.qty - reservedOf(o).length - planned);
    if (!need) continue;
    const fits = cap
      .filter((c) => free.get(c.id) > 0)
      .filter((c) =>
        lineMatch(
          o.line,
          series.find((s) => s.id === c.id),
        ),
      )
      .filter((c) => !o.due || (c.ready && c.ready <= o.due))
      .sort(byReady);
    for (const c of fits) {
      if (!need) break;
      const q = Math.min(need, free.get(c.id));
      free.set(c.id, free.get(c.id) - q);
      need -= q;
      proposals.push({
        order: o.id,
        no: o.no,
        series: c.id,
        qty: q,
        ready: c.ready,
      });
    }
    if (need)
      unmet.push({
        order: o.id,
        no: o.no,
        missing: need,
        line: o.line || "",
        due: o.due || "",
      });
  }
  const signature = JSON.stringify(
    proposals.map((p) => [p.order, p.series, p.qty, p.ready]),
  );
  return { proposals, unmet, signature, free };
}

/** Bestätigt eine Vorschau. Wirft, wenn sie inzwischen veraltet ist. */
export function confirmAllocation(extra, series, laying, signature, today) {
  const plan = planAllocation(extra, series, laying);
  if (plan.signature !== signature)
    fail(
      t(
        "Vorschau ist veraltet. Bitte neu berechnen.",
        "Предпросмотр устарел. Пересчитайте.",
      ),
    );
  if (!plan.proposals.length)
    fail(t("Nichts zuzuordnen.", "Нечего распределять."));
  const b = ensure(extra);
  for (const p of plan.proposals) {
    const old = b.allocations.find(
      (a) => a.order === p.order && a.series === p.series,
    );
    if (old)
      old.qty = Math.min(
        999,
        (allocations(extra, series).find(
          (a) => a.order === p.order && a.series === p.series,
        )?.eff || 0) + p.qty,
      );
    else
      b.allocations.push({
        order: p.order,
        series: p.series,
        qty: p.qty,
        at: day(today),
      });
  }
  return plan.proposals.reduce((n, p) => n + p.qty, 0);
}

export function releaseAllocation(extra, order, seriesId) {
  const b = ensure(extra);
  const n = b.allocations.length;
  b.allocations = b.allocations.filter(
    (a) => !(a.order === order && a.series === seriesId),
  );
  if (b.allocations.length === n)
    fail(t("Zuordnung nicht gefunden.", "Назначение не найдено."));
}

/** Entfernt Zuordnungen, die nichts mehr bewirken. Gibt die Anzahl zurück. */
export function pruneAllocations(extra, series) {
  const b = ensure(extra);
  const eff = allocations(extra, series);
  const keep = b.allocations.filter((_, i) => eff[i].eff > 0);
  const removed = b.allocations.length - keep.length;
  b.allocations = keep;
  return removed;
}

/** Lieferprognose je offener Bestellung. */
export function orderForecast(extra, series) {
  const eff = allocations(extra, series);
  const ready = (id) =>
    readyDate(
      series.find((s) => s.id === id),
      extra,
    );
  return orderData(extra)
    .orders.filter(activeOrder)
    .sort(byDue)
    .map((o) => {
      const dates = [];
      for (const k of reservedOf(o)) dates.push(ready(Number(k.split("-")[0])));
      let planned = 0;
      for (const a of eff)
        if (a.order === o.id && a.eff) {
          planned += a.eff;
          dates.push(ready(a.series));
        }
      const covered = reservedOf(o).length + planned;
      const missing = Math.max(0, o.qty - covered);
      const known = dates.filter(Boolean).sort();
      const date =
        !missing && known.length === dates.length && known.length
          ? known[known.length - 1]
          : null;
      return {
        order: o.id,
        no: o.no,
        qty: o.qty,
        due: o.due || "",
        reserved: reservedOf(o).length,
        planned,
        missing,
        date,
        late: !!(date && o.due && date > o.due),
      };
    });
}

/** Lieferprognose der Warteliste: Bestellungen haben Vorrang, dann Reihenfolge. */
export function waitForecast(extra, series, laying) {
  const { free } = planAllocation(extra, series, laying);
  const b = data(extra);
  const list = [...b.waitlist].sort(
    (a, c) => a.since.localeCompare(c.since) || a.no - c.no,
  );
  return list.map((w, i) => {
    let need = w.qty;
    let date = null;
    const fits = series
      .filter((s) => !s.archived && free.get(s.id) > 0 && lineMatch(w.line, s))
      .map((s) => ({ id: s.id, ready: readyDate(s, extra) }))
      .sort(byReady);
    for (const c of fits) {
      if (!need) break;
      const q = Math.min(need, free.get(c.id));
      free.set(c.id, free.get(c.id) - q);
      need -= q;
      if (c.ready && (!date || c.ready > date)) date = c.ready;
    }
    return { id: w.id, pos: i + 1, missing: need, date: need ? null : date };
  });
}

// Warteliste
function waitInput(w) {
  return {
    name: str(w.name, 100, t("Name", "Имя"), true),
    contact: str(w.contact, 200, t("Kontakt", "Контакт")),
    line: str(w.line, 80, t("Wunschlinie", "Желаемая линия")),
    qty: int(w.qty ?? 1, 1, 999, t("Menge", "Количество")),
    note: str(w.note, 500, t("Notiz", "Заметка")),
  };
}
export function addWaiting(extra, input, today) {
  const clean = waitInput(input);
  const b = ensure(extra);
  const no = ++b.seq;
  const w = { id: `w${no}`, no, ...clean, since: day(today) };
  b.waitlist.push(w);
  return w;
}
export function removeWaiting(extra, id) {
  const b = ensure(extra);
  const n = b.waitlist.length;
  b.waitlist = b.waitlist.filter((w) => w.id !== id);
  if (n === b.waitlist.length)
    fail(t("Eintrag nicht gefunden.", "Запись не найдена."));
}

// Kosten
export function addCost(extra, series, input, today) {
  const sid = int(
    input.series,
    1,
    Number.MAX_SAFE_INTEGER,
    t("Serie", "Серия"),
  );
  if (!series.some((s) => s.id === sid))
    fail(t("Serie nicht gefunden.", "Серия не найдена."));
  const label = str(input.label, 80, t("Posten", "Статья"), true);
  const cents = int(input.cents, 1, 99999999, t("Betrag", "Сумма"));
  const date = input.date ? input.date : day(today);
  if (!isDate(date)) fail(t("Datum ungültig.", "Неверная дата."));
  const b = ensure(extra);
  const no = ++b.seq;
  const c = { id: `c${no}`, no, series: sid, label, cents, date };
  b.costs.push(c);
  return c;
}
export function removeCost(extra, id) {
  const b = ensure(extra);
  const n = b.costs.length;
  b.costs = b.costs.filter((c) => c.id !== id);
  if (n === b.costs.length)
    fail(t("Kosten nicht gefunden.", "Расход не найден."));
}

/** Kosten, Erlös und Gewinn je Serie und je Königin (Cent). */
export function economics(extra, series, laying) {
  const b = data(extra);
  const { orders } = orderData(extra);
  const eff = allocations(extra, series);
  return series.map((s) => {
    const cost = b.costs
      .filter((c) => c.series === s.id)
      .reduce((n, c) => n + c.cents, 0);
    const queens = [];
    for (const o of orders) {
      if (o.cancelled) continue;
      for (const k of reservedOf(o))
        if (k.startsWith(`${s.id}-`))
          queens.push({ key: k, order: o.no, price: o.unit, sold: !!o.handed });
    }
    queens.sort(
      (a, c) => Number(a.key.split("-")[1]) - Number(c.key.split("-")[1]),
    );
    let plannedQty = 0;
    let plannedRevenue = 0;
    for (const a of eff)
      if (a.series === s.id && a.eff) {
        const o = orders.find((x) => x.id === a.order);
        plannedQty += a.eff;
        plannedRevenue += a.eff * (o?.unit || 0);
      }
    const base = Math.max(s.count || 0, supply(s, extra, laying), 1);
    const perQueen = Math.round(cost / base);
    const realized = queens
      .filter((q) => q.sold)
      .reduce((n, q) => n + q.price, 0);
    const reservedRevenue = queens
      .filter((q) => !q.sold)
      .reduce((n, q) => n + q.price, 0);
    return {
      id: s.id,
      m: s.m,
      cost,
      perQueen,
      base,
      realized,
      expected: realized + reservedRevenue + plannedRevenue,
      profit: realized - cost,
      expectedProfit: realized + reservedRevenue + plannedRevenue - cost,
      plannedQty,
      queens: queens.map((q) => ({ ...q, profit: q.price - perQueen })),
    };
  });
}

// Belege
export function setSeller(extra, input) {
  const b = ensure(extra);
  b.seller = {
    name: str(input.name, 100, t("Absender", "Отправитель")),
    address: str(input.address, 300, t("Anschrift", "Адрес")),
    note: str(input.note, 300, t("Zusatz", "Примечание")),
  };
  return b.seller;
}

/** Legt einen Belegentwurf mit eingefrorenen Daten an (Rechnung oder Lieferschein). */
export function createDoc(extra, series, kind, orderId, today) {
  if (!KINDS.includes(kind))
    fail(t("Belegart ungültig.", "Неверный тип документа."));
  const { orders, customers } = orderData(extra);
  const o =
    orders.find((x) => x.id === orderId) ||
    fail(t("Bestellung nicht gefunden.", "Заказ не найден."));
  if (o.cancelled) fail(t("Stornierte Bestellung.", "Заказ отменён."));
  const c = customers.find((x) => x.id === o.customer) || {};
  const name = (k) => {
    const s = series.find((x) => x.id === Number(k.split("-")[0]));
    return `${t("Königin", "Матка")} ${k}${s ? ` · ${s.m}` : ""}`;
  };
  const res = reservedOf(o).filter((k) => KEY.test(k));
  const items = res.map((k) => ({ text: name(k), qty: 1, unit: o.unit }));
  const rest = o.qty - res.length;
  if (rest > 0)
    items.push({
      text: `${t("Königin", "Матка")}${o.line ? ` · ${o.line}` : ""}`.slice(
        0,
        120,
      ),
      qty: rest,
      unit: o.unit,
    });
  const b = ensure(extra);
  const no = ++b.seq;
  const d = {
    id: `d${no}`,
    no,
    kind,
    order: o.id,
    orderNo: o.no,
    date: day(today),
    seller: { ...b.seller },
    customer: {
      name: String(c.name || t("Unbekannt", "Неизвестно")).slice(0, 100),
      address: String(c.address || "").slice(0, 300),
      contact: String(c.contact || "").slice(0, 200),
    },
    items: items.map((i) => ({ ...i, text: i.text.slice(0, 120) })),
    deposit: o.paid === "partial" ? o.deposit || 0 : 0,
    paid: o.paid === "paid",
  };
  b.docs.push(d);
  return d;
}
function checkIssue(d) {
  const x = d.issue;
  if (
    !isObj(x) ||
    !isDate(x.day) ||
    x.day < d.date ||
    !isDate(x.delivered) ||
    x.delivered > x.day ||
    typeof x.number !== "string" ||
    !/^[-A-Za-z0-9._/]{1,48}$/.test(x.number)
  )
    fail(t("Nummer und Lieferdatum prüfen.", "Проверьте номер и дату."));
  if (
    !d.seller.name?.trim() ||
    !d.seller.address?.trim() ||
    !d.customer.name?.trim() ||
    !d.customer.address?.trim()
  )
    fail(
      t(
        "Vollständige Adressen ergänzen und neuen Entwurf erstellen.",
        "Укажите полные адреса и создайте новый черновик.",
      ),
    );
  if (d.kind === "invoice") {
    str(x.taxId, 80, t("Steuernummer", "Налоговый номер"), true);
    if (
      x.rate !== "small" &&
      (!Number.isInteger(x.rate) || x.rate <= 0 || x.rate > 10000)
    )
      fail(t("Besteuerung wählen.", "Укажите налоговый режим."));
  }
}
export function issueDoc(extra, id, issue) {
  const docs = extra.business?.docs || [];
  const d = docs.find((doc) => doc.id === id);
  if (
    !d ||
    d.issue ||
    docs.some((other) => other.issue?.number === issue.number)
  )
    fail(
      t(
        "Nummer bereits vergeben oder Beleg abgeschlossen.",
        "Номер уже занят или документ оформлен.",
      ),
    );
  checkIssue({ ...d, issue });
  d.issue = { ...issue };
  return d;
}
function printedIssue(d, sum) {
  const x = d.issue;
  if (!x) return "";
  const meta =
    "<p>" +
    t("Lieferdatum", "Дата поставки") +
    " · " +
    esc(fmtDate(x.delivered)) +
    "</p>";
  if (d.kind !== "invoice") return meta;
  const tax =
    x.rate === "small"
      ? t(
          "Steuerbefreiung für Kleinunternehmer gemäß § 19 UStG.",
          "Освобождение от НДС по § 19 UStG.",
        )
      : t("Netto", "Нетто") +
        " " +
        money(Math.round((sum * 10000) / (10000 + x.rate))) +
        " · " +
        t("USt.", "НДС") +
        " " +
        x.rate / 100 +
        " % · " +
        money(sum - Math.round((sum * 10000) / (10000 + x.rate)));
  return (
    meta +
    "<p>" +
    t("Steuernummer / USt-IdNr.", "Налоговый номер") +
    " · " +
    esc(x.taxId) +
    "</p><p>" +
    tax +
    "</p>"
  );
}
export function removeDoc(extra, id) {
  const b = ensure(extra);
  if (b.docs.some((d) => d.id === id && d.issue))
    fail(t("Abgeschlossener Beleg.", "Документ оформлен."));
  const n = b.docs.length;
  b.docs = b.docs.filter((d) => d.id !== id);
  if (n === b.docs.length)
    fail(t("Beleg nicht gefunden.", "Документ не найден."));
}

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const docTitle = (d) =>
  d.issue
    ? (d.kind === "invoice"
        ? t("Rechnung", "Счёт")
        : t("Lieferschein", "Накладная")) +
      " " +
      d.issue.number
    : d.kind === "invoice"
      ? `${t("Rechnungsentwurf", "Черновик счёта")} E-${d.no}`
      : `${t("Lieferschein-Entwurf", "Черновик накладной")} E-${d.no}`;

/** Druck-HTML ausschließlich aus den gespeicherten Belegdaten, alles escaped. */
export function docHtml(d) {
  const invoice = d.kind === "invoice";
  const sum = d.items.reduce((n, i) => n + i.qty * i.unit, 0);
  const rows = d.items
    .map(
      (i) =>
        `<tr><td>${esc(i.qty)}</td><td>${esc(i.text)}</td>${invoice ? `<td class="r">${esc(money(i.unit))}</td><td class="r">${esc(money(i.qty * i.unit))}</td>` : ""}</tr>`,
    )
    .join("");
  const addr = (p) =>
    [p.name, ...String(p.address || "").split("\n"), p.contact]
      .filter(Boolean)
      .map(esc)
      .join("<br>");
  const foot = invoice
    ? `<tfoot><tr><th colspan="3">${esc(t("Summe", "Итого"))}</th><th class="r">${esc(money(sum))}</th></tr>${d.deposit ? `<tr><td colspan="3">${esc(t("Anzahlung erhalten", "Получена предоплата"))}</td><td class="r">${esc(money(-d.deposit))}</td></tr>` : ""}<tr><td colspan="3">${esc(t("Offen", "К оплате"))}</td><td class="r">${esc(money(d.paid ? 0 : Math.max(0, sum - d.deposit)))}</td></tr></tfoot>`
    : "";
  return `<!DOCTYPE html><html lang="${RU ? "ru" : "de"}"><head><meta charset="utf-8"><title>${esc(docTitle(d))}</title>
<style>body{font:14px/1.45 system-ui,sans-serif;margin:2rem;color:#222}h1{font-size:1.3rem}.draft{border:2px solid #b00;color:#b00;padding:.4rem .6rem;font-weight:700}table{border-collapse:collapse;width:100%;margin:1rem 0}td,th{border-bottom:1px solid #ccc;padding:.35rem .2rem;text-align:left}.r{text-align:right}.cols{display:flex;gap:2rem;justify-content:space-between}.small{color:#666;font-size:12px;margin-top:2rem}</style></head><body>
${d.issue ? "" : `<p class="draft">${esc(t("ENTWURF – kein rechtsgültiger Beleg", "ЧЕРНОВИК – не является юридическим документом"))}</p>`}
<h1>${esc(docTitle(d))}</h1>
<div class="cols"><p>${addr(d.seller) || esc(t("Absender nicht angegeben", "Отправитель не указан"))}</p><p>${addr(d.customer)}</p></div>
<p>${esc(t("Datum", "Дата"))}: ${esc(fmtDate(d.issue?.day || d.date))} · ${esc(t("Bestellung", "Заказ"))} B-${esc(d.orderNo)}</p>
<table><thead><tr><th>${esc(t("Menge", "Кол-во"))}</th><th>${esc(t("Posten", "Позиция"))}</th>${invoice ? `<th class="r">${esc(t("Einzelpreis", "Цена"))}</th><th class="r">${esc(t("Betrag", "Сумма"))}</th>` : ""}</tr></thead><tbody>${rows}</tbody>${foot}</table>
${d.seller?.note ? `<p>${esc(d.seller.note)}</p>` : ""}${d.issue ? printedIssue(d, sum) : `<p class="small">${esc(t("Erstellt mit Imker Zucht als Entwurf. Keine Prüfung auf steuerliche oder rechtliche Pflichtangaben; vor Verwendung selbst prüfen und ergänzen.", "Черновик, созданный в Imker Zucht. Обязательные налоговые и юридические реквизиты не проверяются; проверьте и дополните перед использованием."))}</p>`}</body></html>`;
}

// ───────────── Prüfung ─────────────

/** Prüft extra.business streng. Wirft bei Fehlern, sonst true. Fehlende Daten sind erlaubt. */
export function validateBusiness(extra, series, boxes) {
  const b = extra?.business;
  if (b === undefined) return true;
  const L = t("Geschäftsdaten", "Бизнес-данные");
  if (!isObj(b)) fail(`${L}: ${t("Objekt erwartet.", "ожидается объект.")}`);
  if (series !== undefined && !Array.isArray(series))
    fail(`${L}: ${t("Serien ungültig.", "серии некорректны.")}`);
  if (boxes !== undefined && !Array.isArray(boxes))
    fail(`${L}: ${t("Kästchen ungültig.", "нуклеусы некорректны.")}`);
  if (
    b.leadDays !== undefined &&
    (!Number.isInteger(b.leadDays) || b.leadDays < 1 || b.leadDays > 120)
  )
    fail(t("Prognose prüfen", "Проверьте прогноз"));
  only(
    b,
    [
      "v",
      "seq",
      "leadDays",
      "seller",
      "waitlist",
      "allocations",
      "costs",
      "docs",
    ],
    L,
  );
  if (b.v !== 1)
    fail(`${L}: ${t("unbekannte Version.", "неизвестная версия.")}`);
  int(b.seq, 0, Number.MAX_SAFE_INTEGER, `${L} seq`);
  for (const k of ["waitlist", "allocations", "costs", "docs"])
    if (b[k] !== undefined && !Array.isArray(b[k]))
      fail(`${L}: ${k} ${t("ist keine Liste.", "не список.")}`);
  if (b.seller !== undefined) {
    if (!isObj(b.seller)) fail(`${L}: seller`);
    only(b.seller, ["name", "address", "note"], `${L} seller`);
    str(b.seller.name, 100, "seller.name");
    str(b.seller.address, 300, "seller.address");
    str(b.seller.note, 300, "seller.note");
  }
  const ids = new Set();
  const own = (x, prefix, label) => {
    if (
      !isObj(x) ||
      typeof x.id !== "string" ||
      !new RegExp(`^${prefix}[1-9]\\d*$`).test(x.id)
    )
      fail(`${label}: ${t("ungültige Kennung.", "неверный идентификатор.")}`);
    if (ids.has(x.id))
      fail(`${label} ${x.id} ${t("doppelt.", "повторяется.")}`);
    ids.add(x.id);
    if (x.no !== Number(x.id.slice(1)) || x.no > b.seq)
      fail(
        `${label} ${x.id}: ${t("Nummer passt nicht.", "номер не совпадает.")}`,
      );
  };
  const date = (v, label) =>
    isDate(v) || fail(`${label}: ${t("Datum ungültig.", "неверная дата.")}`);
  for (const w of b.waitlist || []) {
    own(w, "w", t("Warteliste", "Лист ожидания"));
    only(
      w,
      ["id", "no", "name", "contact", "line", "qty", "note", "since"],
      w.id,
    );
    const c = waitInput(w);
    for (const k of ["name", "contact", "line", "note"])
      if (w[k] !== undefined && w[k] !== c[k]) fail(`${w.id}: ${k}`);
    date(w.since, w.id);
  }
  const pairs = new Set();
  for (const a of b.allocations || []) {
    const label = t("Zuordnung", "Назначение");
    if (!isObj(a)) fail(label);
    only(a, ["order", "series", "qty", "at"], label);
    if (typeof a.order !== "string" || !ORDER_ID.test(a.order))
      fail(`${label}: ${t("Bestellung ungültig.", "заказ некорректен.")}`);
    int(
      a.series,
      1,
      Number.MAX_SAFE_INTEGER,
      `${label} ${t("Serie", "Серия")}`,
    );
    int(a.qty, 1, 999, `${label} ${t("Menge", "Количество")}`);
    date(a.at, label);
    const p = `${a.order}/${a.series}`;
    if (pairs.has(p)) fail(`${label} ${p} ${t("doppelt.", "повторяется.")}`);
    pairs.add(p);
  }
  for (const c of b.costs || []) {
    own(c, "c", t("Kosten", "Расход"));
    only(c, ["id", "no", "series", "label", "cents", "date"], c.id);
    int(c.series, 1, Number.MAX_SAFE_INTEGER, `${c.id} ${t("Serie", "Серия")}`);
    if (str(c.label, 80, `${c.id} ${t("Posten", "Статья")}`, true) !== c.label)
      fail(`${c.id}: label`);
    int(c.cents, 1, 99999999, `${c.id} ${t("Betrag", "Сумма")}`);
    date(c.date, c.id);
  }
  const issuedNumbers = new Set();
  for (const d of b.docs || []) {
    own(d, "d", t("Beleg", "Документ"));
    only(
      d,
      [
        "id",
        "no",
        "kind",
        "order",
        "orderNo",
        "date",
        "seller",
        "customer",
        "items",
        "deposit",
        "paid",
        "issue",
      ],
      d.id,
    );
    if (d.issue !== undefined) {
      checkIssue(d);
      if (issuedNumbers.has(d.issue.number))
        fail(t("Belegnummer doppelt", "Номер уже занят"));
      issuedNumbers.add(d.issue.number);
    }
    if (!KINDS.includes(d.kind))
      fail(`${d.id}: ${t("Belegart ungültig.", "неверный тип.")}`);
    if (
      typeof d.order !== "string" ||
      !ORDER_ID.test(d.order) ||
      d.orderNo !== Number(d.order.slice(1))
    )
      fail(`${d.id}: ${t("Bestellung ungültig.", "заказ некорректен.")}`);
    date(d.date, d.id);
    if (!isObj(d.seller) || !isObj(d.customer))
      fail(`${d.id}: ${t("Anschrift fehlt.", "нет адреса.")}`);
    only(d.seller, ["name", "address", "note"], `${d.id} seller`);
    only(d.customer, ["name", "address", "contact"], `${d.id} customer`);
    str(d.seller.name, 100, `${d.id} seller.name`);
    str(d.seller.address, 300, `${d.id} seller.address`);
    str(d.seller.note, 300, `${d.id} seller.note`);
    str(d.customer.name, 100, `${d.id} customer.name`, true);
    str(d.customer.address, 300, `${d.id} customer.address`);
    str(d.customer.contact, 200, `${d.id} customer.contact`);
    if (!Array.isArray(d.items) || !d.items.length || d.items.length > 999)
      fail(`${d.id}: ${t("Posten fehlen.", "нет позиций.")}`);
    for (const i of d.items) {
      if (!isObj(i)) fail(`${d.id}: item`);
      only(i, ["text", "qty", "unit"], `${d.id} item`);
      str(i.text, 120, `${d.id} item.text`, true);
      int(i.qty, 1, 999, `${d.id} item.qty`);
      int(i.unit, 0, 99999999, `${d.id} item.unit`);
    }
    int(d.deposit, 0, 99999999, `${d.id} deposit`);
    if (typeof d.paid !== "boolean") fail(`${d.id}: paid`);
  }
  return true;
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

/**
 * Rendert die Geschäftsansicht in root.
 * id > 0 hebt eine Serie hervor (öffnet Kosten & Gewinn gefiltert auf diese Serie).
 */
export function business(root, ctx, id = 0) {
  RU = !!ctx.ru;
  const doc = root.ownerDocument || document;
  const ui = UI.get(root) || { open: id ? "money" : "", preview: null };
  UI.set(root, ui);
  const extra = ctx.extra;
  const series = Array.isArray(ctx.series) ? ctx.series : [];
  const laying = ctx.laying || new Set();
  const today = day(ctx.today);
  const b = data(extra);
  const { orders, customers } = orderData(extra);
  const cname = (cid) =>
    customers.find((c) => c.id === cid)?.name || t("Unbekannt", "Неизвестно");
  const sname = (sid) => {
    const s = series.find((x) => x.id === sid);
    return s
      ? `${t("Serie", "Серия")} ${sid} · ${s.m}`
      : `${t("Serie", "Серия")} ${sid}`;
  };

  const E = (tag, props = {}, ...kids) => {
    const e = doc.createElement(tag);
    for (const k of kids.flat())
      if (k != null && k !== false)
        e.append(typeof k === "string" ? doc.createTextNode(k) : k);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (PROPS.has(k)) e[k] = v;
      else e.setAttribute(k, v === true ? "" : String(v));
    }
    return e;
  };
  const button = (text, cls, onclick) =>
    E("button", { type: "button", class: cls, onclick }, text);
  const field = (label, input) => E("label", {}, label, input);
  const input = (props) => E("input", { type: "text", ...props });
  const ask = (m) =>
    typeof doc.defaultView?.confirm === "function"
      ? doc.defaultView.confirm(m)
      : true;
  const notice = E("p", { class: "notice", role: "alert", hidden: true });
  const act = (fn) => {
    let msg;
    try {
      msg = fn();
    } catch (e) {
      notice.textContent = e.message;
      notice.hidden = false;
      return;
    }
    if (msg) ctx.save(msg);
  };
  const step = (key, title, ...body) => {
    const d = E(
      "details",
      { open: ui.open === key },
      E("summary", {}, title),
      ...body,
    );
    d.addEventListener("toggle", () => {
      if (d.open) ui.open = key;
      else if (ui.open === key) ui.open = "";
    });
    return d;
  };
  const line = (...parts) => E("p", { class: "row" }, ...parts);
  const empty = (text) => E("p", { class: "note" }, text);

  // Überblick
  const open = orders.filter(activeOrder);
  const fc = orderForecast(extra, series);
  const missing = fc.reduce((n, f) => n + f.missing, 0);
  const late = fc.filter((f) => f.late).length;
  const hero = E(
    "section",
    { class: "hero" },

    E(
      "p",
      {},
      `${open.length} ${t("offene Bestellungen", "открытых заказов")} · ${missing} ${t("ohne Serie", "без серии")} · ${b.waitlist.length} ${t("wartend", "в ожидании")}${late ? ` · ${late} ${t("verspätet", "с опозданием")}` : ""}`,
    ),
  );

  // 1 · Warteliste
  const wf = new Map(waitForecast(extra, series, laying).map((w) => [w.id, w]));
  const wName = input({ autocomplete: "off" });
  const wContact = input({});
  const wLine = input({ placeholder: t("beliebig", "любая") });
  const wQty = input({
    type: "number",
    min: 1,
    max: 999,
    value: "1",
    inputmode: "numeric",
  });
  const wait = step(
    "wait",
    `1 · ${t("Warteliste", "Лист ожидания")} (${b.waitlist.length})`,
    ...[...b.waitlist]
      .sort((a, c) => a.since.localeCompare(c.since) || a.no - c.no)
      .map((w) => {
        const f = wf.get(w.id);
        return line(
          E("b", {}, `${f.pos}. ${w.name}`),
          E(
            "span",
            {},
            `${w.qty}× ${w.line || t("beliebig", "любая")}${w.contact ? ` · ${w.contact}` : ""}`,
          ),
          E(
            "small",
            {},
            f.date
              ? `${t("ca. ", "ок. ")}${fmtDate(f.date)}`
              : `${t("noch ", "не хватает ")}${f.missing}`,
          ),
          button(t("Erledigt", "Готово"), "secondary", () =>
            act(() => {
              if (
                !ask(
                  `${w.name} ${t("von der Warteliste nehmen?", "убрать из листа ожидания?")}`,
                )
              )
                return "";
              removeWaiting(extra, w.id);
              return `${t("Warteliste: ", "Лист ожидания: ")}${w.name} ${t("entfernt", "удалён")}`;
            }),
          ),
        );
      }),
    E(
      "div",
      { class: "row" },
      field(t("Name", "Имя"), wName),
      field(t("Kontakt", "Контакт"), wContact),
      field(t("Linie", "Линия"), wLine),
      field(t("Menge", "Кол-во"), wQty),
    ),
    button(t("Auf Warteliste", "В лист ожидания"), "primary", () =>
      act(() => {
        const w = addWaiting(
          extra,
          {
            name: wName.value,
            contact: wContact.value,
            line: wLine.value,
            qty: wQty.value,
          },
          today,
        );
        ui.open = "wait";
        return `${t("Warteliste: ", "Лист ожидания: ")}${w.name} ${t("eingetragen", "добавлен")}`;
      }),
    ),
  );

  // 2 · Lieferprognose
  const cap = capacity(extra, series, laying).sort(byReady);
  const days = input({
    type: "number",
    min: 1,
    max: 120,
    value: String(extra.business?.leadDays ?? LAYING_DAYS),
  });
  const forecastStep = step(
    "forecast",
    `2 · ${t("Lieferprognose", "Прогноз поставки")}`,
    field(
      t(
        "Schätzung · Tage ab Anlieferung bis Eilage",
        "Оценка · дней от доставки до яйцекладки",
      ),
      days,
    ),
    button(t("Prognose anpassen", "Обновить прогноз"), "secondary", () =>
      act(() => {
        const n = int(days.value, 1, 120, t("Tage", "Дней"));
        ensure(extra).leadDays = n;
        ui.preview = null;
        ui.open = "forecast";
        return t("Lieferprognose angepasst", "Прогноз обновлён");
      }),
    ),
    ...(fc.length
      ? fc.map((f) =>
          line(
            E("b", {}, `B-${f.no}`),
            E(
              "span",
              {},
              `${f.qty}× · ${f.reserved} ${t("res.", "рез.")} · ${f.planned} ${t("gepl.", "план.")}${f.missing ? ` · ${f.missing} ${t("offen", "открыто")}` : ""}`,
            ),
            E(
              "small",
              {},
              f.date
                ? `${fmtDate(f.date)}${f.late ? t(" · nach Termin", " · после срока") : ""}`
                : "—",
            ),
          ),
        )
      : [empty(t("Keine offenen Bestellungen.", "Открытых заказов нет."))]),
    ...cap.map((c) =>
      line(
        E("b", {}, sname(c.id)),
        E(
          "span",
          {},
          `${c.total} ${t("erw.", "ожид.")} · ${c.bound} ${t("gebunden", "занято")} · ${c.planned} ${t("gepl.", "план.")} · ${c.free} ${t("frei", "свободно")}`,
        ),
        E("small", {}, c.ready ? fmtDate(c.ready) : "—"),
      ),
    ),
    ctx.go
      ? button(t("Bestellungen öffnen", "Открыть заказы"), "secondary", () =>
          ctx.go(5, 2),
        )
      : null,
  );

  // 3 · Zuordnung
  const eff = allocations(extra, series);
  const stale = eff.filter((a) => !a.eff).length;
  const pv = ui.preview;
  const assign = step(
    "assign",
    `3 · ${t("Serien zuordnen", "Распределить по сериям")}`,
    ...eff
      .filter((a) => a.eff)
      .map((a) =>
        line(
          E("b", {}, `B-${a.order.slice(1)} → ${sname(a.series)}`),
          E("span", {}, `${a.eff}×`),
          button(t("Lösen", "Снять"), "secondary", () =>
            act(() => {
              releaseAllocation(extra, a.order, a.series);
              ui.preview = null;
              return `B-${a.order.slice(1)}: ${t("Zuordnung gelöst", "назначение снято")}`;
            }),
          ),
        ),
      ),
    stale
      ? button(
          `${t("Veraltete entfernen", "Удалить устаревшие")} (${stale})`,
          "secondary",
          () =>
            act(
              () =>
                `${pruneAllocations(extra, series)} ${t("veraltete Zuordnungen entfernt", "устаревших назначений удалено")}`,
            ),
        )
      : null,
    pv
      ? E(
          "div",
          {},
          E("h3", {}, t("Vorschau", "Предпросмотр")),
          ...(pv.proposals.length
            ? pv.proposals.map((p) =>
                line(
                  E("b", {}, `B-${p.no} → ${sname(p.series)}`),
                  E("span", {}, `${p.qty}×`),
                  E("small", {}, p.ready ? fmtDate(p.ready) : "—"),
                ),
              )
            : [
                empty(
                  t(
                    "Keine passende freie Serie.",
                    "Нет подходящей свободной серии.",
                  ),
                ),
              ]),
          ...pv.unmet.map((u) =>
            line(
              E("b", {}, `B-${u.no}`),
              E(
                "span",
                {},
                `${u.missing}× ${t("ohne Serie", "без серии")}${u.line ? ` · ${u.line}` : ""}${u.due ? ` · ${t("bis ", "до ")}${fmtDate(u.due)}` : ""}`,
              ),
            ),
          ),
          E(
            "div",
            { class: "row" },
            pv.proposals.length
              ? button(t("Bestätigen", "Подтвердить"), "primary", () =>
                  act(() => {
                    const n = confirmAllocation(
                      extra,
                      series,
                      laying,
                      pv.signature,
                      today,
                    );
                    ui.preview = null;
                    return `${n} ${t("Königinnen geplanten Serien zugeordnet", "маток распределено по сериям")}`;
                  }),
                )
              : null,
            button(t("Verwerfen", "Отменить"), "secondary", () => {
              ui.preview = null;
              business(root, ctx, id);
            }),
          ),
        )
      : button(
          t("Vorschau berechnen", "Рассчитать предпросмотр"),
          "primary",
          () => {
            ui.preview = planAllocation(extra, series, laying);
            ui.open = "assign";
            business(root, ctx, id);
          },
        ),
  );

  // 4 · Kosten & Gewinn
  const eco = economics(extra, series, laying).filter(
    (e) => !id || e.id === id,
  );
  const cSeries = E(
    "select",
    {
      "aria-label": t("Serie", "Серия"),
      value: String(id || series[0]?.id || ""),
    },
    series
      .filter((s) => !id || s.id === id)
      .map((s) =>
        E(
          "option",
          { value: String(s.id), selected: s.id === id },
          sname(s.id),
        ),
      ),
  );
  const cLabel = input({
    placeholder: t("z. B. Belegstelle", "напр. случной пункт"),
  });
  const cAmount = input({ inputmode: "decimal", placeholder: "0,00" });
  const moneyStep = step(
    "money",
    `4 · ${t("Kosten & Gewinn", "Расходы и прибыль")}`,
    ...eco.map((e) =>
      E(
        "details",
        {},
        E(
          "summary",
          {},
          `${sname(e.id)} · ${money(e.profit)} (${t("erw. ", "ожид. ")}${money(e.expectedProfit)})`,
        ),
        line(
          E(
            "span",
            {},
            `${t("Kosten", "Расходы")} ${money(e.cost)} · ${money(e.perQueen)} ${t("je Königin", "на матку")} (${e.base})`,
          ),
        ),
        line(
          E(
            "span",
            {},
            `${t("Erlös", "Выручка")} ${money(e.realized)} · ${t("erwartet", "ожидается")} ${money(e.expected)}${e.plannedQty ? ` · ${e.plannedQty} ${t("geplant", "в плане")}` : ""}`,
          ),
        ),
        ...b.costs
          .filter((c) => c.series === e.id)
          .map((c) =>
            line(
              E("span", {}, `${fmtDate(c.date)} · ${c.label}`),
              E("b", {}, money(c.cents)),
              button(t("Löschen", "Удалить"), "secondary", () =>
                act(() => {
                  if (!ask(`${c.label} ${t("löschen?", "удалить?")}`))
                    return "";
                  removeCost(extra, c.id);
                  return `${t("Kosten gelöscht: ", "Расход удалён: ")}${c.label}`;
                }),
              ),
            ),
          ),
        ...e.queens.map((q) =>
          line(
            E(
              "span",
              {},
              `${q.key} · B-${q.order}${q.sold ? "" : t(" · reserviert", " · резерв")}`,
            ),
            E("b", {}, money(q.profit)),
          ),
        ),
      ),
    ),
    series.length
      ? E(
          "div",
          { class: "row" },
          field(t("Serie", "Серия"), cSeries),
          field(t("Posten", "Статья"), cLabel),
          field(t("Betrag (€)", "Сумма (€)"), cAmount),
          button(t("Kosten erfassen", "Добавить расход"), "primary", () =>
            act(() => {
              const c = addCost(
                extra,
                series,
                {
                  series: Number(cSeries.value),
                  label: cLabel.value,
                  cents: parseMoney(cAmount.value),
                },
                today,
              );
              ui.open = "money";
              return `${sname(c.series)}: ${c.label} ${money(c.cents)}`;
            }),
          ),
        )
      : empty(t("Noch keine Serien.", "Серий пока нет.")),
  );

  // 5 · Belege
  const sName = input({ value: b.seller.name });
  const sAddr = input({ value: b.seller.address });
  const sNote = input({
    value: b.seller.note,
    placeholder: t("z. B. Steuerhinweis", "напр. налоговая пометка"),
  });
  const docOrders = orders
    .filter((o) => !o.cancelled)
    .sort((a, c) => c.no - a.no);
  const dOrder = E(
    "select",
    { "aria-label": t("Bestellung", "Заказ"), value: docOrders[0]?.id ?? "" },
    docOrders.map((o) =>
      E("option", { value: o.id }, `B-${o.no} · ${cname(o.customer)}`),
    ),
  );
  const print = (d) => {
    const w = doc.defaultView?.open?.("", "_blank");
    if (!w) {
      notice.textContent = t(
        "Druckfenster blockiert.",
        "Окно печати заблокировано.",
      );
      notice.hidden = false;
      return;
    }
    w.document.open();
    w.document.write(docHtml(d));
    w.document.close();
    w.focus?.();
    w.print?.();
  };
  const make = (kind) => () =>
    act(() => {
      const d = createDoc(extra, series, kind, dOrder.value, today);
      ui.open = "docs";
      return `${docTitle(d)} · B-${d.orderNo}`;
    });
  function finishDoc(d) {
    if (d.issue) return null;
    const number = input({ maxLength: 48 }),
      delivered = input({
        type: "date",
        value: orders.find((o) => o.id === d.order)?.handed || "",
        max: today,
      });
    const taxId = input({ maxLength: 80 }),
      rate = input({ type: "number", min: "0.01", max: "100", step: "0.01" });
    const small = input({ type: "checkbox" });
    small.addEventListener("change", () => {
      rate.disabled = small.checked;
    });
    return E(
      "details",
      {},
      E("summary", {}, t("Ausstellen", "Оформить")),
      field(t("Eindeutige Belegnummer", "Номер документа"), number),
      field(t("Lieferdatum", "Дата поставки"), delivered),
      ...(d.kind === "invoice"
        ? [
            field(t("Steuernummer / USt-IdNr.", "Налоговый номер"), taxId),
            field(t("Im Preis enthaltene USt. (%)", "НДС в цене (%)"), rate),
            field(
              t("Steuerbefreiung nach § 19 UStG", "Освобождение по § 19 UStG"),
              small,
            ),
          ]
        : []),
      button(t("Beleg ausstellen", "Оформить документ"), "primary", () =>
        act(() => {
          if (
            !ask(
              t(
                "Daten und Nummer geprüft? Der Beleg bleibt gespeichert.",
                "Данные проверены? Документ сохранится.",
              ),
            )
          )
            return "";
          const saved = issueDoc(extra, d.id, {
            number: number.value.trim(),
            day: today,
            delivered: delivered.value,
            ...(d.kind === "invoice"
              ? {
                  taxId: taxId.value.trim(),
                  rate: small.checked
                    ? "small"
                    : Math.round(Number(rate.value) * 100),
                }
              : {}),
          });
          ui.open = "docs";
          return docTitle(saved);
        }),
      ),
    );
  }
  const docs = step(
    "docs",
    `5 · ${t("Belege", "Документы")}`,
    E(
      "p",
      { class: "notice" },
      t(
        "Preise inklusive Steuer. Vor dem Ausstellen prüfen. Kein E-Rechnungsformat.",
        "Цены с налогом. Проверьте перед выпуском. Только печать или PDF.",
      ),
    ),
    E(
      "div",
      { class: "row" },
      field(t("Absender", "Отправитель"), sName),
      field(t("Anschrift", "Адрес"), sAddr),
      field(t("Zusatz", "Примечание"), sNote),
    ),
    button(t("Absender speichern", "Сохранить отправителя"), "secondary", () =>
      act(() => {
        setSeller(extra, {
          name: sName.value,
          address: sAddr.value,
          note: sNote.value,
        });
        ui.open = "docs";
        return t("Absender gespeichert", "Отправитель сохранён");
      }),
    ),
    docOrders.length
      ? E(
          "div",
          { class: "row" },
          field(t("Bestellung", "Заказ"), dOrder),
          button(t("Rechnung", "Счёт"), "primary", make("invoice")),
          button(t("Lieferschein", "Накладная"), "secondary", make("note")),
        )
      : empty(
          t("Keine Bestellungen für Belege.", "Нет заказов для документов."),
        ),
    ...[...b.docs]
      .sort((a, c) => c.no - a.no)
      .map((d) =>
        line(
          E("b", {}, docTitle(d)),
          E(
            "span",
            {},
            `${fmtDate(d.date)} · B-${d.orderNo} · ${d.customer.name}`,
          ),
          button(t("Drucken", "Печать"), "secondary", () => print(d)),
          finishDoc(d),
          !d.issue &&
            button(t("Löschen", "Удалить"), "secondary", () =>
              act(() => {
                if (!ask(`${docTitle(d)} ${t("löschen?", "удалить?")}`))
                  return "";
                removeDoc(extra, d.id);
                return `${docTitle(d)} ${t("gelöscht", "удалён")}`;
              }),
            ),
        ),
      ),
  );

  root.replaceChildren(
    hero,
    notice,
    wait,
    forecastStep,
    assign,
    moneyStep,
    docs,
  );
  ctx.present?.();
}
