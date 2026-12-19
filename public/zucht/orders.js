import { ru, noun } from "./language.js";
// Imker Zucht · Kunden, Bestellungen und Verkauf. Browser-ES-Modul ohne Abhängigkeiten.
// Daten liegen unter extra.orders = { v:1, seq, customers:[...], orders:[...] }.

const PAID = {
  open: ru ? "К оплате" : "Offen",
  partial: ru ? "Предоплата" : "Anzahlung",
  paid: ru ? "Оплачено" : "Bezahlt",
};
const MODE = {
  pickup: ru ? "Самовывоз" : "Abholung",
  ship: ru ? "Отправка" : "Versand",
};
const SHIP = {
  open: ru ? "Не упаковано" : "Nicht verpackt",
  packed: ru ? "Упаковано" : "Verpackt",
  sent: ru ? "Отправлено" : "Versendet",
  delivered: ru ? "Доставлено" : "Zugestellt",
};
const SHIP_BEFORE = ["open", "packed"];
const SHIP_AFTER = ["sent", "delivered"];
const STATE = {
  open: ru ? "Открыто" : "Offen",
  reserved: ru ? "Зарезервировано" : "Reserviert",
  handed: ru ? "Передано" : "Abgegeben",
  cancelled: ru ? "Отменено" : "Storniert",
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
  if (typeof v !== "string")
    fail(`${label}${ru ? ": ожидается текст." : ": Text erwartet."}`);
  v = v.trim();
  if (required && !v) fail(`${label}${ru ? " не указано." : " fehlt."}`);
  if (v.length > max)
    fail(
      `${label}${ru ? " слишком длинное (макс. " : " ist zu lang (max. "}${max}${ru ? " символов)." : " Zeichen)."}`,
    );
  return v;
};
export const isDate = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + "T00:00:00Z")) &&
  new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const dateOrEmpty = (v, label) => {
  v = v ?? "";
  if (v !== "" && !isDate(v))
    fail(`${label}${ru ? ": неверная дата." : ": ungültiges Datum."}`);
  return v;
};
const int = (v, min, max, label) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max)
    fail(
      `${label}${ru ? ": нужно целое число от " : ": ganze Zahl von "}${min}${ru ? " до " : " bis "}${max}${ru ? "." : " erwartet."}`,
    );
  return n;
};
const oneOf = (v, map, label) =>
  Object.hasOwn(map, v)
    ? v
    : fail(`${label}${ru ? ": недопустимое значение." : ": ungültiger Wert."}`);

export const money = (c) => `${(c / 100).toFixed(2).replace(".", ",")} €`;
export function parseMoney(s) {
  const t = String(s ?? "")
    .replace(/[\s€]/g, "")
    .replace(",", ".");
  if (t === "") return 0;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t))
    fail(
      ru
        ? "Укажите сумму числом, например 45,00."
        : "Betrag bitte als Zahl angeben, z. B. 45,00.",
    );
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
  fail(ru ? "Заказ не найден." : "Bestellung nicht gefunden.");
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
    ? `${key} · ${k.s.m}${ru ? " (серия " : " (Serie "}${k.s.id}${ru ? ") · Дочь " : ") · Tochter "}${k.num}`
    : `${key}${ru ? " · неизвестно" : " · unbekannt"}`;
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
    name: str(c.name, 100, ru ? "Имя" : "Name", true),
    contact: str(c.contact, 200, ru ? "Контакт" : "Kontakt"),
    address: str(c.address, 300, ru ? "Адрес" : "Adresse"),
    note: str(c.note, 500, ru ? "Заметка" : "Notiz"),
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
  const c =
    findCustomer(extra, id) ||
    fail(ru ? "Клиент не найден." : "Kunde nicht gefunden.");
  Object.assign(c, customerInput({ ...c, ...patch }));
  return c;
}

export function deleteCustomer(extra, id) {
  const d = data(extra);
  if (!findCustomer(extra, id))
    fail(ru ? "Клиент не найден." : "Kunde nicht gefunden.");
  if (d.orders.some((o) => o.customer === id))
    fail(
      ru
        ? "У клиента есть заказы, удалить его нельзя."
        : "Kunde hat Bestellungen und kann nicht gelöscht werden.",
    );
  d.customers = d.customers.filter((c) => c.id !== id);
}

export function addOrder(extra, input, today) {
  if (!findCustomer(extra, input.customer))
    fail(ru ? "Выберите клиента." : "Bitte einen Kunden wählen.");
  const o = {
    qty: int(input.qty ?? 1, 1, 999, ru ? "Количество" : "Menge"),
    line: str(input.line, 80, ru ? "Желаемая линия" : "Wunschlinie"),
    due: dateOrEmpty(input.due, ru ? "Срок поставки" : "Liefertermin"),
    unit: int(input.unit ?? 0, 0, 99999999, ru ? "Цена" : "Preis"),
    delivery: oneOf(
      input.delivery ?? "pickup",
      MODE,
      ru ? "Способ получения" : "Lieferart",
    ),
    note: str(input.note, 500, ru ? "Заметка" : "Notiz"),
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
  if (o.cancelled)
    fail(
      ru
        ? "Сначала снова откройте отменённый заказ."
        : "Stornierte Bestellung zuerst wieder öffnen.",
    );
  const next = { ...o };
  for (const [k, v] of Object.entries(patch)) {
    if (o.handed && ["qty", "line", "due", "delivery"].includes(k))
      fail(
        ru
          ? "После передачи изменить нельзя."
          : "Nach der Abgabe nicht mehr änderbar.",
      );
    if (k === "qty")
      next.qty = int(
        v,
        Math.max(1, o.reserved.length),
        999,
        ru
          ? "Количество (не меньше числа резервов)"
          : "Menge (mindestens Zahl der Reservierungen)",
      );
    else if (k === "line")
      next.line = str(v, 80, ru ? "Желаемая линия" : "Wunschlinie");
    else if (k === "due")
      next.due = dateOrEmpty(v, ru ? "Срок поставки" : "Liefertermin");
    else if (k === "unit")
      next.unit = int(v, 0, 99999999, ru ? "Цена" : "Preis");
    else if (k === "delivery")
      next.delivery = oneOf(v, MODE, ru ? "Способ получения" : "Lieferart");
    else if (k === "paid")
      next.paid = oneOf(v, PAID, ru ? "Оплата" : "Zahlung");
    else if (k === "deposit")
      next.deposit = int(v, 0, 99999999, ru ? "Предоплата" : "Anzahlung");
    else if (k === "ship")
      next.ship = oneOf(v, SHIP, ru ? "Статус отправки" : "Versandstatus");
    else if (k === "tracking")
      next.tracking = str(v, 100, ru ? "Трек-номер" : "Sendungsnummer");
    else if (k === "note") next.note = str(v, 500, ru ? "Заметка" : "Notiz");
    else fail(`${ru ? "Неизвестное поле " : "Unbekanntes Feld "}${k}.`);
  }
  if (
    next.ship !== o.ship &&
    !(o.handed ? SHIP_AFTER : SHIP_BEFORE).includes(next.ship)
  ) {
    fail(
      o.handed
        ? ru
          ? "После передачи: отправлено или доставлено."
          : "Nach der Abgabe: versendet oder zugestellt."
        : ru
          ? "До передачи: не упаковано или упаковано."
          : "Vor der Abgabe: nicht verpackt oder verpackt.",
    );
  }
  if (next.paid === "partial" && next.deposit > total(next))
    fail(
      ru
        ? "Предоплата больше общей суммы."
        : "Anzahlung ist höher als der Gesamtbetrag.",
    );
  Object.assign(o, next);
  return o;
}

export function reserve(extra, series, orderId, key) {
  const o = findOrder(extra, orderId);
  if (!active(o))
    fail(
      ru
        ? "Резервировать можно только для открытых заказов."
        : "Nur offene Bestellungen können reservieren.",
    );
  if (!keyInfo(series, key))
    fail(
      `${ru ? "Матка " : "Königin "}${key}${ru ? " не существует." : " existiert nicht."}`,
    );
  if (o.reserved.length >= o.qty)
    fail(
      ru
        ? "Весь заказ уже зарезервирован."
        : "Bestellmenge ist bereits vollständig reserviert.",
    );
  const st = extra?.status?.[key];
  if (BLOCKED.has(st))
    fail(
      `${ru ? "Матка " : "Königin "}${key}${ru ? " недоступна (" : " ist nicht verfügbar ("}${st === "lost" ? (ru ? "потеряна" : "verloren") : st === "sold" ? (ru ? "продана" : "verkauft") : ru ? "в семье" : "im Volk"}).`,
    );
  const other = data(extra).orders.find(
    (x) => !x.cancelled && x.reserved.includes(key),
  );
  if (other)
    fail(
      `${ru ? "Матка " : "Königin "}${key}${ru ? " уже закреплена за B-" : " ist bereits für B-"}${other.no}${ru ? "." : " reserviert."}`,
    );
  o.reserved.push(key);
}

export function release(extra, orderId, key) {
  const o = findOrder(extra, orderId);
  if (!active(o))
    fail(
      ru
        ? "Снять резерв можно только у открытых заказов."
        : "Reservierung kann nur bei offenen Bestellungen gelöst werden.",
    );
  if (!o.reserved.includes(key))
    fail(
      `${ru ? "Матка " : "Königin "}${key}${ru ? " здесь не зарезервирована." : " ist hier nicht reserviert."}`,
    );
  o.reserved = o.reserved.filter((k) => k !== key);
}

export function autoReserve(extra, series, laying, orderId) {
  const o = findOrder(extra, orderId);
  if (!active(o))
    fail(
      ru
        ? "Резервировать можно только для открытых заказов."
        : "Nur offene Bestellungen können reservieren.",
    );
  const free = candidates(extra, series, laying, orderId).filter(
    (c) => c.match,
  );
  const added = free.slice(0, o.qty - o.reserved.length).map((c) => c.key);
  if (!added.length)
    fail(
      o.line
        ? `${ru ? "Нет свободной дочери линии «" : "Keine freie Tochter der Linie „"}${o.line}${ru ? "»." : "“."}`
        : ru
          ? "Нет свободных дочерей."
          : "Keine freie Tochter verfügbar.",
    );
  o.reserved.push(...added);
  return added;
}

export function handOver(extra, boxes, orderId, today) {
  const o = findOrder(extra, orderId);
  if (!active(o)) fail(ru ? "Заказ не открыт." : "Bestellung ist nicht offen.");
  if (o.reserved.length !== o.qty)
    fail(
      `${ru ? "Сначала зарезервируйте всех маток: " : "Erst alle "}${o.qty}${ru ? " (" : " Königinnen reservieren ("}${o.reserved.length}${ru ? " в резерве)." : " reserviert)."}`,
    );
  const status = extra.status || (extra.status = {});
  for (const key of o.reserved) {
    if (BLOCKED.has(status[key]))
      fail(
        `${ru ? "Матка " : "Königin "}${key}${ru ? " уже недоступна." : " ist inzwischen nicht mehr verfügbar."}`,
      );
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
  if (!active(o))
    fail(
      ru
        ? "Отменить можно только открытые заказы."
        : "Nur offene Bestellungen können storniert werden.",
    );
  o.cancelled = true;
  o.reserved = [];
}

export function reopenOrder(extra, orderId) {
  const o = findOrder(extra, orderId);
  if (!o.cancelled)
    fail(ru ? "Заказ не отменён." : "Bestellung ist nicht storniert.");
  o.cancelled = false;
}

export function deleteOrder(extra, orderId) {
  const o = findOrder(extra, orderId);
  if (o.handed)
    fail(
      ru
        ? "Переданные заказы сохраняются как подтверждение."
        : "Abgegebene Bestellungen bleiben als Nachweis erhalten.",
    );
  if (o.reserved.length)
    fail(
      ru
        ? "Сначала снимите резервы или отмените заказ."
        : "Erst Reservierungen lösen oder stornieren.",
    );
  const d = data(extra);
  d.orders = d.orders.filter((x) => x !== o);
}

/** Prüft importierte Daten. Wirft bei Fehlern, sonst true. */
export function validateOrders(extra, series) {
  const d = extra?.orders;
  if (d === undefined) return true;
  if (!isObj(d))
    fail(
      ru
        ? "Данные заказов: ожидается объект."
        : "Bestelldaten: Objekt erwartet.",
    );
  if (d.v !== undefined && d.v !== 1)
    fail(
      ru
        ? "Данные заказов: неизвестная версия."
        : "Bestelldaten: unbekannte Version.",
    );
  if (!Number.isInteger(d.seq) || d.seq < 0)
    fail(
      ru
        ? "Данные заказов: недопустимый счётчик."
        : "Bestelldaten: Zähler ungültig.",
    );
  if (!Array.isArray(d.customers) || !Array.isArray(d.orders))
    fail(
      ru
        ? "Данные заказов: отсутствуют списки."
        : "Bestelldaten: Listen fehlen.",
    );
  const ids = new Set();
  const num = (id) => Number(id.slice(1));
  for (const c of d.customers) {
    if (
      !isObj(c) ||
      typeof c.id !== "string" ||
      !ID.test(c.id) ||
      c.id[0] !== "k"
    )
      fail(
        ru
          ? "Клиент: недопустимый идентификатор."
          : "Kunde: ungültige Kennung.",
      );
    if (ids.has(c.id))
      fail(
        `${ru ? "Клиент " : "Kunde "}${c.id}${ru ? " повторяется." : " doppelt."}`,
      );
    if (num(c.id) > d.seq)
      fail(
        `${ru ? "Клиент " : "Kunde "}${c.id}${ru ? ": идентификатор больше счётчика." : ": Kennung über Zähler."}`,
      );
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
      fail(
        ru
          ? "Заказ: недопустимый идентификатор."
          : "Bestellung: ungültige Kennung.",
      );
    const at = `${ru ? "Заказ " : "Bestellung "}${o.id}`;
    if (ids.has(o.id)) fail(`${at}${ru ? " повторяется." : " doppelt."}`);
    ids.add(o.id);
    if (o.no !== num(o.id) || o.no > d.seq)
      fail(
        `${at}${ru ? ": номер не совпадает." : ": Belegnummer passt nicht."}`,
      );
    if (!d.customers.some((c) => c.id === o.customer))
      fail(`${at}${ru ? ": клиент отсутствует." : ": Kunde fehlt."}`);
    int(o.qty, 1, 999, `${at}${ru ? " Количество" : " Menge"}`);
    if (typeof o.line !== "string" || o.line.length > 80)
      fail(
        `${at}${ru ? ": недопустимая желаемая линия." : ": Wunschlinie ungültig."}`,
      );
    if (o.due !== "" && !isDate(o.due))
      fail(
        `${at}${ru ? ": недопустимый срок поставки." : ": Liefertermin ungültig."}`,
      );
    int(o.unit, 0, 99999999, `${at}${ru ? " Цена" : " Preis"}`);
    int(o.deposit, 0, 99999999, `${at}${ru ? " Предоплата" : " Anzahlung"}`);
    oneOf(o.paid, PAID, `${at}${ru ? " Оплата" : " Zahlung"}`);
    oneOf(o.delivery, MODE, `${at}${ru ? " Способ получения" : " Lieferart"}`);
    oneOf(o.ship, SHIP, `${at}${ru ? " Статус отправки" : " Versandstatus"}`);
    for (const f of ["tracking", "note"])
      if (typeof o[f] !== "string" || o[f].length > 500)
        fail(`${at}: ${f}${ru ? " недопустимо." : " ungültig."}`);
    if (typeof o.cancelled !== "boolean")
      fail(
        `${at}${ru ? ": недопустимый статус отмены." : ": Stornostatus ungültig."}`,
      );
    if (o.handed !== null && !isDate(o.handed))
      fail(
        `${at}${ru ? ": недопустимая дата передачи." : ": Abgabedatum ungültig."}`,
      );
    if (o.handed && o.cancelled)
      fail(
        `${at}${ru ? ": одновременно передан и отменён." : ": gleichzeitig abgegeben und storniert."}`,
      );
    if (!isDate(o.created))
      fail(
        `${at}${ru ? ": недопустимая дата создания." : ": Anlagedatum ungültig."}`,
      );
    if (!Array.isArray(o.reserved) || o.reserved.length > o.qty)
      fail(
        `${at}${ru ? ": недопустимые резервы." : ": Reservierungen ungültig."}`,
      );
    if (o.handed && o.reserved.length !== o.qty)
      fail(
        `${at}${ru ? ": передача без полного резерва." : ": Abgabe ohne vollständige Reservierung."}`,
      );
    if (o.cancelled && o.reserved.length)
      fail(
        `${at}${ru ? ": отменён, но матки в резерве." : ": storniert, aber Königinnen reserviert."}`,
      );
    for (const k of o.reserved) {
      if (!keyInfo(series || [], k))
        fail(
          `${at}${ru ? ": Матка " : ": Königin "}${k}${ru ? " не существует." : " existiert nicht."}`,
        );
      if (used.has(k))
        fail(
          `${ru ? "Матка " : "Königin "}${k}${ru ? " зарезервирована дважды (" : " ist doppelt reserviert ("}${used.get(k)}${ru ? " и " : " und "}${o.id}).`,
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
    d.customers.find((c) => c.id === id)?.name ||
    (ru ? "Неизвестно" : "Unbekannt");
  const out = [];
  for (const o of d.orders) {
    if (o.cancelled) continue;
    const who = `B-${o.no} ${o.qty}× ${name(o.customer)}${o.line ? ` · ${o.line}` : ""}`;
    if (!o.handed) {
      if (o.due)
        out.push({
          date: o.due,
          title: `${o.delivery === "ship" ? (ru ? "Отправка" : "Versand") : ru ? "Передача" : "Abgabe"}: ${who}`,
        });
    } else if (outstanding(o) > 0) {
      out.push({
        date: o.handed,
        title: `${ru ? "Ожидается оплата: " : "Zahlung offen: "}${who} (${money(outstanding(o))})`,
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
    name: ru ? "Неизвестно" : "Unbekannt",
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
    : `<tr><td>${esc(`${o.qty}${ru ? "× Матка" : "× Königin"}${o.line ? ` · ${o.line}` : ""}${ru ? " (ещё не назначены)" : " (noch nicht zugeordnet)"}`)}</td><td class="r">${esc(money(o.unit))}${ru ? " / шт.</td></tr>" : " / Stück</td></tr>"}`;
  const paid =
    o.paid === "partial"
      ? `${ru ? "Предоплата " : "Anzahlung "}${money(o.deposit)}`
      : PAID[o.paid];
  const lines = [
    [ru ? "Дата квитанции" : "Belegdatum", fmtDate(o.handed || day(today))],
    [ru ? "Дата заказа" : "Bestellt am", fmtDate(o.created)],
    [ru ? "Срок поставки" : "Liefertermin", fmtDate(o.due) || "—"],
    [
      ru ? "Способ получения" : "Lieferart",
      MODE[o.delivery] +
        (o.delivery === "ship"
          ? ` · ${SHIP[o.ship]}${o.tracking ? `${ru ? " · Отправление " : " · Sendung "}${o.tracking}` : ""}`
          : ""),
    ],
    [ru ? "Статус" : "Status", STATE[orderState(o)]],
    [ru ? "Оплата" : "Zahlung", paid],
  ];
  return `<!DOCTYPE html><html lang="${ru ? "ru" : "de"}"><head><meta charset="utf-8"><title>${esc(`${ru ? "Квитанция B-" : "Beleg B-"}${o.no}`)}</title>
<style>body{font:14px/1.45 system-ui,sans-serif;margin:2rem;color:#222}h1{font-size:1.3rem}table{border-collapse:collapse;width:100%;margin:1rem 0}td,th{border-bottom:1px solid #ccc;padding:.35rem .2rem;text-align:left}.r{text-align:right}dl{display:grid;grid-template-columns:max-content 1fr;gap:.2rem 1rem}dt{color:#666}.small{color:#666;font-size:12px;margin-top:2rem}</style></head><body>
<h1>${esc(`${ru ? "Квитанция о передаче B-" : "Abgabebeleg B-"}${o.no}`)}</h1>
<p><strong>${esc(c.name)}</strong><br>${esc(c.address).replace(/\n/g, "<br>")}${c.contact ? `<br>${esc(c.contact)}` : ""}</p>
<dl>${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}${ru ? '</dl>\n<table><thead><tr><th>Матка</th><th class="r">Цена</th></tr></thead><tbody>' : '</dl>\n<table><thead><tr><th>Königin</th><th class="r">Preis</th></tr></thead><tbody>'}${rows}${ru ? "</tbody>\n<tfoot><tr><th>Итого (" : "</tbody>\n<tfoot><tr><th>Summe ("}${esc(o.qty)}${ru ? ' шт.)</th><th class="r">' : ' Stück)</th><th class="r">'}${esc(money(total(o)))}${ru ? '</th></tr><tr><td>Открыто</td><td class="r">' : '</th></tr><tr><td>Offen</td><td class="r">'}${esc(money(outstanding(o)))}</td></tr></tfoot></table>
${o.note ? `<p>${esc(o.note)}</p>` : ""}${ru ? '<p class="small">Создано в Imker Zucht. Не заменяет счёт.</p></body></html>' : '<p class="small">Erstellt mit Imker Zucht. Kein Ersatz für eine Rechnung.</p></body></html>'}`;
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
    edits: new Set(),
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
  const cname = (id) =>
    findCustomer(extra, id)?.name || (ru ? "Неизвестно" : "Unbekannt");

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

    E(
      "p",
      {},
      `${open.length}${ru ? noun(open.length, " открытый заказ", " открытых заказа", " открытых заказов") + " · " : open.length === 1 ? " offene Bestellung · " : " offene Bestellungen · "}${lockedCount}${ru ? noun(lockedCount, " матка", " матки", " маток") + " в резерве · " : lockedCount === 1 ? " Königin reserviert · " : " Königinnen reserviert · "}${money(due)}${ru ? " к оплате" : " offen"}${late ? ` · ${late}${ru ? " просрочено" : " überfällig"}` : ""}`,
    ),
  );

  // Neue Bestellung
  const listId = `zucht-lines-${Math.random().toString(36).slice(2, 8)}`;
  const lines = [...new Set(series.map((s) => s.m).filter(Boolean))];
  const custSel = E(
    "select",
    { "aria-label": ru ? "Клиент" : "Kunde", value: ui.newCustomer },
    E(
      "option",
      { value: "", selected: !ui.newCustomer },
      ru ? "Новый клиент …" : "Neuer Kunde …",
    ),
    [...d.customers]
      .sort((a, b) => a.name.localeCompare(b.name, "de"))
      .map((c) =>
        E("option", { value: c.id, selected: c.id === ui.newCustomer }, c.name),
      ),
  );
  const nName = input({
    placeholder: ru ? "Имя" : "Name",
    autocomplete: "off",
  });
  const nContact = input({
    placeholder: ru ? "Телефон или e-mail" : "Telefon oder E-Mail",
  });
  const nAddress = input({
    placeholder: ru ? "Адрес (для отправки)" : "Anschrift (für Versand)",
  });
  const newBox = E(
    "div",
    { class: "row", hidden: !!ui.newCustomer },
    field(ru ? "Имя" : "Name", nName),
    field(ru ? "Контакт" : "Kontakt", nContact),
    field(ru ? "Адрес" : "Anschrift", nAddress),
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
  const nLine = input({ list: listId, placeholder: ru ? "любая" : "beliebig" });
  const nDue = input({ type: "date" });
  const nUnit = input({ inputmode: "decimal", placeholder: "0,00" });
  const nMode = select(MODE, "pickup");
  const nNote = input({ placeholder: ru ? "необязательно" : "optional" });
  const create = () =>
    act(() => {
      const qty = int(nQty.value, 1, 999, ru ? "Количество" : "Menge");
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
        return `${ru ? "Заказ B-" : "Bestellung B-"}${o.no}${ru ? " для клиента " : " für "}${cname(customer)}${ru ? " создан" : " angelegt"}`;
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
    { class: "new-order" },
    E("h3", {}, ru ? "Новый заказ" : "Neue Bestellung"),
    E("div", { class: "row" }, field(ru ? "Клиент" : "Kunde", custSel)),
    newBox,
    E(
      "div",
      { class: "row" },
      field(ru ? "Количество" : "Menge", nQty),
      field(ru ? "Желаемая линия" : "Wunschlinie", nLine),
      field(ru ? "Срок поставки" : "Liefertermin", nDue),
      field(ru ? "Цена за матку (€)" : "Preis je Königin (€)", nUnit),
      field(ru ? "Способ получения" : "Lieferart", nMode),
    ),
    E("div", { class: "row" }, field(ru ? "Заметка" : "Notiz", nNote)),
    E(
      "datalist",
      { id: listId },
      lines.map((m) => E("option", { value: m })),
    ),
    E(
      "div",
      { class: "row" },
      button(ru ? "Создать заказ" : "Bestellung anlegen", "primary", create),
    ),
  );

  // Liste
  const filterSel = select(
    {
      active: ru ? "В работе" : "Zu erledigen",
      handed: ru ? "Передано" : "Abgegeben",
      cancelled: ru ? "Отменено" : "Storniert",
      all: ru ? "Все" : "Alle",
    },
    ui.filter,
    { "aria-label": ru ? "Фильтр" : "Filter" },
  );
  const search = input({
    type: "search",
    placeholder: ru ? "Клиент, линия, матка …" : "Kunde, Linie, Königin …",
    value: ui.q,
    "aria-label": ru ? "Поиск" : "Suche",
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
                ? ru
                  ? "Подходящих заказов нет."
                  : "Keine passenden Bestellungen."
                : ru
                  ? "Заказов пока нет."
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
        return `B-${o.no}: ${label}${ru ? " изменено" : " geändert"}`;
      });
    const same = (v) => v;
    const summary = E(
      "summary",
      {},
      `B-${o.no} · ${cname(o.customer)} · ${o.qty}× ${o.line || (ru ? "любая линия" : "beliebige Linie")} · ${o.due ? `${ru ? "до " : "bis "}${fmtDate(o.due)}` : ru ? "без срока" : "ohne Termin"} · ${STATE[st]}${late ? (ru ? " · просрочено" : " · überfällig") : ""} · ${o.paid === "paid" ? (ru ? "оплачено" : "bezahlt") : `${money(outstanding(o))}${ru ? " к оплате" : " offen"}`}`,
    );
    const body = [];
    body.push(
      E(
        "div",
        { class: "row" },
        field(
          ru ? "Количество" : "Menge",
          input({
            type: "number",
            min: Math.max(1, o.reserved.length),
            max: 999,
            value: String(o.qty),
            disabled: !pre,
            onchange: change("qty", Number, ru ? "Количество" : "Menge"),
          }),
        ),
        field(
          ru ? "Желаемая линия" : "Wunschlinie",
          input({
            value: o.line,
            list: listId,
            disabled: !pre,
            onchange: change(
              "line",
              same,
              ru ? "Желаемая линия" : "Wunschlinie",
            ),
          }),
        ),
        field(
          ru ? "Срок поставки" : "Liefertermin",
          input({
            type: "date",
            value: o.due,
            disabled: !pre,
            onchange: change(
              "due",
              same,
              ru ? "Срок поставки" : "Liefertermin",
            ),
          }),
        ),
        field(
          ru ? "Цена за матку (€)" : "Preis je Königin (€)",
          input({
            inputmode: "decimal",
            value: money(o.unit).replace(" €", ""),
            disabled: !editable,
            onchange: change("unit", parseMoney, ru ? "Цена" : "Preis"),
          }),
        ),
        field(
          ru ? "Способ получения" : "Lieferart",
          select(MODE, o.delivery, {
            disabled: !pre,
            onchange: change(
              "delivery",
              same,
              ru ? "Способ получения" : "Lieferart",
            ),
          }),
        ),
      ),
    );
    body.push(
      E(
        "div",
        { class: "row" },
        field(
          ru ? "Оплата" : "Zahlung",
          select(PAID, o.paid, {
            disabled: !editable,
            onchange: change("paid", same, ru ? "Оплата" : "Zahlung"),
          }),
        ),
        o.paid === "partial" &&
          field(
            ru ? "Предоплата (€)" : "Anzahlung (€)",
            input({
              inputmode: "decimal",
              value: money(o.deposit).replace(" €", ""),
              disabled: !editable,
              onchange: change(
                "deposit",
                parseMoney,
                ru ? "Предоплата" : "Anzahlung",
              ),
            }),
          ),
        E(
          "p",
          { class: "note" },
          `${ru ? "Итого " : "Summe "}${money(total(o))}${ru ? " · к оплате " : " · offen "}${money(outstanding(o))}`,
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
            ru ? "Статус отправки" : "Versandstatus",
            select(
              SHIP,
              o.ship,
              {
                disabled: !editable,
                onchange: change(
                  "ship",
                  same,
                  ru ? "Статус отправки" : "Versandstatus",
                ),
              },
              keys,
            ),
          ),
          field(
            ru ? "Трек-номер" : "Sendungsnummer",
            input({
              value: o.tracking,
              disabled: !editable,
              onchange: change(
                "tracking",
                same,
                ru ? "Трек-номер" : "Sendungsnummer",
              ),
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
          ru ? "Заметка" : "Notiz",
          input({
            value: o.note,
            disabled: !editable,
            onchange: change("note", same, ru ? "Заметка" : "Notiz"),
          }),
        ),
      ),
    );

    const edit = E(
      "details",
      { open: ui.edits.has(o.id) },
      E("summary", {}, ru ? "Заказ и оплата" : "Bestellung und Zahlung"),
      body.splice(0),
    );
    edit.addEventListener("toggle", () => {
      if (edit.open) ui.edits.add(o.id);
      else ui.edits.delete(o.id);
    });
    body.push(edit);
    // Reservierung
    body.push(
      E(
        "p",
        { class: "note" },
        o.handed
          ? `${ru ? "Передано " : "Abgegeben am "}${fmtDate(o.handed)}: ${o.reserved.length}${ru ? " маток" : " Königinnen"}`
          : o.cancelled
            ? ru
              ? "Отменено – резервов нет."
              : "Storniert – keine Reservierungen."
            : `${ru ? "Зарезервировано " : "Reserviert "}${o.reserved.length}${ru ? " из " : " von "}${o.qty}`,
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
            seriesLabel(series, key) +
              (laying.has(key)
                ? ru
                  ? " · с яйцекладкой"
                  : " · in Eilage"
                : ""),
          ),
          active(o) &&
            button(
              ru ? "Снять" : "Lösen",
              "secondary",
              () =>
                act(() => {
                  release(extra, o.id, key);
                  return `${ru ? "Резерв " : "Reservierung "}${key}${ru ? " снят" : " gelöst"}`;
                }),
              {
                "aria-label": `${ru ? "Резерв " : "Reservierung "}${key}${ru ? " снять" : " lösen"}`,
              },
            ),
        ),
      );
    }
    if (active(o) && o.reserved.length < o.qty) {
      const free = candidates(extra, series, laying, o.id);
      if (free.length) {
        const pick = E(
          "select",
          { "aria-label": ru ? "Выбрать дочь" : "Tochter wählen" },
          free.map((c) =>
            E(
              "option",
              { value: c.key },
              `${seriesLabel(series, c.key)}${c.laying ? (ru ? " · с яйцекладкой" : " · in Eilage") : ""}${c.watch ? (ru ? " · наблюдать" : " · beobachten") : ""}${c.match ? "" : ru ? " · другая линия" : " · andere Linie"}`,
            ),
          ),
        );
        body.push(
          E(
            "div",
            { class: "row" },
            field(ru ? "Дочь" : "Tochter", pick),
            button(ru ? "Зарезервировать" : "Reservieren", "secondary", () =>
              act(() => {
                reserve(extra, series, o.id, pick.value);
                return `${ru ? "Матка " : "Königin "}${pick.value}${ru ? " для B-" : " für B-"}${o.no}${ru ? " в резерве" : " reserviert"}`;
              }),
            ),
            button(
              ru ? "Заполнить автоматически" : "Automatisch auffüllen",
              "secondary",
              () =>
                act(() => {
                  const a = autoReserve(extra, series, laying, o.id);
                  return `${a.length}${ru ? " маток для B-" : " Königinnen für B-"}${o.no}${ru ? " в резерве" : " reserviert"}`;
                }),
            ),
          ),
        );
      } else
        body.push(
          E(
            "p",
            { class: "note" },
            ru ? "Нет свободных дочерей." : "Keine freie Tochter verfügbar.",
          ),
        );
    }

    // Aktionen
    const acts = [];
    if (active(o)) {
      acts.push(
        button(
          o.delivery === "ship"
            ? ru
              ? "Передать и отправить"
              : "Abgeben & versenden"
            : ru
              ? "Передать"
              : "Abgeben",
          "primary",
          () =>
            act(() => {
              if (
                !ask(
                  `B-${o.no}: ${o.reserved.length}${ru ? " маток — отметить как проданных?" : " Königinnen als verkauft markieren?"}`,
                )
              )
                return null;
              handOver(extra, ctx.boxes, o.id, today);
              return `B-${o.no}${ru ? " для клиента " : " an "}${cname(o.customer)}${ru ? " передан" : " abgegeben"}`;
            }),
          { disabled: o.reserved.length !== o.qty },
        ),
      );
    }
    acts.push(
      button(ru ? "Печать квитанции" : "Beleg drucken", "secondary", () =>
        act(() => {
          const w = doc.defaultView?.open("", "_blank");
          if (!w)
            fail(
              ru
                ? "Окно печати заблокировано. Разрешите всплывающие окна для печати квитанции."
                : "Druckfenster blockiert. Bitte Pop-ups für den Belegdruck erlauben.",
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
        button(ru ? "Отменить" : "Stornieren", "secondary", () =>
          act(() => {
            if (
              !ask(
                `B-${o.no}${ru ? " — отменить? Резервы освободятся." : " stornieren? Reservierungen werden frei."}`,
              )
            )
              return null;
            cancelOrder(extra, o.id);
            return `B-${o.no}${ru ? " отменён" : " storniert"}`;
          }),
        ),
      );
    if (o.cancelled)
      acts.push(
        button(ru ? "Открыть снова" : "Wieder öffnen", "secondary", () =>
          act(() => {
            reopenOrder(extra, o.id);
            return `B-${o.no}${ru ? " снова открыт" : " wieder geöffnet"}`;
          }),
        ),
      );
    if (!o.handed && !o.reserved.length)
      acts.push(
        button(ru ? "Удалить" : "Löschen", "secondary", () =>
          act(() => {
            if (
              !ask(
                `B-${o.no}${ru ? " — удалить окончательно?" : " endgültig löschen?"}`,
              )
            )
              return null;
            deleteOrder(extra, o.id);
            return `B-${o.no}${ru ? " удалён" : " gelöscht"}`;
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
          return `${ru ? "Клиент " : "Kunde "}${c.name}: ${label}${ru ? " изменено" : " geändert"}`;
        });
      return E(
        "details",
        {},
        E(
          "summary",
          {},
          `${c.name} · ${own.length}${ru ? " заказов · " : " Bestellungen · "}${money(own.reduce((n, o) => n + outstanding(o), 0))}${ru ? " к оплате" : " offen"}`,
        ),
        E(
          "div",
          { class: "row" },
          field(
            ru ? "Имя" : "Name",
            input({
              value: c.name,
              onchange: upd("name", ru ? "Имя" : "Name"),
            }),
          ),
          field(
            ru ? "Контакт" : "Kontakt",
            input({
              value: c.contact,
              onchange: upd("contact", ru ? "Контакт" : "Kontakt"),
            }),
          ),
          field(
            ru ? "Адрес" : "Anschrift",
            input({
              value: c.address,
              onchange: upd("address", ru ? "Адрес" : "Anschrift"),
            }),
          ),
          field(
            ru ? "Заметка" : "Notiz",
            input({
              value: c.note,
              onchange: upd("note", ru ? "Заметка" : "Notiz"),
            }),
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
              button(
                ru ? "Удалить клиента" : "Kunde löschen",
                "secondary",
                () =>
                  act(() => {
                    if (!ask(`${c.name}${ru ? " — удалить?" : " löschen?"}`))
                      return null;
                    deleteCustomer(extra, c.id);
                    return `${ru ? "Клиент " : "Kunde "}${c.name}${ru ? " удалён" : " gelöscht"}`;
                  }),
              ),
            ),
      );
    });
  const customers = E(
    "section",
    { class: "customers" },
    E("h3", {}, `${ru ? "Клиенты (" : "Kunden ("}${d.customers.length})`),
    cards.length
      ? cards
      : E(
          "p",
          { class: "note" },
          ru
            ? "Клиенты появляются с первым заказом."
            : "Kunden entstehen mit der ersten Bestellung.",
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
      E("h3", {}, ru ? "Заказы" : "Bestellungen"),
      E(
        "div",
        { class: "row" },
        field(ru ? "Показать" : "Anzeigen", filterSel),
        field(ru ? "Поиск" : "Suche", search),
      ),
      list,
    ),
    customers,
  );
}
