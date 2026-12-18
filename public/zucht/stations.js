import { ru } from "./language.js";
// Begattung: Stand, Belegstelle, Besamung. Lokal in ctx.extra.stations, ohne Abhängigkeiten.
// Datenmodell:
// stations = { profiles: [Profil], plans: { [serienId]: Plan } }
// Profil = { id, kind, name, place, url, stay, late, checklist: [Text], verified: Datum|null, note }
// Plan   = { kind, profile: id|null, delivery: Datum|null, extended, delivered, returned, ready: Datum|null,
//            done: [Checklistentext], boxes: [Position], appts: [{ id, date, title, done }] }

export const KINDS = {
  stand: {
    name: ru ? "Спаривание на пасеке" : "Standbegattung",
    in: ru ? "Установка на пасеке" : "Aufstellung am Stand",
    out: ru ? "Проверка яйцекладки" : "Eilage-Kontrolle",
    stay: 21,
    late: 0,
  },
  beleg: {
    name: ru ? "Случной пункт" : "Belegstelle",
    in: ru ? "Доставка" : "Anlieferung",
    out: ru ? "Забор" : "Abholung",
    stay: 14,
    late: 7,
  },
  besamung: {
    name: ru ? "Осеменение" : "Besamung",
    in: ru ? "Дата осеменения" : "Besamungstermin",
    out: ru ? "Возврат" : "Rückgabe",
    stay: 1,
    late: 0,
  },
};
const INF = "9999-12-31";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const isDay = (v) =>
  typeof v === "string" &&
  DAY.test(v) &&
  !Number.isNaN(Date.parse(v + "T00:00:00Z")) &&
  new Date(v + "T00:00:00Z").toISOString().startsWith(v);
export const addDays = (d, n) =>
  d === INF
    ? INF
    : new Date(Date.parse(d + "T00:00:00Z") + n * 864e5)
        .toISOString()
        .slice(0, 10);
const day = (v) => String(v || "").slice(0, 10);
const fmt = (d) =>
  isDay(d)
    ? new Intl.DateTimeFormat(ru ? "ru-RU" : "de-DE", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(d + "T00:00:00Z"))
    : ru
      ? "открыто"
      : "offen";
const uid = (p) =>
  p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const label = (s) =>
  `${ru ? "Серия " : "Serie "}${s.id}${s.m ? ` (${s.m})` : ""}`;
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");

export function parsePositions(text, max) {
  const out = new Set();
  for (const part of String(text)
    .split(/[,;\s]+/)
    .filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m)
      throw new Error(
        `${ru ? "«" : "„"}${part}${ru ? "» — недопустимое место нуклеуса." : "“ ist keine Kästchenposition."}`,
      );
    const a = +m[1],
      b = m[2] ? +m[2] : a;
    if (a < 1 || b < a || b > max)
      throw new Error(
        `${ru ? "Места должны быть в диапазоне от 1 до " : "Positionen müssen zwischen 1 und "}${max}${ru ? "." : " liegen."}`,
      );
    for (let i = a; i <= b; i++) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}

function profileOf(st, plan) {
  return (
    (plan.profile && st.profiles.find((p) => p.id === plan.profile)) || null
  );
}

/** Zeitraum, in dem eine Serie ihre Kästchen belegt: sicher und im ungünstigsten Fall. */
export function stationWindow(st, plan, s) {
  const prof = profileOf(st, plan);
  const k = KINDS[plan.kind];
  const start = plan.delivery || s.dates[6];
  const pickup = addDays(start, prof ? prof.stay : k.stay);
  const late = addDays(pickup, prof ? prof.late : k.late);
  const free = plan.ready ? addDays(plan.ready, -1) : null;
  return {
    start,
    pickup,
    late,
    due: plan.extended ? late : pickup,
    end: free || plan.returned || (plan.extended ? late : pickup),
    worst: free || (plan.returned ? INF : late),
  };
}

const overlap = (a1, a2, b1, b2) => a1 <= b2 && b1 <= a2;

/** Konflikte der Kästchenreservierungen einer Serie. level: sicher | möglich | belegt */
export function stationConflicts(extra, series, boxes, id, today) {
  const st = extra && extra.stations;
  const plan = st && st.plans[id];
  const s = series.find((x) => x.id === id);
  if (!plan || !s) return [];
  const w = stationWindow(st, plan, s);
  const out = [];
  for (const box of plan.boxes) {
    for (const o of series) {
      const op = o.id !== id && !o.archived && st.plans[o.id];
      if (!op || !op.boxes.includes(box)) continue;
      const ow = stationWindow(st, op, o);
      if (overlap(w.start, w.end, ow.start, ow.end))
        out.push({
          box,
          other: o.id,
          level: "sicher",
          text: `${ru ? "Нуклеус " : "Kästchen "}${box}${ru ? ": двойная занятость с " : ": Doppelbelegung mit "}${label(o)}`,
        });
      else if (overlap(w.start, w.worst, ow.start, ow.worst))
        out.push({
          box,
          other: o.id,
          level: "möglich",
          text: `${ru ? "Нуклеус " : "Kästchen "}${box}${ru ? ": возможный конфликт с " : ": möglicher Konflikt mit "}${label(o)} (${op.returned || plan.returned ? (ru ? "готовность не отмечена" : "Einsatzbereitschaft offen") : ru ? "поздний забор" : "spätere Abholung"})`,
        });
    }
    const occ = boxes[box - 1];
    if (
      occ &&
      occ.id !== id &&
      !(st.plans[occ.id] && st.plans[occ.id].boxes.includes(box)) &&
      w.end >= day(today)
    ) {
      const o = series.find((x) => x.id === occ.id);
      out.push({
        box,
        other: occ.id,
        level: "belegt",
        text: `${ru ? "Нуклеус " : "Kästchen "}${box}${ru ? ": сейчас занят дочерью " : ": derzeit mit Tochter "}${occ.num}${ru ? " из " : " aus "}${o ? label(o) : ru ? "неизвестной серии" : "unbekannter Serie"}${ru ? "" : " belegt"}`,
      });
    }
  }
  return out;
}

function freeBoxes(extra, series, boxes, id, today) {
  const st = extra.stations,
    plan = st.plans[id];
  const free = [];
  for (let b = 1; b <= boxes.length && free.length < 12; b++) {
    if (plan.boxes.includes(b)) continue;
    const trial = {
      ...extra,
      stations: {
        ...st,
        plans: { ...st.plans, [id]: { ...plan, boxes: [b] } },
      },
    };
    if (!stationConflicts(trial, series, boxes, id, today).length) free.push(b);
  }
  return free;
}

/** Offene Termine aller nicht archivierten Serien, nach Datum sortiert. */
export function stationTasks(extra, series) {
  const st = extra && extra.stations;
  if (!st) return [];
  const out = [];
  for (const s of series) {
    const plan = st.plans[s.id];
    if (!plan || s.archived) continue;
    const prof = profileOf(st, plan),
      k = KINDS[plan.kind],
      w = stationWindow(st, plan, s);
    const where = prof ? ` ${prof.name}` : "";
    if (!plan.delivered) {
      const open = prof
        ? prof.checklist.filter((c) => !plan.done.includes(c)).length
        : 0;
      if (open)
        out.push({
          id: s.id,
          date: addDays(w.start, -1),
          title: `${ru ? "Чек-лист" : "Checkliste"}${where}: ${open}${ru ? " не выполнено · " : " offen · "}${label(s)}`,
        });
      out.push({
        id: s.id,
        date: w.start,
        title: `${k.in}${where} · ${label(s)}`,
      });
    }
    if (!plan.returned)
      out.push({
        id: s.id,
        date: w.due,
        title: `${k.out}${where} · ${label(s)}${plan.extended ? (ru ? " (перенесено)" : " (verschoben)") : ""}`,
      });
    else if (!plan.ready && plan.boxes.length)
      out.push({
        id: s.id,
        date: plan.returned,
        title: `${ru ? "Отметить готовность нуклеусов · " : "Kästchen einsatzbereit melden · "}${label(s)}`,
      });
    for (const a of plan.appts)
      if (!a.done)
        out.push({ id: s.id, date: a.date, title: `${a.title} · ${label(s)}` });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Prüft importierte Daten; wirft bei jedem Fehler. */
export function validateStations(extra, series, boxes) {
  const st = extra && extra.stations;
  if (st === undefined) return true;
  const fail = (m) => {
    throw new Error(
      `${ru ? "Данные спаривания недействительны: " : "Begattungsdaten ungültig: "}${m}`,
    );
  };
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v);
  const text = (v, max, what) => {
    if (typeof v !== "string" || v.length > max) fail(what);
  };
  const optDay = (v, what) => {
    if (v !== null && !isDay(v)) fail(what);
  };
  const int = (v, max, what) => {
    if (!Number.isInteger(v) || v < 0 || v > max) fail(what);
  };
  if (!obj(st) || !Array.isArray(st.profiles) || !obj(st.plans))
    fail(ru ? "структура" : "Struktur");
  const ids = new Set();
  for (const p of st.profiles) {
    if (!obj(p)) fail(ru ? "Профиль" : "Profil");
    text(p.id, 40, ru ? "ID профиля" : "Profilkennung");
    if (ids.has(p.id))
      fail(`${ru ? "повторяющийся профиль " : "doppeltes Profil "}${p.id}`);
    ids.add(p.id);
    if (!KINDS[p.kind]) fail(ru ? "вид профиля" : "Profilart");
    text(p.name, 120, ru ? "название профиля" : "Profilname");
    if (!p.name.trim())
      fail(ru ? "пустое название профиля" : "leerer Profilname");
    text(p.place, 200, ru ? "Место" : "Ort");
    text(p.url, 500, ru ? "Ссылка" : "Link");
    text(p.note, 2000, ru ? "Заметка" : "Notiz");
    int(p.stay, 120, ru ? "срок пребывания" : "Aufenthaltsdauer");
    int(p.late, 60, ru ? "продление" : "Verlängerung");
    optDay(p.verified, ru ? "дата проверки" : "Prüfdatum");
    if (!Array.isArray(p.checklist) || p.checklist.length > 50)
      fail(ru ? "Чек-лист" : "Checkliste");
    p.checklist.forEach((c) =>
      text(c, 200, ru ? "пункт чек-листа" : "Checklistenpunkt"),
    );
  }
  const known = new Map(series.map((s) => [String(s.id), s]));
  for (const [key, plan] of Object.entries(st.plans)) {
    const s = known.get(key);
    if (!s) fail(`${ru ? "неизвестная серия " : "unbekannte Serie "}${key}`);
    if (!obj(plan) || !KINDS[plan.kind])
      fail(ru ? "вид спаривания" : "Begattungsart");
    if (plan.profile !== null) {
      const p = st.profiles.find((x) => x.id === plan.profile);
      if (!p)
        fail(
          `${ru ? "неизвестный профиль " : "unbekanntes Profil "}${plan.profile}`,
        );
      if (p.kind !== plan.kind)
        fail(
          ru
            ? "профиль не подходит к виду спаривания"
            : "Profil passt nicht zur Begattungsart",
        );
    }
    optDay(plan.delivery, ru ? "Доставка" : "Anlieferung");
    if (!isDay(plan.delivery || s.dates[6]))
      fail(
        `${ru ? "Серия " : "Serie "}${s.id}${ru ? " без даты доставки" : " ohne Anlieferungsdatum"}`,
      );
    optDay(plan.returned, ru ? "Возврат" : "Rücknahme");
    optDay(plan.ready, ru ? "готовность" : "Einsatzbereitschaft");
    if (plan.ready && !plan.returned)
      fail(ru ? "готовность без возврата" : "Einsatzbereit ohne Rücknahme");
    if (plan.returned && plan.ready && plan.ready < plan.returned)
      fail(ru ? "готовность раньше возврата" : "Einsatzbereit vor Rücknahme");
    if (
      typeof plan.extended !== "boolean" ||
      typeof plan.delivered !== "boolean"
    )
      fail(ru ? "статус" : "Status");
    if (plan.returned && !plan.delivered)
      fail(ru ? "возврат без доставки" : "Rücknahme ohne Anlieferung");
    if (!Array.isArray(plan.done)) fail(ru ? "Чек-лист" : "Checkliste");
    plan.done.forEach((c) =>
      text(c, 200, ru ? "пункт чек-листа" : "Checklistenpunkt"),
    );
    if (
      !Array.isArray(plan.boxes) ||
      new Set(plan.boxes).size !== plan.boxes.length
    )
      fail(ru ? "резервирование нуклеусов" : "Kästchenreservierung");
    for (const b of plan.boxes)
      if (!Number.isInteger(b) || b < 1 || b > boxes.length)
        fail(
          `${ru ? "Нуклеус " : "Kästchen "}${b}${ru ? " не существует" : " existiert nicht"}`,
        );
    if (!Array.isArray(plan.appts) || plan.appts.length > 100)
      fail(ru ? "События" : "Termine");
    for (const a of plan.appts) {
      if (!obj(a) || !isDay(a.date) || typeof a.done !== "boolean")
        fail(ru ? "событие" : "Termin");
      text(a.id, 40, ru ? "ID события" : "Terminkennung");
      text(a.title, 200, ru ? "название события" : "Termintitel");
    }
  }
  return true;
}

// ---------- Oberfläche ----------

export function stations(root, ctx, id) {
  const doc = root.ownerDocument || globalThis.document;
  const series = ctx.series,
    boxes = ctx.boxes,
    today = day(ctx.today);
  const s = series.find((x) => x.id === id);
  const controls = [];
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
    if (/^(button|input|select|textarea)$/.test(tag)) controls.push(n);
    return n;
  };
  const button = (text, fn, cls = "secondary") =>
    el("button", { type: "button", class: cls, text, on: { click: fn } });
  const field = (text, input) => el("label", {}, text + " ", input);
  const opts = (items, cur) =>
    items.map(([v, t]) =>
      el("option", { value: v, text: t, selected: v === cur }),
    );
  const msg = el("p", { class: "notice", hidden: true });
  const report = (e) => {
    msg.textContent = e.message;
    msg.hidden = false;
  };
  const act = (event, fn) => () => {
    try {
      if (fn() !== false) {
        ctx.extra.stations = st;
        ctx.save(event);
      }
    } catch (e) {
      report(e);
    }
  };

  root.replaceChildren();
  if (!s) {
    root.append(
      el("p", {
        class: "notice",
        text: ru ? "Серия не найдена." : "Serie nicht gefunden.",
      }),
    );
    return;
  }
  const st = ctx.extra.stations || { profiles: [], plans: {} };
  const plan = st.plans[id];
  const kindOpts = Object.entries(KINDS).map(([k, v]) => [k, v.name]);
  root.append(
    el("h3", { text: `${ru ? "Спаривание · " : "Begattung · "}${label(s)}` }),
    msg,
  );

  if (!plan) {
    const kind = el("select", {}, ...opts(kindOpts, "beleg"));
    const prof = el(
      "select",
      {},
      ...opts(
        [
          [
            "",
            ru
              ? "Без профиля (значения по умолчанию)"
              : "Ohne Profil (Standardwerte)",
          ],
          ...st.profiles.map((p) => [
            p.id,
            `${p.name} · ${KINDS[p.kind].name}`,
          ]),
        ],
        "",
      ),
    );
    root.append(
      el(
        "div",
        { class: "hero" },
        el("p", {
          text: `${ru ? "Спаривание пока не запланировано. " : "Noch keine Begattung geplant. "}${KINDS.beleg.in}${ru ? " по данным серии: " : " laut Serie am "}${fmt(s.dates[6])}.`,
        }),
        el(
          "div",
          { class: "row" },
          field(ru ? "Вид" : "Art", kind),
          field(ru ? "Профиль" : "Profil", prof),
          button(
            ru ? "Запланировать спаривание" : "Begattung planen",
            act(ru ? "Спаривание запланировано" : "Begattung geplant", () => {
              const p = st.profiles.find((x) => x.id === prof.value);
              st.plans[id] = {
                kind: p ? p.kind : kind.value,
                profile: p ? p.id : null,
                delivery: null,
                extended: false,
                delivered: false,
                returned: null,
                ready: null,
                done: [],
                boxes: [],
                appts: [],
              };
            }),
            "primary",
          ),
        ),
      ),
    );
    root.append(profileEditor());
    return finish();
  }

  const k = KINDS[plan.kind],
    prof = profileOf(st, plan),
    w = stationWindow(st, plan, s);

  // Überblick und Bestätigungen
  const deliv = el("input", { type: "date", value: w.start });
  const profSel = el(
    "select",
    {},
    ...opts(
      [
        ["", ru ? "Без профиля" : "Ohne Profil"],
        ...st.profiles
          .filter((p) => p.kind === plan.kind)
          .map((p) => [p.id, p.name]),
      ],
      plan.profile || "",
    ),
  );
  const backDate = el("input", { type: "date", value: today });
  const status = plan.ready
    ? `${ru ? "Нуклеусы готовы с " : "Kästchen einsatzbereit seit "}${fmt(plan.ready)}`
    : plan.returned
      ? `${ru ? "Возвращено " : "Zurückgenommen am "}${fmt(plan.returned)}${ru ? " · готовность не отмечена" : " · Einsatzbereitschaft offen"}`
      : plan.delivered
        ? w.due < today
          ? `${k.out}${ru ? " — срок истёк " : " überfällig seit "}${fmt(w.due)}`
          : `${ru ? "В пути до " : "Unterwegs bis "}${fmt(w.due)}`
        : `${k.in}${ru ? ": запланировано" : " geplant"}`;
  root.append(
    el(
      "div",
      { class: "hero" },
      el(
        "p",
        {},
        el("strong", { text: `${k.name}${prof ? ` · ${prof.name}` : ""}` }),
        prof && prof.place ? ` · ${prof.place}` : "",
      ),
      el("p", {
        text: `${k.in}: ${fmt(w.start)} · ${k.out}: ${fmt(w.pickup)}${w.late !== w.pickup ? `${ru ? " · не позднее " : " · spätestens "}${fmt(w.late)}` : ""}`,
      }),
      plan.extended
        ? el("p", {
            class: "notice",
            text: `${ru ? "Возврат перенесён на " : "Rücknahme verschoben auf "}${fmt(w.late)}.`,
          })
        : null,
      el("p", { class: "note", text: status }),
      prof && prof.url && safeUrl(prof.url)
        ? el(
            "p",
            {},
            el("a", {
              href: safeUrl(prof.url),
              target: "_blank",
              rel: "noopener noreferrer",
              text: ru ? "Сведения пункта" : "Angaben der Station",
            }),
            prof.verified
              ? `${ru ? " · проверено " : " · geprüft am "}${fmt(prof.verified)}`
              : ru
                ? " · сведения не проверены"
                : " · Angaben ungeprüft",
          )
        : null,
      el(
        "div",
        { class: "row" },
        field(k.in, deliv),
        button(
          ru ? "Применить дату" : "Datum übernehmen",
          act(
            ru ? "Дата спаривания изменена" : "Begattungstermin geändert",
            () => {
              if (!isDay(deliv.value))
                throw new Error(
                  ru
                    ? "Выберите корректную дату."
                    : "Bitte ein gültiges Datum wählen.",
                );
              plan.delivery = deliv.value === s.dates[6] ? null : deliv.value;
            },
          ),
        ),
        field(ru ? "Профиль" : "Profil", profSel),
        button(
          ru ? "Назначить профиль" : "Profil zuweisen",
          act(
            ru ? "Профиль спаривания назначен" : "Begattungsprofil zugewiesen",
            () => {
              plan.profile = profSel.value || null;
            },
          ),
        ),
      ),
      el(
        "div",
        { class: "row" },
        !plan.delivered
          ? button(
              `${k.in}${ru ? ": подтвердить" : " bestätigen"}`,
              act(`${k.in}${ru ? ": подтверждено" : " bestätigt"}`, () => {
                plan.delivered = true;
              }),
              "primary",
            )
          : null,
        plan.delivered && !plan.returned && w.late !== w.pickup
          ? button(
              plan.extended
                ? ru
                  ? "Отменить перенос"
                  : "Verschiebung zurücknehmen"
                : `${k.out}${ru ? ": перенести (+" : " verschieben (+"}${w.late > w.pickup ? Math.round((Date.parse(w.late) - Date.parse(w.pickup)) / 864e5) : 0}${ru ? " дн.)" : " Tage)"}`,
              act(
                plan.extended
                  ? ru
                    ? "Возврат снова в обычный срок"
                    : "Rücknahme wieder regulär"
                  : ru
                    ? "Возврат перенесён"
                    : "Rücknahme verschoben",
                () => {
                  plan.extended = !plan.extended;
                },
              ),
            )
          : null,
        plan.delivered && !plan.returned
          ? field(ru ? "Дата возврата" : "Rücknahme am", backDate)
          : null,
        plan.delivered && !plan.returned
          ? button(
              ru ? "Подтвердить возврат" : "Rücknahme bestätigen",
              act(ru ? "Возврат подтверждён" : "Rücknahme bestätigt", () => {
                if (!isDay(backDate.value) || backDate.value < w.start)
                  throw new Error(
                    ru
                      ? "Возврат должен быть не раньше доставки."
                      : "Rücknahme muss nach dem Anliefern liegen.",
                  );
                plan.returned = backDate.value;
              }),
              "primary",
            )
          : null,
        plan.returned && !plan.ready
          ? button(
              ru ? "Нуклеусы готовы" : "Kästchen einsatzbereit",
              act(ru ? "Нуклеусы готовы" : "Kästchen einsatzbereit", () => {
                plan.ready = today < plan.returned ? plan.returned : today;
              }),
              "primary",
            )
          : null,
        plan.delivered
          ? button(
              ru ? "Сбросить подтверждения" : "Bestätigungen zurücksetzen",
              act(
                ru
                  ? "Статус спаривания сброшен"
                  : "Begattungsstatus zurückgesetzt",
                () => {
                  Object.assign(plan, {
                    delivered: false,
                    returned: null,
                    ready: null,
                  });
                },
              ),
            )
          : null,
      ),
    ),
  );

  // Checkliste
  if (prof && prof.checklist.length) {
    const box = el(
      "div",
      {},
      el("h3", { text: ru ? "Чек-лист" : "Checkliste" }),
      el("p", {
        class: "note",
        text: ru
          ? "Личное напоминание, не подтверждение пункта."
          : "Eigene Erinnerung, keine Bestätigung der Station.",
      }),
    );
    for (const item of prof.checklist) {
      const cb = el("input", {
        type: "checkbox",
        checked: plan.done.includes(item),
      });
      cb.addEventListener(
        "change",
        act(ru ? "Чек-лист обновлён" : "Checkliste aktualisiert", () => {
          plan.done = cb.checked
            ? [...new Set([...plan.done, item])]
            : plan.done.filter((c) => c !== item);
        }),
      );
      box.append(el("label", {}, cb, " " + item));
    }
    root.append(box);
  }

  // Termine
  const apDate = el("input", { type: "date", value: today }),
    apTitle = el("input", {
      type: "text",
      maxLength: 200,
      placeholder: ru
        ? "напр., договориться о перевозке"
        : "z. B. Transport klären",
    });
  root.append(
    el(
      "div",
      {},
      el("h3", { text: ru ? "События" : "Termine" }),
      ...[...plan.appts]
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map((a) =>
          el(
            "div",
            { class: "row" },
            el("span", {
              text: `${fmt(a.date)} · ${a.title}${a.done ? (ru ? " · выполнено" : " · erledigt") : a.date < today ? (ru ? " · просрочено" : " · überfällig") : ""}`,
            }),
            button(
              a.done
                ? ru
                  ? "Открыть снова"
                  : "Wieder öffnen"
                : ru
                  ? "Выполнено"
                  : "Erledigt",
              act(ru ? "Событие обновлено" : "Termin aktualisiert", () => {
                a.done = !a.done;
              }),
            ),
            button(
              ru ? "Удалить" : "Entfernen",
              act(ru ? "Событие удалено" : "Termin entfernt", () => {
                plan.appts = plan.appts.filter((x) => x !== a);
              }),
            ),
          ),
        ),
      el(
        "div",
        { class: "row" },
        field(ru ? "Дата" : "Datum", apDate),
        field(ru ? "Название" : "Titel", apTitle),
        button(
          ru ? "Добавить событие" : "Termin hinzufügen",
          act(ru ? "Событие добавлено" : "Termin hinzugefügt", () => {
            const t = apTitle.value.trim();
            if (!t || !isDay(apDate.value))
              throw new Error(
                ru ? "Укажите дату и название." : "Datum und Titel angeben.",
              );
            plan.appts.push({
              id: uid("t"),
              date: apDate.value,
              title: t.slice(0, 200),
              done: false,
            });
          }),
        ),
      ),
    ),
  );

  // Kästchen
  const conflicts = stationConflicts(ctx.extra, series, boxes, id, today);
  const pos = el("input", {
    type: "text",
    placeholder: ru ? "напр., 1-12, 15" : "z. B. 1-12, 15",
  });
  const free = freeBoxes(ctx.extra, series, boxes, id, today);
  root.append(
    el(
      "div",
      {},
      el("h3", { text: ru ? "Нуклеусы" : "Kästchen" }),
      el("p", {
        text: plan.boxes.length
          ? `${ru ? "Зарезервировано (" : "Reserviert ("}${plan.boxes.length}): ${plan.boxes.join(", ")}`
          : ru
            ? "Нуклеусы не зарезервированы."
            : "Keine Kästchen reserviert.",
      }),
      el("p", {
        class: "note",
        text: `${ru ? "Занято: " : "Belegt "}${fmt(w.start)}${ru ? " — " : " bis "}${w.end === INF ? (ru ? "открыто" : "offen") : fmt(w.end)}${w.worst !== w.end ? `${ru ? ", в худшем случае: " : ", ungünstigstenfalls bis "}${w.worst === INF ? (ru ? "готовность" : "Einsatzbereitschaft") : fmt(w.worst)}` : ""}.`,
      }),
      ...conflicts.map((c) => el("p", { class: "notice", text: c.text })),
      conflicts.length
        ? el("p", {
            class: "note",
            text: free.length
              ? `${ru ? "Без конфликтов были бы: " : "Konfliktfrei wären: "}${free.join(", ")}.${ru ? " Бронирования не меняются автоматически." : " Es wird nichts automatisch umgebucht."}`
              : ru
                ? "Нет свободного нуклеуса без конфликтов. Проверьте другую дату."
                : "Kein konfliktfreies Kästchen frei. Neuen Termin prüfen.",
          })
        : null,
      boxes.length
        ? el(
            "div",
            { class: "row" },
            field(ru ? "Места" : "Positionen", pos),
            button(
              ru ? "Зарезервировать" : "Reservieren",
              act(
                ru ? "Нуклеусы зарезервированы" : "Kästchen reserviert",
                () => {
                  plan.boxes = [
                    ...new Set([
                      ...plan.boxes,
                      ...parsePositions(pos.value, boxes.length),
                    ]),
                  ].sort((a, b) => a - b);
                },
              ),
            ),
            button(
              ru ? "Освободить" : "Freigeben",
              act(ru ? "Нуклеусы освобождены" : "Kästchen freigegeben", () => {
                const rm = parsePositions(pos.value, boxes.length);
                plan.boxes = plan.boxes.filter((b) => !rm.includes(b));
              }),
            ),
            plan.boxes.length
              ? button(
                  ru ? "Освободить все" : "Alle freigeben",
                  act(
                    ru
                      ? "Все нуклеусы освобождены"
                      : "Alle Kästchen freigegeben",
                    () => {
                      plan.boxes = [];
                    },
                  ),
                )
              : null,
          )
        : el("p", {
            class: "note",
            text: ru ? "Нуклеусы не созданы." : "Keine Kästchen angelegt.",
          }),
    ),
  );

  root.append(profileEditor());
  root.append(
    el(
      "div",
      { class: "row" },
      button(
        ru ? "Удалить план спаривания" : "Begattungsplanung entfernen",
        act(
          ru ? "План спаривания удалён" : "Begattungsplanung entfernt",
          () => {
            if (
              globalThis.confirm &&
              !globalThis.confirm(
                ru
                  ? "Удалить план спаривания этой серии?"
                  : "Begattungsplanung dieser Serie entfernen?",
              )
            )
              return false;
            delete st.plans[id];
          },
        ),
      ),
    ),
  );
  return finish();

  function profileEditor() {
    const d = el(
      "details",
      {},
      el("summary", {
        text: `${ru ? "Профили (" : "Profile ("}${st.profiles.length})`,
      }),
      el("p", {
        class: "note",
        text: ru
          ? "Профили действуют для всех серий. Проверяйте сведения по источнику каждый сезон."
          : "Profile gelten für alle Serien. Angaben je Saison mit Quelle prüfen.",
      }),
    );
    for (const p of [...st.profiles, null]) {
      const f = {
        kind: el("select", {}, ...opts(kindOpts, p ? p.kind : "beleg")),
        name: el("input", {
          type: "text",
          maxLength: 120,
          value: p ? p.name : "",
        }),
        place: el("input", {
          type: "text",
          maxLength: 200,
          value: p ? p.place : "",
        }),
        url: el("input", {
          type: "url",
          maxLength: 500,
          value: p ? p.url : "",
        }),
        stay: el("input", {
          type: "number",
          min: 0,
          max: 120,
          value: String(p ? p.stay : ""),
        }),
        late: el("input", {
          type: "number",
          min: 0,
          max: 60,
          value: String(p ? p.late : ""),
        }),
        verified: el("input", { type: "date", value: (p && p.verified) || "" }),
        checklist: el("textarea", {
          rows: 3,
          value: p ? p.checklist.join("\n") : "",
        }),
        note: el("textarea", { rows: 2, value: p ? p.note : "" }),
      };
      const used = p && Object.values(st.plans).some((x) => x.profile === p.id);
      const read = () => {
        const name = f.name.value.trim();
        if (!name)
          throw new Error(
            ru ? "Не указано название профиля." : "Profilname fehlt.",
          );
        const kd = KINDS[f.kind.value];
        const num = (v, def, max) => {
          if (v === "") return def;
          const n = Number(v);
          if (!Number.isInteger(n) || n < 0 || n > max)
            throw new Error(
              ru ? "Укажите дни целым числом." : "Tage als ganze Zahl angeben.",
            );
          return n;
        };
        if (used && f.kind.value !== p.kind)
          throw new Error(
            ru
              ? "Вид используемого профиля изменить нельзя."
              : "Die Art eines verwendeten Profils bleibt fest.",
          );
        const url = f.url.value.trim();
        if (url && !safeUrl(url))
          throw new Error(
            ru
              ? "Ссылка должна начинаться с http:// или https://."
              : "Link muss mit http:// oder https:// beginnen.",
          );
        return {
          kind: f.kind.value,
          name: name.slice(0, 120),
          place: f.place.value.trim().slice(0, 200),
          url,
          stay: num(f.stay.value.trim(), kd.stay, 120),
          late: num(f.late.value.trim(), kd.late, 60),
          verified: isDay(f.verified.value) ? f.verified.value : null,
          checklist: [
            ...new Set(
              f.checklist.value
                .split("\n")
                .map((x) => x.trim().slice(0, 200))
                .filter(Boolean),
            ),
          ].slice(0, 50),
          note: f.note.value.trim().slice(0, 2000),
        };
      };
      d.append(
        el(
          "details",
          {},
          el("summary", {
            text: p
              ? `${p.name} · ${KINDS[p.kind].name}${used ? (ru ? " · используется" : " · in Verwendung") : ""}`
              : ru
                ? "Новый профиль"
                : "Neues Profil",
          }),
          field(ru ? "Вид" : "Art", f.kind),
          field(ru ? "Название" : "Name", f.name),
          field(ru ? "Место" : "Ort", f.place),
          field(ru ? "Ссылка" : "Link", f.url),
          field(ru ? "Дней до возврата" : "Tage bis Rücknahme", f.stay),
          field(
            ru ? "Поздний возврат (+дней)" : "Spätere Rücknahme (+Tage)",
            f.late,
          ),
          field(ru ? "Сведения проверены" : "Angaben geprüft am", f.verified),
          field(
            ru
              ? "Чек-лист (один пункт на строку)"
              : "Checkliste (eine Zeile je Punkt)",
            f.checklist,
          ),
          field(ru ? "Заметка" : "Notiz", f.note),
          el(
            "div",
            { class: "row" },
            p
              ? button(
                  ru ? "Сохранить профиль" : "Profil speichern",
                  act(ru ? "Профиль сохранён" : "Profil gespeichert", () => {
                    Object.assign(p, read());
                  }),
                  "primary",
                )
              : button(
                  ru ? "Создать профиль" : "Profil anlegen",
                  act(ru ? "Профиль создан" : "Profil angelegt", () => {
                    st.profiles.push({ id: uid("p"), ...read() });
                  }),
                  "primary",
                ),
            p && !used
              ? button(
                  ru ? "Удалить профиль" : "Profil löschen",
                  act(ru ? "Профиль удалён" : "Profil gelöscht", () => {
                    st.profiles = st.profiles.filter((x) => x !== p);
                  }),
                )
              : null,
          ),
        ),
      );
    }
    return d;
  }

  function finish() {
    if (s.archived) {
      root.insertBefore(
        el("p", {
          class: "notice",
          text: ru
            ? "Серия в архиве: только просмотр."
            : "Archivierte Serie: nur Ansicht.",
        }),
        root.firstChild.nextSibling,
      );
      for (const c of controls) if (c.tagName !== "OPTION") c.disabled = true;
    }
  }
}
