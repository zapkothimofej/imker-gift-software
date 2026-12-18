import { ru, switchLanguage, noun } from "./language.js";
import { stations, stationTasks } from "./stations.js";
import { orders, orderTasks, reserved } from "./orders.js";
import { pedigree, queenLabel } from "./pedigree.js";
import {
  esc,
  active,
  statusNames,
  queenName,
  outcomes,
  countProposal,
} from "./field.js";
import { fieldBook, equipment, reports, weekReport } from "./tools.js";
let extra, undoData;
document.documentElement.lang = ru ? "ru" : "de";
if (ru) document.title = "Вывод маток";
const demo = new URLSearchParams(location.search).has("beispiel");
function sample() {
  const dates = planDates(addDays(localDay(), -12), "start");
  return {
    series: [
      {
        id: 1,
        uid: "beispiel",
        m: "M12",
        start: dates[0],
        dates,
        n: 12,
        accepted: 8,
        count: 2,
        rejected: 4,
        reviewed: true,
        checked: true,
        done: [true, true, true, true, false, false, false],
      },
    ],
    boxes: [{ id: 1, num: 1 }, null, null, null],
    laying: [],
  };
}
function boxName(i) {
  const b = extra.equipment[i];
  return b ? b.type + " " + b.code : "Apidea " + pad(i + 1);
}
function journal(text, id, photo) {
  extra.events.push({
    at: new Date().toISOString(),
    text: String(text).slice(0, 3000),
    ...(id ? { id } : {}),
    ...(photo ? { photo } : {}),
  });
}
function modulePage(kind, id = 0, num = 0) {
  const s = get(id);
  const title = [
    ru ? "Заметки на пасеке" : "Standnotizen",
    ru ? "Спаривание" : "Begattung",
    ru ? "Заказы" : "Aufträge",
    ru ? "Племенная книга" : "Zuchtbuch",
    ru ? "Отчёты" : "Berichte",
    ru ? "Данные нуклеуса" : "Kästchendaten",
    ru ? "План недели" : "Wochenplan",
  ][kind];
  page(
    title,
    s
      ? (ru ? "Серия " : "Serie ") + pad(id) + " · " + s.m
      : ru
        ? "Вывод маток"
        : "Imker Zucht",
    '<div id="module"></div>',
  );
  const root = app.querySelector("#module");
  const ctx = {
    series,
    boxes,
    laying,
    extra,
    today: localDay(),
    boxName,
    blocked: (k) =>
      reserved(extra, k) ||
      extra.orders?.orders.some((o) => o.handed && o.reserved.includes(k)),
    save: (text, photo) => {
      journal(text, kind === 5 ? 0 : id, photo);
      if (kind === 2) {
        try {
          persist();
          orders(root, ctx);
        } catch (err) {
          failure(err);
        }
      } else draw();
    },
  };
  if (kind === 0) fieldBook(root, ctx, s, num);
  if (kind === 1) stations(root, ctx, id);
  if (kind === 2) orders(root, ctx);
  if (kind === 3)
    pedigree(
      root,
      ctx,
      num < 0 ? "m:" + mothers[-num - 1] : num ? id + "-" + num : "",
    );
  if (kind === 4) reports(root, ctx, s);
  if (kind === 5) equipment(root, ctx, num);
  if (kind === 6)
    weekReport(
      root,
      ctx,
      addDays(day, -((new Date(day).getUTCDay() + 6) % 7)),
      stages,
    );
}
function otherTasks() {
  return [
    ...stationTasks(extra, series).map((t) => ({
      ...t,
      action: "go(5,1," + t.id + ")",
    })),
    ...orderTasks(extra).map((t) => ({ ...t, action: "go(5,2)" })),
    ...extra.tasks
      .map((t, i) => ({ ...t, action: "ownTask(" + i + ")" }))
      .filter((t) => !t.done && !get(t.id).archived),
  ].sort((a, b) => a.date.localeCompare(b.date));
}
function ownTask(i) {
  const t = extra.tasks[i];
  sheet(
    ru ? "Задача" : "Aufgabe",
    "<p>" +
      esc(t.title) +
      " · " +
      date(t.date) +
      '</p><button class="primary" data-action="finishTask(' +
      i +
      (ru
        ? ')">Отметить выполненной</button>'
        : ')">Als erledigt markieren</button>'),
  );
}
function finishTask(i) {
  extra.tasks[i].done = true;
  journal(
    (ru ? "Выполнено · " : "Erledigt · ") + extra.tasks[i].title,
    extra.tasks[i].id,
  );
  draw();
}
function QR() {
  const hash = location.hash.slice(7);
  if (!location.hash.startsWith("#queen=")) return;
  const idx = hash.lastIndexOf("-"),
    s = series.find((r) => String(r.uid || r.id) === hash.slice(0, idx)),
    num = Number(hash.slice(idx + 1));
  if (s && Number.isInteger(num) && num >= 1 && num <= s.count) {
    tab = 2;
    trail = [[3, s.id, num]];
    draw();
  } else
    sheet(
      ru ? "Неизвестная этикетка" : "Etikett unbekannt",
      ru
        ? "<p>На этом устройстве нет соответствующей записи.</p>"
        : "<p>Der passende Bestand fehlt auf diesem Gerät.</p>",
    );
}
function undo() {
  if (demo || !undoData) return;
  try {
    saveState(JSON.parse(undoData), revision);
    location.reload();
  } catch (err) {
    failure(err);
  }
}
function taskExcluded(s, i) {
  return i < (s.skip || 0) || (i === 6 && extra.stations?.plans?.[s.id]);
}
function isReady(i, id) {
  return !Object.entries(extra.stations?.plans || {}).some(
    ([sid, p]) =>
      Number(sid) !== id &&
      !get(+sid).archived &&
      !p.ready &&
      p.boxes.includes(i + 1) &&
      localDay() >= (p.delivery || get(+sid).dates[6]),
  );
}
import { buildCalendar } from "./ics.js";
import { planQuantity } from "./quantity.js";
import {
  revisedPlan,
  planDates,
  today as localDay,
  addDays,
} from "./calendar.js";
import { loadState, saveState } from "./storage.js";
import { readBackup, validate, motherPattern } from "./model.js";

const paths = [
  "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 15h3v2H8z",
  "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  "M3 9h18v12H3zM2 4h20v5H2zM9 13h6",
  "M9 5l7 7-7 7",
  "M4 12h16m-7-7 7 7-7 7",
  "M5 12l5 5 10-11",
  "M6 6l12 12M6 18 18 6",
  "M2 10l10-7 10 7M5 9v11h14V9M9 20v-6h6v6",
  "M12 3v18M3 12h18",
  "M3 12h18M3 12l6-6m-6 6 6 6",
  "M12 3l3 5 6-1-2 11H5L3 7l6 1zM6 21h12",
];
const icon = (i) =>
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[i] +
  '"/></svg>';
const app = document.querySelector("#app"),
  names = [
    ru ? "Сегодня" : "Heute",
    ru ? "Серии" : "Serien",
    ru ? "Учёт" : "Bestand",
  ],
  days = [
    ru ? "Пн" : "Mo",
    ru ? "Вт" : "Di",
    ru ? "Ср" : "Mi",
    ru ? "Чт" : "Do",
    ru ? "Пт" : "Fr",
    ru ? "Сб" : "Sa",
    ru ? "Вс" : "So",
  ];
const stages = [
  ru ? "Прививка личинок" : "Umlarven",
  ru ? "Проверить приём" : "Annahme prüfen",
  ru ? "Переставить рамку" : "Umhängen",
  ru ? "Изолировать маточники" : "Käfigen",
  ru ? "Проверить выход маток" : "Schlupf prüfen",
  ru ? "Подготовить нуклеусы" : "Kästchen vorbereiten",
  ru ? "Подтвердить доставку" : "Anlieferung bestätigen",
];
const mothers = [],
  keys = ["record", "notes", "hives"];
const date = (iso, opts = { day: "numeric", month: "short" }) =>
  new Date(iso).toLocaleDateString(ru ? "ru-RU" : "de-DE", {
    ...opts,
    timeZone: "UTC",
  });
const pad = (n) => String(n).padStart(2, "0");
const bee = '<img src="./bee.svg" width="30" height="30" alt="">';
const get = (id) => series.find((s) => s.id === id);
const assigned = (id) => boxes.filter((q) => q?.id === id).length;
const openStep = (s) =>
  s.archived
    ? -1
    : stages.findIndex((_, i) => !s.done[i] && !taskExcluded(s, i));
let series, boxes, laying, tab, day, filter, stock, trail, editValue;
let revision = 0,
  previous;
function start() {
  try {
    const saved = demo ? { data: sample(), revision: 0 } : loadState();
    const data = saved?.data ?? { series: [], boxes: [], laying: [] };
    validate(data);
    revision = saved?.revision ?? 0;
    extra = {
      events: [],
      tasks: [],
      equipment: {},
      groups: {},
      status: {},
      ...data.extra,
    };
    previous = JSON.stringify({
      series: data.series,
      boxes: data.boxes,
      laying: data.laying,
      extra,
    });
    series = data.series;
    boxes = data.boxes;
    laying = new Set(data.laying);
    mothers.push(...new Set(series.map((s) => s.m)));
    tab = filter = stock = 0;
    day = localDay();
    trail = [];
    draw();
  } catch (err) {
    failure(err);
  }
}
function failure(err) {
  console.error(err);
  app.innerHTML =
    '<section role="alert"><h2>' +
    (err.code === "conflict"
      ? ru
        ? "Изменение не сохранено"
        : "Änderung nicht gespeichert"
      : ru
        ? "Локальное хранилище недоступно"
        : "Lokaler Speicher nicht verfügbar") +
    "</h2><p>" +
    (err.code === "conflict"
      ? ru
        ? "В другой вкладке сохранены новые данные. Загрузите актуальную версию."
        : "Ein anderer Tab hat neuere Daten gespeichert. Bitte lade den aktuellen Stand."
      : ru
        ? "Не удалось прочитать или сохранить данные. Проверьте хранилище браузера. Прежние данные сохранены."
        : "Deine Daten konnten nicht sicher gelesen oder gespeichert werden. Prüfe den Browserspeicher. Vorhandene Daten bleiben erhalten.") +
    (ru
      ? '</p><button class="primary" data-action="reload()">Обновить</button></section>'
      : '</p><button class="primary" data-action="reload()">Neu laden</button></section>');
}
function persist() {
  const data = { series, boxes, laying: [...laying], extra };
  const next = JSON.stringify(data);
  if (next === previous) return;
  validate(data);
  if (!demo) revision = saveState(data, revision);
  undoData = previous;
  previous = next;
}
function row(i, t, s, a) {
  return (
    '<button class="row" data-action="' +
    a +
    '"><span class="tile">' +
    icon(i) +
    "</span><span><b>" +
    t +
    "</b><small>" +
    s +
    "</small></span>" +
    icon(3) +
    "</button>"
  );
}
function segments(labels, value, action) {
  return (
    '<div class="segments">' +
    labels
      .map(
        (v, i) =>
          '<button aria-pressed="' +
          (value === i) +
          '" data-action="' +
          action +
          "(" +
          i +
          ')">' +
          v +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function go(...args) {
  trail.push(args);
  draw();
}
function back() {
  trail.pop();
  draw();
}
function switchTab(i) {
  tab = i;
  trail = [];
  day = localDay();
  draw();
}
function page(title, sub, body) {
  let dock = app.querySelector("nav");
  if (!dock) {
    app.innerHTML =
      '<header></header><section></section><nav class="bottom-nav"><div class="dock-mark"></div>' +
      names
        .map(
          (n, i) =>
            '<button aria-label="' +
            n +
            '" data-tab="' +
            keys[i] +
            '" data-action="switchTab(' +
            i +
            ')"><i>' +
            icon(i) +
            "<span>" +
            n +
            "</span></i></button>",
        )
        .join("") +
      "</nav>";
    dock = app.querySelector("nav");
  }
  closeSheet();
  app.querySelector("header").innerHTML =
    (trail.length
      ? (ru
          ? '<button class="icon back" aria-label="Назад" data-action="back()">'
          : '<button class="icon back" aria-label="Zurück" data-action="back()">') +
        icon(9) +
        "</button>"
      : "") +
    "<div><h1>" +
    title +
    "</h1><small>" +
    sub +
    "</small></div>" +
    (trail.length
      ? ""
      : (ru
          ? '<button class="icon" aria-label="Запланировать серию" data-action="go(1)">'
          : '<button class="icon" aria-label="Serie planen" data-action="go(1)">') +
        icon(8) +
        "</button>");
  const section = app.querySelector("section");
  section.innerHTML =
    (demo
      ? ru
        ? '<a class="account-link" href="./index.html">Выйти из примера · Без сохранения</a>'
        : '<a class="account-link" href="./index.html">Beispiel beenden · Ohne Speicherung</a>'
      : "") + body;
  if (demo)
    section
      .querySelectorAll(
        'a[href^="/zucht/konto"],[data-action="backup()"],[data-action="allCalendar()"],.notice',
      )
      .forEach((el) => el.remove());
  if (ru)
    for (const link of section.querySelectorAll('a[href^="/zucht/konto"]')) {
      const url = new URL(link.href);
      url.searchParams.set("lang", "ru");
      link.href = url.href;
    }
  section.scrollTop = 0;
  dock.dataset.travel = dock.dataset.view ? "245" : "0";
  dock.dataset.view = keys[tab];
  dock
    .querySelectorAll("button")
    .forEach((el, i) =>
      i === tab
        ? el.setAttribute("aria-current", "page")
        : el.removeAttribute("aria-current"),
    );
}
function draw() {
  try {
    persist();
  } catch (err) {
    failure(err);
    return;
  }
  if (trail.length) {
    const [view, ...args] = trail.at(-1);
    return [detail, plan, mother, queen, box, modulePage][view](...args);
  }
  if (!tab) return today();
  if (tab === 1) return list();
  inventory();
}
function eventDay(s, i) {
  return s.dates[i];
}
function task(s, i) {
  return row(
    s.done[i] ? 5 : [1, 1, 1, 2, 10, 7, 0][i],
    stages[i],
    (s.done[i] ? (ru ? "Выполнено · " : "Erledigt · ") : "") +
      (ru ? "Серия " : "Serie ") +
      pad(s.id) +
      " · " +
      s.m +
      " · " +
      date(s.dates[i]),
    "work(" + s.id + "," + i + ")",
  );
}
function today() {
  const now = localDay();
  const events = series
    .filter((s) => !s.archived)
    .flatMap((s) =>
      s.dates.map((d, i) => ({ s, i, d })).filter((e) => !taskExcluded(s, e.i)),
    )
    .sort((a, b) => a.d.localeCompare(b.d));
  const monday = addDays(day, -((new Date(day).getUTCDay() + 6) % 7));
  let body =
    (ru
      ? '<div class="between"><button class="icon" aria-label="Прошлая неделя" data-action="move(-7)">'
      : '<div class="between"><button class="icon" aria-label="Vorige Woche" data-action="move(-7)">') +
    icon(9) +
    '</button><button data-action="move(0,true)">' +
    (day === now
      ? ru
        ? "Эта неделя"
        : "Diese Woche"
      : ru
        ? "К сегодняшнему дню"
        : "Zurück zu heute") +
    (ru
      ? '</button><button class="icon" aria-label="Следующая неделя" data-action="move(7)">'
      : '</button><button class="icon" aria-label="Nächste Woche" data-action="move(7)">') +
    icon(4) +
    "</button></div>";
  body +=
    '<div class="week">' +
    days
      .map((n, i) => {
        const d = addDays(monday, i);
        return (
          '<button aria-pressed="' +
          (d === day) +
          '" class="' +
          (d === day ? "active" : "") +
          '" data-action="move(' +
          (i - ((new Date(day).getUTCDay() + 6) % 7)) +
          ')"><small>' +
          n +
          "</small>" +
          date(d, { day: "numeric" }) +
          "</button>"
        );
      })
      .join("") +
    "</div>";
  body =
    '<button class="lang" data-action="switchLanguage()">' +
    (ru ? "Deutsch" : "Русский") +
    "</button>" +
    body;
  const current = events.filter((e) => e.d === day),
    late = events.filter((e) => e.d < now && !e.s.done[e.i]);
  const lead = current.find((e) => !e.s.done[e.i]);
  if (!series.length)
    body +=
      (ru
        ? '<div class="hero"><div class="label">Вывод маток'
        : '<div class="hero"><div class="label">Imker Zucht') +
      bee +
      (ru
        ? '</div><p>Начните с даты прививки личинок или согласованной даты доставки на случной пункт.</p></div><button class="primary" data-action="go(1)">Запланировать первую серию '
        : '</div><p>Plane deine erste Serie vom Umlarven oder einem festen Belegstellentermin aus.</p></div><button class="primary" data-action="go(1)">Erste Serie planen ') +
      icon(4) +
      "</button>";
  else if (lead) {
    const { s, i } = lead;
    body +=
      (ru
        ? '<div class="hero"><div class="label">Серия '
        : '<div class="hero"><div class="label">Serie ') +
      pad(s.id) +
      " · " +
      s.m +
      bee +
      "</div><p>" +
      stages[i] +
      "<br>" +
      (i === 4
        ? s.checked
          ? s.count +
            (ru ? " из " : " von ") +
            s.accepted +
            (ru ? " вышло" : " geschlüpft")
          : s.accepted
            ? s.accepted +
              (ru ? " маточников · не проверено" : " Zellen · ungeprüft")
            : ru
              ? "Приём ещё не проверен"
              : "Annahme noch offen"
        : s.n +
          (ru ? noun(s.n, " мисочка", " мисочки", " мисочек") : " Näpfchen")) +
      '</p></div><button class="primary" data-action="work(' +
      s.id +
      "," +
      i +
      (ru ? ')">Открыть задачу ' : ')">Aufgabe öffnen ') +
      icon(4) +
      "</button>";
  } else if (!current.length)
    body += ru
      ? "<p>На этот день задач нет.</p>"
      : "<p>Für diesen Tag ist keine Aufgabe eingetragen.</p>";
  body += current
    .filter((e) => e !== lead)
    .map((e) => task(e.s, e.i))
    .join("");
  if (day === now && late.length)
    body +=
      (ru ? "<h3>Просрочено</h3>" : "<h3>Überfällig</h3>") +
      late.map((e) => task(e.s, e.i)).join("");
  const upcoming = events
    .filter((e) => e.d > day && !e.s.done[e.i])
    .slice(0, 3);
  if (upcoming.length)
    body +=
      (ru ? "<h3>Далее</h3>" : "<h3>Als Nächstes</h3>") +
      upcoming.map((e) => task(e.s, e.i)).join("");
  body += ru
    ? '<div class="notice">Сохранено на устройстве · Синхронизация по запросу</div><a class="account-link" href="/zucht/konto">Синхронизация</a><button class="secondary" data-action="backup()">Скачать резервную копию</button>'
    : '<div class="notice">Lokal gespeichert · Abgleich auf Wunsch</div><a class="account-link" href="/zucht/konto">Geräte abgleichen</a><button class="secondary" data-action="backup()">Sicherung herunterladen</button>';
  const todo = otherTasks().filter((t) => day === now || t.date === day);
  if (todo.length)
    body = body.replace(
      ru ? '<div class="notice">Сохранено' : '<div class="notice">Lokal',
      (ru ? "<h3>Другие задачи</h3>" : "<h3>Weitere Aufgaben</h3>") +
        todo
          .map((t) =>
            row(
              0,
              esc(t.title),
              (t.date < now ? (ru ? "Просрочено · " : "Überfällig · ") : "") +
                date(t.date),
              t.action,
            ),
          )
          .join("") +
        (ru ? '<div class="notice">Сохранено' : '<div class="notice">Lokal'),
    );
  const marker = localStorage.getItem("imker-zucht:abgleich:v1");
  if (marker && !demo) {
    try {
      const sync = JSON.parse(marker);
      if (sync.at)
        body +=
          (ru
            ? '<p class="notice">Последняя синхронизация · '
            : '<p class="notice">Letzter Abgleich · ') +
          esc(new Date(sync.at).toLocaleString(ru ? "ru-RU" : "de-DE")) +
          "</p>";
    } catch {}
  }
  body +=
    '<a class="account-link" href="/zucht/konto' +
    (ru ? "?lang=ru" : "") +
    '">' +
    (ru
      ? "Уведомления при закрытом приложении"
      : "Push bei geschlossener App") +
    "</a>" +
    row(
      0,
      ru ? "Напоминания" : "Erinnerungen",
      ru ? "Календарь и уведомления" : "Kalender und Tageshinweis",
      "allCalendar()",
    ) +
    row(
      0,
      ru ? "План недели" : "Wochenplan",
      ru ? "Сравнить все серии" : "Alle Serien vergleichen",
      "go(5,6)",
    ) +
    row(
      2,
      ru ? "Заказы" : "Aufträge",
      ru ? "Бронирование и отправка" : "Reservierungen und Versand",
      "go(5,2)",
    );
  if (!demo && !series.length)
    body += ru
      ? '<a class="account-link" href="./index.html?beispiel=1">Открыть учебный пример</a>'
      : '<a class="account-link" href="./index.html?beispiel=1">Getrenntes Beispiel ausprobieren</a>';
  if (!demo && undoData)
    body += ru
      ? '<button class="secondary" data-action="undo()">Отменить последнее локальное изменение</button>'
      : '<button class="secondary" data-action="undo()">Letzte lokale Änderung zurücknehmen</button>';
  if (
    !demo &&
    !series.length &&
    !boxes.length &&
    !extra.orders &&
    !extra.events.length
  )
    body += ru
      ? '<input type="file" id="file" accept=".json" hidden><button class="secondary" data-action="restore()">Загрузить резервную копию</button>'
      : '<input type="file" id="file" accept=".json" hidden><button class="secondary" data-action="restore()">Sicherung einlesen</button>';
  page(
    day === now ? (ru ? "Сегодня" : "Heute") : date(day, { weekday: "long" }),
    date(day, { day: "numeric", month: "long", year: "numeric" }),
    body,
  );
}
function move(n, reset = false) {
  day = reset ? localDay() : addDays(day, n);
  draw();
}
function backup() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify({
          format: "imker-zucht/1",
          savedAt: new Date().toISOString(),
          data: JSON.parse(previous),
        }),
      ],
      { type: "application/json" },
    ),
  );
  a.download = "imker-zucht-" + localDay() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function setFilter(i) {
  filter = i;
  draw();
}
function list() {
  const group = series.filter(
    (s) => (openStep(s) === -1 ? 2 : s.start > localDay() ? 1 : 0) === filter,
  );
  let body = segments(
    [
      ru ? "Активные" : "Laufend",
      ru ? "В плане" : "Geplant",
      ru ? "Готовые" : "Fertig",
    ],
    filter,
    "setFilter",
  );
  for (const s of group) {
    const i = openStep(s),
      info =
        i === 4 && !s.checked && !s.count && !s.done[4]
          ? s.accepted +
            (ru ? " маточников · не проверено" : " Zellen · ungeprüft")
          : i === 1 && !s.reviewed && !s.accepted
            ? s.n +
              (ru
                ? noun(s.n, " мисочка", " мисочки", " мисочек") +
                  " · не проверено"
                : " Näpfchen · ungeprüft")
            : i < 0
              ? s.archived
                ? ru
                  ? "В архиве"
                  : "Archiviert"
                : ru
                  ? "Завершено"
                  : "Abgeschlossen"
              : i === 4
                ? s.count +
                  (ru ? " из " : " von ") +
                  s.accepted +
                  (ru ? " вышло" : " geschlüpft")
                : i === 1
                  ? s.accepted +
                    (ru ? " из " : " von ") +
                    s.n +
                    (ru ? " принято" : " angenommen")
                  : i >= 5
                    ? s.count + (ru ? " вышло" : " geschlüpft")
                    : s.n +
                      (ru
                        ? noun(s.n, " мисочка", " мисочки", " мисочек")
                        : " Näpfchen");
    body +=
      '<button class="hero series" data-action="go(0,' +
      s.id +
      (ru ? ')"><span class="label">Серия ' : ')"><span class="label">Serie ') +
      pad(s.id) +
      '<span class="tag">' +
      (i < 0 ? (ru ? "Готовые" : "Fertig") : date(eventDay(s, i))) +
      "</span></span><small>" +
      s.m +
      " · " +
      info +
      '</small><span class="track">' +
      stages
        .map(
          (_, j) =>
            '<i class="' +
            (s.done[j] ? "past" : j === i ? "now" : "") +
            '"></i>',
        )
        .join("") +
      '</span><span class="between">' +
      (stages[i] || (ru ? "Посмотреть результат" : "Ergebnis ansehen")) +
      icon(3) +
      "</span></button>";
  }
  if (!group.length)
    body +=
      "<p>" +
      [
        ru ? "Нет активных серий." : "Keine laufenden Serien.",
        ru
          ? "Здесь появятся серии с более поздней датой начала."
          : "Hier erscheinen Serien mit einem späteren Startdatum.",
        ru ? "Завершённых серий пока нет." : "Noch keine Serie abgeschlossen.",
      ][filter] +
      "</p>";
  body +=
    row(
      2,
      ru ? "Заказы" : "Aufträge",
      ru ? "Клиенты и сроки поставки" : "Kunden und Liefertermine",
      "go(5,2)",
    ) +
    row(
      1,
      ru ? "Анализ" : "Auswertung",
      ru ? "Результаты и экспорт CSV" : "Ergebnisse und CSV-Export",
      "go(5,4)",
    );
  page(
    ru ? "Серии" : "Serien",
    "" +
      group.length +
      (group.length === 1
        ? ru
          ? " серия"
          : " Serie"
        : ru
          ? noun(group.length, " серия", " серии", " серий")
          : " Serien"),
    body +
      '<button class="primary" data-action="go(1)">' +
      icon(8) +
      (ru ? "Запланировать серию</button>" : "Serie planen</button>"),
  );
}
function timeline(s, preview = false) {
  return (
    '<div class="hero timeline">' +
    stages
      .map((t, i) => {
        if (!preview && i === 6 && extra.stations?.plans?.[s.id])
          return row(
            7,
            ru ? "Спаривание" : "Begattung",
            ru ? "Отдельное расписание" : "Termine separat verwalten",
            "go(5,1," + s.id + ")",
          );
        if (i < (s.skip || 0))
          return (
            '<div class="event">' +
            t +
            (ru ? " · неизвестно</div>" : " · unbekannt</div>")
          );
        const el = preview ? "div" : "button",
          check = s.done[i];
        return (
          "<" +
          el +
          ' class="event" ' +
          (preview ? "" : 'data-action="work(' + s.id + "," + i + ')"') +
          '><span class="mark ' +
          (check ? "checked" : i === openStep(s) && !preview ? "due" : "") +
          '">' +
          (check ? icon(5) : i + 1) +
          "</span><b>" +
          t +
          "</b><small>" +
          date(eventDay(s, i)) +
          "</small></" +
          el +
          ">"
        );
      })
      .join("") +
    "</div>"
  );
}
function detail(id) {
  let s = get(id),
    i = openStep(s);
  const acceptance =
    s.reviewed || s.accepted || s.done[1]
      ? s.accepted + (ru ? " принято" : " angenommen")
      : ru
        ? "не проверено"
        : "ungeprüft";
  const hatch =
    s.checked || s.count || s.done[4]
      ? s.count +
        (ru ? " вышло · " : " geschlüpft · ") +
        assigned(id) +
        (ru ? " назначено" : " zugeordnet")
      : ru
        ? "Выход маток ещё не проверен"
        : "Schlupf noch ungeprüft";
  let body =
    '<div class="hero"><div class="label">' +
    (ru ? "Материнская матка " : "Mutter ") +
    s.m +
    bee +
    "</div><p>" +
    s.n +
    (ru
      ? noun(s.n, " мисочка", " мисочки", " мисочек") + " · "
      : " Näpfchen · ") +
    acceptance +
    "<br>" +
    hatch +
    "</p></div>";
  if (i >= 0)
    body +=
      '<button class="primary" data-action="work(' +
      id +
      "," +
      i +
      ')">' +
      stages[i] +
      icon(4) +
      "</button>";
  body +=
    '<p class="notice">' +
    esc([s.label, s.nurse, s.bar, s.age].filter(Boolean).join(" · ")) +
    "</p>" +
    "<p>" +
    outcomes(s).checked +
    (ru ? " проверено · " : " geprüft · ") +
    (s.rejected || 0) +
    (ru ? " отклонено · " : " abgelehnt · ") +
    outcomes(s).pending +
    (ru ? " не проверено<br>" : " ungeprüft<br>") +
    (s.damaged || 0) +
    (ru ? " повреждено · " : " beschädigt · ") +
    (s.failed || 0) +
    (ru
      ? noun(s.failed || 0, " потеря", " потери", " потерь") + " · "
      : " Ausfälle · ") +
    outcomes(s).open +
    (ru ? " без подтверждения выхода</p>" : " Schlupf offen</p>") +
    row(
      1,
      ru ? "Заметки и группы" : "Standnotizen und Gruppen",
      ru
        ? "Воспитательница, наблюдения, судьба маток"
        : "Pflegevolk, Beobachtungen, Verbleib",
      "go(5,0," + id + ")",
    ) +
    row(
      7,
      ru ? "Спаривание" : "Begattung",
      ru
        ? "Место, бронирование и возврат"
        : "Ort, Reservierungen und Rücknahme",
      "go(5,1," + id + ")",
    ) +
    forecast(s) +
    (ru ? "<h3>Расписание · " : "<h3>Zeitplan · ") +
    (s.method === "finisher"
      ? ru
        ? "Стартер и финишер"
        : "Starter und Finisher"
      : s.method === "starter"
        ? ru
          ? "Стартовая семья"
          : "Anbrüter"
        : ru
          ? "Семья с маткой"
          : "Weiselrichtiges Volk") +
    "</h3>" +
    (s.fixedTarget
      ? (ru
          ? '<div class="notice">Доставка назначена · '
          : '<div class="notice">Feste Anlieferung · ') +
        date(s.dates[6]) +
        (addDays(s.start, 16) !== s.dates[6]
          ? ru
            ? " · Проверьте отклонение от плана"
            : " · Abweichung vom Plan prüfen"
          : "") +
        "</div>"
      : "") +
    timeline(s) +
    (!s.archived
      ? row(
          0,
          ru ? "Изменить расписание" : "Zeitplan bearbeiten",
          s.manual
            ? ru
              ? "Свои даты"
              : "Eigene Termine"
            : ru
              ? "Изменить отдельные даты"
              : "Einzelne Plantermine anpassen",
          "manualDates(" + id + ")",
        )
      : "") +
    (!s.archived &&
    !s.manual &&
    !s.reviewed &&
    !s.checked &&
    !s.accepted &&
    !s.count &&
    !s.done.slice(1).some(Boolean)
      ? row(
          1,
          ru ? "Изменить дату прививки" : "Umlarven korrigieren",
          ru ? "Просмотреть изменения" : "Vorschau der Terminänderungen",
          "editDates(" + id + ")",
        )
      : "") +
    (!s.archived
      ? row(
          0,
          ru ? "Добавить в календарь" : "In Kalender übernehmen",
          ru
            ? "Открытые задачи с напоминанием"
            : "Offene Termine mit Erinnerung",
          "calendarSheet(" + id + ")",
        )
      : "") +
    row(
      10,
      (ru ? "Племенная матка " : "Zuchtmutter ") + s.m,
      ru ? "Моя пасека" : "Mein Bestand",
      "go(2," + mothers.indexOf(s.m) + ")",
    );
  body +=
    row(
      2,
      ru ? "Отчёт по серии" : "Serienbericht",
      ru ? "Печать, QR-этикетки и экспорт" : "Drucken, QR-Etiketten und Export",
      "go(5,4," + id + ")",
    ) +
    row(
      8,
      ru ? "Повторить серию" : "Serie wiederholen",
      ru ? "Использовать настройки" : "Einstellungen übernehmen",
      "go(1," + id + ")",
    );
  if (s.count)
    body +=
      (ru ? "<h3>Дочерние матки</h3>" : "<h3>Töchter</h3>") + daughters(s);
  body +=
    '<button class="secondary" data-action="archive(' +
    id +
    ')">' +
    (s.archived
      ? ru
        ? "Открыть серию снова"
        : "Serie wieder öffnen"
      : ru
        ? "Отправить в архив"
        : "Serie archivieren") +
    "</button>";
  page(
    (ru ? "Серия " : "Serie ") + pad(id),
    date(s.start) + (ru ? " до " : " bis ") + date(s.dates[6]),
    body,
  );
}
function amountSheet() {
  const form = app.querySelector("section form");
  const old = form.amountPlan;
  const field = (name, label, min, max, value = "") =>
    `<label>${label}<input required type="number" inputmode="numeric" name="${name}" min="${min}" max="${max}" value="${old?.[name] ?? value}"></label>`;
  sheet(
    ru ? "Рассчитать количество" : "Menge berechnen",
    `<form id="quantity"><div class="between">${field("goal", ru ? "Цель по яйцекладке" : "Ziel in Eilage", 1, 999)}${field("reserve", ru ? "Запас" : "Reserve", 0, 999, 0)}${ru ? '</div>\n <p class="notice">Введите свои оценки в процентах. На каждом этапе округляем вверх.</p>\n ' : '</div>\n <p class="notice">Eigene Schätzwerte in Prozent. Jede Stufe wird aufgerundet.</p>\n '}${field("acceptance", ru ? "Приём (%)" : "Annahme (%)", 1, 100)}${field("hatch", ru ? "Пригодно после выхода (%)" : "Einsetzbar nach Schlupf (%)", 1, 100)}${field("laying", ru ? "Яйцекладка после подсадки (%)" : "Eilage nach Einsetzen (%)", 1, 100)}${ru ? '\n <div id="result" aria-live="polite"></div><button class="primary">Применить расчёт</button></form>' : '\n <div id="result" aria-live="polite"></div><button class="primary">Menge übernehmen</button></form>'}`,
  );
  estimate();
}
function estimate() {
  const f = app.querySelector("#quantity");
  const out = f.querySelector("#result");
  out.textContent = "";
  if (!f.matches(":valid")) return;
  const amount = Object.fromEntries(
    [...new FormData(f)].map(([key, v]) => [key, Number(v)]),
  );
  const freeBoxes = boxes.filter((b) => !b).length;
  const {
    grafts,
    boxes: needed,
    cells,
    missingBoxes,
  } = planQuantity({ ...amount, freeBoxes });
  out.innerHTML = `<div class="note">${grafts}${ru ? noun(grafts, " мисочка", " мисочки", " мисочек") + " → " : " Näpfchen → "}${cells}${ru ? noun(cells, " принятый маточник", " принятых маточника", " принятых маточников") + " → " : " angenommene Zellen → "}${needed}${ru ? " нуклеусов<br>" : " Kästchen<br>"}${freeBoxes}${ru ? " сейчас свободно · " : " aktuell frei · "}${missingBoxes ? (ru ? "Не хватает " : "Es fehlen ") + missingBoxes : ru ? "Достаточно" : "Bedarf gedeckt"}</div>`;
  if (grafts > 99) {
    out.innerHTML += ru
      ? "<p>Разделите на несколько серий по 99 мисочек или меньше.</p>"
      : "<p>Bitte auf mehrere Serien mit höchstens 99 Näpfchen aufteilen.</p>";
    return;
  }
  return { amount, grafts };
}
function adoptAmount(e) {
  e.preventDefault();
  const result = estimate();
  if (!result) return;
  const f = app.querySelector("section form");
  f.amountPlan = result.amount;
  f.elements.total.value = result.grafts;
  closeSheet();
  previewPlan();
}
function forecast(s) {
  if (!s.amount) return "";
  const { goal, reserve, hatch, laying: rate } = s.amount;
  const { boxes: needed } = planQuantity({ ...s.amount, freeBoxes: 0 });
  const available =
    boxes.filter((b, i) => !b && isReady(i, s.id)).length + assigned(s.id);
  const confirmed = [...laying].filter((k) => k.startsWith(s.id + "-")).length;
  let text = `${ru ? "Цель " : "Ziel "}${goal}${ru ? " с яйцекладкой + " : " in Eilage + "}${reserve}${ru ? " Запас · " : " Reserve · "}${confirmed}${ru ? " подтверждено" : " bestätigt"}`;
  if (!s.archived) {
    text += `<br>${needed}${ru ? " нуклеусов по плану · " : " Kästchen geplant · "}${available}${ru ? " свободно или закреплено" : " frei oder zugeordnet"}`;
    if (available < needed)
      text += `${ru ? "<br>Сейчас не хватает " : "<br>Es fehlen aktuell "}${needed - available}${ru ? " нуклеусов." : " Kästchen."}`;
    if (s.done[4] || s.done[1]) {
      const expected = Math.max(
        confirmed,
        Math.round(
          ((s.done[4]
            ? s.count
            : ((s.accepted - (s.damaged || 0)) * hatch) / 100) *
            rate) /
            100,
        ),
      );
      text += `${ru ? "<br>Прогноз после этапа " : "<br>Schätzung nach "}${s.done[4] ? (ru ? "Выход маток" : "Schlupf") : ru ? "Приём" : "Annahme"} · ${expected}${ru ? " с яйцекладкой" : " in Eilage"}`;
      if (expected < goal) {
        const missing = goal - expected;
        const follow = planQuantity({
          ...s.amount,
          goal: missing,
          reserve: 0,
          freeBoxes: 0,
        });
        text += `${ru ? "<br>Ожидаемая нехватка " : "<br>Voraussichtlich fehlen "}${missing}${ru ? " до цели. Для дополнительной серии около " : " zum Ziel. Nachserie mit rund "}${follow.grafts}${ru ? " мисочек. " : " Näpfchen. "}${addDays(localDay(), 16) > s.dates[6] ? (ru ? "По этой схеме к назначенной дате доставки уже не успеть." : "Die bisherige Anlieferung ist mit dieser Vorlage nicht mehr erreichbar.") : ru ? "По расчёту доставка ещё возможна. Проверьте наличие мест." : "Anlieferung rechnerisch noch erreichbar. Kapazität prüfen."}`;
      }
    }
  }
  return `<div class="note">${text}${ru ? "<small>Приём " : "<small>Annahme "}${s.amount.acceptance}${ru ? " % · Пригодно " : " % · Einsetzbar "}${hatch}${ru ? " % · Яйцекладка " : " % · Eilage "}${rate} %</small></div>`;
}
function exportable(s) {
  return [
    ...otherTasks()
      .filter((t) => t.id === s.id && t.date >= localDay())
      .map((t, index) => ({
        uid: (s.uid || s.id) + "-extra-" + index + "@imker-zucht",
        title: t.title,
        date: t.date,
      })),
    ...s.dates.flatMap((d, i) =>
      taskExcluded(s, i) || s.done[i] || s.archived || d < localDay()
        ? []
        : [
            {
              uid:
                (s.uid || "legacy-" + s.id + "-" + s.m) +
                "-" +
                i +
                "@imker-zucht",
              title: stages[i] + (ru ? " · Серия " : " · Serie ") + pad(s.id),
              date: d,
              description:
                (ru
                  ? "Вывод маток · Материнская матка "
                  : "Imker Zucht · Mutter ") +
                s.m +
                (ru ? " · План на " : " · Planungsstand ") +
                localDay() +
                (ru
                  ? " · Уточните дату на месте."
                  : " · Termin vor Ort prüfen."),
            },
          ],
    ),
  ];
}
function manualDates(id) {
  const s = get(id);
  sheet(
    ru ? "Изменить расписание" : "Zeitplan bearbeiten",
    (ru
      ? '<p>Проверьте отклонения вручную. Подтверждённые работы сохранятся. Изменённые даты нужно заново импортировать в календарь.</p><form id="manual" data-id="'
      : '<p>Abweichende Zeiten selbst prüfen. Bestätigte Arbeiten bleiben unverändert. Ein geänderter Termin im Kalender muss erneut importiert werden.</p><form id="manual" data-id="') +
      id +
      '">' +
      stages
        .map(
          (t, i) =>
            "<label>" +
            t +
            '<input type="date" name="d' +
            i +
            '" required value="' +
            s.dates[i] +
            '" ' +
            (s.done[i] || i === 0 || (i === 6 && extra.stations?.plans?.[id])
              ? "disabled"
              : "") +
            "></label>",
        )
        .join("") +
      (ru
        ? '<p class="notice" role="alert"></p><button class="primary">Подтвердить изменения</button></form>'
        : '<p class="notice" role="alert"></p><button class="primary">Änderungen bestätigen</button></form>'),
  );
}
function saveManual(e) {
  e.preventDefault();
  const f = e.target,
    s = get(+f.dataset.id),
    next = s.dates.map((_, i) => f.elements["d" + i].value);
  const changed = next.flatMap((d, i) =>
    s.dates[i] === d ? [] : [stages[i] + " " + s.dates[i] + " → " + d],
  );
  if (
    next.some(
      (d, i) =>
        i &&
        d <= next[i - 1] &&
        !(i === 2 && s.method === "starter" && d === next[1]),
    )
  )
    return (f.querySelector("[role=alert]").textContent = ru
      ? "Проверьте порядок дат."
      : "Bitte Reihenfolge der Termine prüfen.");
  if (changed.length) {
    if (
      s.dates[6] !== next[6] &&
      s.fixedTarget &&
      !confirm(
        ru
          ? "Изменить согласованную дату доставки?"
          : "Den festen Belegstellentermin wirklich ändern?",
      )
    )
      return;
    s.manual = true;
    s.dates = next;
    journal(
      (ru ? "Изменение даты · " : "Terminkorrektur · ") + changed.join(", "),
      s.id,
    );
  }
  draw();
}
function agenda() {
  const open = series.flatMap(exportable);
  const more = orderTasks(extra)
    .filter((t) => t.date >= localDay())
    .map((t, i) => ({
      date: t.date,
      title: t.title,
      uid: "auftrag-" + t.date + "-" + i + "@imker-zucht",
    }));
  return [...open, ...more];
}
function allCalendar() {
  const events = agenda();
  sheet(
    ru ? "Напоминания" : "Erinnerungen",
    "<p>" +
      events.length +
      (ru
        ? " предстоящих событий. Импортируйте файл и проверьте напоминание накануне в 18:00 по немецкому времени. При повторном импорте возможны дубликаты.</p>"
        : " offene Termine ab heute. Kalenderdatei importieren und den Alarm am Vorabend um 18 Uhr deutscher Zeit prüfen. Erneuter Import kann Duplikate erzeugen.</p>") +
      (events.length
        ? ru
          ? '<button class="primary" data-action="downloadDates(0)">Экспортировать все события</button>'
          : '<button class="primary" data-action="downloadDates(0)">Alle Termine exportieren</button>'
        : "") +
      (ru
        ? '<button class="secondary" data-action="dailyAlert()">Включить и проверить уведомления</button><p class="notice" id="alerts">Уведомления появляются при открытии или во время работы приложения. Если приложение закрыто, используйте календарь или веб-уведомления.</p>'
        : '<button class="secondary" data-action="dailyAlert()">Tageshinweis aktivieren und testen</button><p class="notice" id="alerts">Hinweise aus der App erscheinen beim Öffnen oder im laufenden Betrieb. Für geschlossene Apps den Kalender nutzen.</p>') +
      (localStorage.getItem("iz-notice")
        ? ru
          ? '<button class="secondary" data-action="offAlert()">Отключить уведомления</button>'
          : '<button class="secondary" data-action="offAlert()">Tageshinweis ausschalten</button>'
        : ""),
  );
}
function offAlert() {
  localStorage.removeItem("iz-notice");
  closeSheet();
}
async function dailyAlert(test = true) {
  try {
    if (demo) return;
    if (!test && !localStorage.getItem("iz-notice")) return;
    if (!("Notification" in window) || !navigator.serviceWorker) throw Error();
    if (test && Notification.permission !== "granted")
      await Notification.requestPermission();
    if (Notification.permission !== "granted") throw Error();
    const now = localDay();
    if (!test && localStorage.getItem("iz-notice") === now) return;
    const n =
      series.reduce(
        (n, s) =>
          n +
          (s.archived
            ? 0
            : s.dates.filter(
                (d, i) => d <= now && !s.done[i] && !taskExcluded(s, i),
              ).length),
        0,
      ) + otherTasks().filter((t) => t.date <= now).length;
    const registration = await navigator.serviceWorker.ready;
    if (test || n)
      await registration.showNotification(ru ? "Вывод маток" : "Imker Zucht", {
        tag: "zucht-tag",
        body:
          n +
          (ru
            ? " открытых задач на сегодня и ранее."
            : " offene Aufgaben bis heute."),
        icon: "./icon-192.png",
      });
    localStorage.setItem("iz-notice", now);
    if (test && app.querySelector("#alerts"))
      app.querySelector("#alerts").textContent = ru
        ? "Пробное уведомление запрошено. Если оно не появилось, проверьте настройки."
        : "Test angefordert. Erscheint kein Hinweis, prüfe die Mitteilungseinstellungen.";
  } catch {
    if (test && app.querySelector("#alerts"))
      app.querySelector("#alerts").textContent = ru
        ? "Уведомления недоступны. Используйте экспорт в календарь."
        : "Mitteilungen sind nicht verfügbar. Verwende den Kalenderexport.";
  }
}

function calendarSheet(id) {
  const count = exportable(get(id)).length;
  sheet(
    ru ? "Экспорт в календарь" : "Kalenderexport",
    count
      ? `<p>${count}${ru ? ' предстоящих событий. Файл содержит напоминания накануне в 18:00 по немецкому времени. Проверьте их после импорта.</p><p>Разовая копия без синхронизации. При повторном импорте возможны дубликаты.</p><button class="primary" data-action="downloadDates(' : ' offene Termine ab heute. Die Datei enthält Erinnerungen für den Vorabend um 18 Uhr deutscher Zeit. Bitte nach dem Import die Alarme im Kalender prüfen.</p><p>Einmalige Kopie. Änderungen werden nicht übernommen. Ein weiterer Import kann doppelte Termine erzeugen.</p><button class="primary" data-action="downloadDates('}${id}${ru ? ')">Скачать календарь</button>' : ')">Kalenderdatei laden</button>'}`
      : ru
        ? "<p>Нет предстоящих событий.</p>"
        : "<p>Keine offenen Termine ab heute.</p>",
  );
}
function downloadDates(id) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([buildCalendar(id ? exportable(get(id)) : agenda())], {
      type: "text/calendar;charset=utf-8",
    }),
  );
  link.download = "Imker-Zucht-Serie-" + pad(id) + "-" + localDay() + ".ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  closeSheet();
}
function editDates(id) {
  const s = get(id);
  sheet(
    ru ? "Изменить дату прививки" : "Umlarven korrigieren",
    `<form id="correction" data-id="${id}${ru ? '"><label>Дата прививки<input name="corrected" type="date" min="1999-12-16" max="2099-12-31" required value="' : '"><label>Umlarvdatum<input name="corrected" type="date" min="1999-12-16" max="2099-12-31" required value="'}${s.start}${ru ? '"></label><div id="changes"></div><button class="primary">Применить даты</button></form>' : '"></label><div id="changes"></div><button class="primary">Termine übernehmen</button></form>'}`,
  );
  showChanges();
}
function showChanges() {
  const f = app.querySelector("#correction"),
    s = get(+f.dataset.id);
  const input = f.elements.corrected;
  f.querySelector("button").disabled = true;
  const out = f.querySelector("#changes");
  out.textContent = "";
  if (!input.validity.valid) return;
  const change = revisedPlan(s, input.value);
  out.innerHTML = change.dates
    .map(
      (d, i) =>
        `<div class="event"><b>${stages[i]}</b><small>${date(s.dates[i])} → ${date(d)}</small></div>`,
    )
    .join("");
  if (change.conflict)
    out.innerHTML += `${ru ? '<p role="alert">Согласованная дата ' : '<p role="alert">Der feste Termin am '}${date(s.dates[6])}${ru ? " сохранится. По схеме доставка была бы " : " bleibt bestehen. Laut Vorlage wäre die Anlieferung am "}${date(change.expected)}. ${change.blocked ? (ru ? "Подготовка не успеет завершиться. Изменение заблокировано." : "Die Vorbereitung wäre zu spät. Änderung gesperrt.") : ru ? "Согласуйте со случным пунктом." : "Bitte mit der Belegstelle klären."}</p>`;
  f.querySelector("button").disabled =
    change.blocked || input.value === s.start;
  return change;
}
function correct(e) {
  e.preventDefault();
  const change = showChanges();
  if (!change || change.blocked) return;
  const s = get(+e.target.dataset.id);
  journal(
    (ru ? "Дата прививки исправлена · " : "Umlarven korrigiert · ") +
      s.start +
      " → " +
      change.dates[0],
    s.id,
  );
  s.dates = change.dates;
  s.start = s.dates[0];
  filter = s.start > localDay() ? 1 : 0;
  draw();
}

function plan(copyId) {
  page(
    ru ? "Запланировать серию" : "Serie planen",
    ru ? "Расписание и расчёт" : "Zeitplan und Bedarf",
    (ru
      ? '<form><label>Метод<select name="method"><option value="colony">Семья с маткой</option><option value="starter">Стартовая семья</option><option value="finisher">Стартер и финишер</option></select></label><label>Первый этап для планирования<select name="skip"><option value="0">Прививка личинок</option><option value="1">Проверить приём</option><option value="2">Переставить рамку</option><option value="3">Изолировать маточники</option><option value="4">Проверить выход маток</option><option value="5">Подготовить нуклеусы</option><option value="6">Доставка</option></select></label><p class="notice">Предыдущие этапы останутся неизвестными. Для расчёта нужна исходная дата.</p><label>Начать расчёт с<select name="mode"><option value="start">Прививка личинок</option><option value="target">Дата доставки на случной пункт</option><option value="delivery">Срок поставки</option></select></label><label id="bufferLabel" hidden>Дней между случным пунктом и поставкой<input name="buffer" type="number" min="1" max="365" placeholder="Запас времени"></label><label>Дата<input name="when" required type="date" min="2000-01-01" max="2099-12-31" value="'
      : '<form><label>Verfahren<select name="method"><option value="colony">Weiselrichtiges Volk</option><option value="starter">Anbrüter</option><option value="finisher">Starter und Finisher</option></select></label><label>Erster zu planender Schritt<select name="skip"><option value="0">Umlarven</option><option value="1">Annahme prüfen</option><option value="2">Umhängen</option><option value="3">Käfigen</option><option value="4">Schlupf prüfen</option><option value="5">Kästchen vorbereiten</option><option value="6">Anlieferung</option></select></label><p class="notice">Frühere Schritte bleiben unbekannt. Für die Terminberechnung ist ein Bezugstag nötig.</p><label>Ausgangspunkt<select name="mode"><option value="start">Umlarven</option><option value="target">Belegstellentermin</option><option value="delivery">Liefertermin</option></select></label><label id="bufferLabel" hidden>Tage zwischen Belegstelle und Lieferung<input name="buffer" type="number" min="1" max="365" placeholder="Eigene Zeitreserve"></label><label>Datum<input name="when" required type="date" min="2000-01-01" max="2099-12-31" value="') +
      localDay() +
      (ru
        ? '"></label><label>Племенная матка · Идентификатор<input name="mom" list="mothers" maxlength="24" title="Буквы, цифры, точка, дефис, косая черта или подчёркивание" required placeholder="Например, M12"><datalist id="mothers">'
        : '"></label><label>Zuchtmutter · Kennung<input name="mom" list="mothers" maxlength="24" title="Buchstaben, Ziffern, Punkt, Bindestrich, Schrägstrich oder Unterstrich" required placeholder="z. B. M12"><datalist id="mothers">') +
      mothers.map((m) => '<option value="' + m + '"></option>').join("") +
      (ru
        ? '</datalist></label><label>Количество мисочек<input name="total" type="number" min="1" max="99" required value="24"></label><button type="button" class="secondary" data-action="amountSheet()">Рассчитать исходя из цели</button><h3>Предпросмотр</h3><div class="notice">Ориентировочная схема Кирххайна с дополнительными проверками. Перед применением проконсультируйтесь со специалистом. Бронирование не выполняется.</div><div id="preview"></div><button class="primary">Создать серию</button></form>'
        : '</datalist></label><label>Näpfchen<input name="total" type="number" min="1" max="99" required value="24"></label><button type="button" class="secondary" data-action="amountSheet()">Menge aus Ziel berechnen</button><h3>Vorschau</h3><div class="notice">Orientierungswerte nach Kirchhain mit zusätzlichen Kontrollen. Vor Nutzung fachlich prüfen. Keine automatische Buchung.</div><div id="preview"></div><button class="primary">Serie anlegen</button></form>'),
  );
  const ref = document.createElement("details");
  ref.innerHTML =
    "<summary>" +
    (ru ? "На чём основан расчёт?" : "Wie wird gerechnet?") +
    "</summary><p>" +
    (ru
      ? "День прививки считается первым. Перестановка через 1, 2 или 4 дня в зависимости от метода. День проверки приёма добавлен для планирования. Возраст личинок влияет на срок выхода. Это ориентиры, а не подтверждение выхода."
      : "Der Umlarvtag zählt als Tag 1. Umhängen folgt je nach Verfahren nach 1, 2 oder 4 Tagen. Die Annahmekontrolle ist ein zusätzlicher Planungstermin. Das Larvenalter beeinflusst den Schlupf. Termine sind Richtwerte, keine bestätigten Ergebnisse.") +
    '</p><a target="_blank" rel="noopener noreferrer" href="https://www.carnica.ch/index.php/downloads-947.html?file=files%2Fcto_layout%2Fpdf%2FBieneninstitut_Kirchhain_Koeniginnenzucht.pdf#page=3">Kirchhain 865 · 2010 · S. 3–5</a>';
  app.querySelector("#preview").before(ref);
  if (copyId) {
    const old = get(copyId),
      f = app.querySelector("form");
    f.elements.method.value = old.method || "colony";
    f.elements.total.value = old.n;
    f.elements.mom.value = old.m;
    f.amountPlan = old.amount;
  }
  previewPlan();
}
function readPlan() {
  const f = app.querySelector("form").elements;
  if (!f.when.value || !f.when.validity.valid) return null;
  const delivery = f.mode.value === "delivery";
  f.buffer.required = delivery;
  f.buffer.disabled = !delivery;
  app.querySelector("#bufferLabel").hidden = !delivery;
  if (delivery && !f.buffer.validity.valid) return null;
  const dates = planDates(
    delivery ? addDays(f.when.value, -Number(f.buffer.value)) : f.when.value,
    delivery ? "target" : f.mode.value,
    f.method.value,
  );
  return {
    id: Math.max(0, ...series.map((s) => s.id)) + 1,
    start: dates[0],
    skip: +f.skip.value,
    method: f.method.value,
    fixedTarget: f.mode.value !== "start",
    ...(delivery ? { delivery: f.when.value } : {}),
    amount: f.total.form.amountPlan ?? null,
    dates,
    n: +f.total.value,
    m: f.mom.value,
    accepted: 0,
    count: 0,
    done: Array(7).fill(false),
  };
}
function previewPlan() {
  const s = readPlan();
  app.querySelector("#preview").innerHTML = s
    ? forecast(s) + timeline(s, true)
    : ru
      ? "Укажите дату и при необходимости запас времени."
      : "Datum und gegebenenfalls Zeitreserve angeben.";
}
function createSeries(e) {
  e.preventDefault();
  const field = e.target.elements.mom;
  if (!motherPattern.test(field.value)) {
    field.setCustomValidity(
      ru
        ? "Введите идентификатор из букв, цифр, точки, дефиса, косой черты или подчёркивания."
        : "Bitte eine Kennung mit Buchstaben, Ziffern, Punkt, Bindestrich, Schrägstrich oder Unterstrich eingeben.",
    );
    field.reportValidity();
    field.oninput = () => field.setCustomValidity("");
    return;
  }
  const s = readPlan();
  if (!s) return;
  if (!mothers.includes(s.m)) mothers.push(s.m);
  s.uid = crypto.randomUUID?.() ?? Date.now().toString(36);
  if (s.delivery)
    extra.tasks.push({
      date: s.delivery,
      id: s.id,
      title:
        (ru ? "Проверить поставку · Серия " : "Lieferung prüfen · Serie ") +
        s.id,
      done: false,
    });
  series.unshift(s);
  journal(ru ? "Серия создана" : "Serie angelegt", s.id);
  filter = s.start > localDay() ? 1 : 0;
  tab = 1;
  trail = [[0, s.id]];
  draw();
}
function setStock(i) {
  stock = i;
  draw();
}
function locationOf(id, num) {
  return boxes.findIndex((q) => q?.id === id && q.num === num);
}
function daughters(s) {
  return Array.from({ length: s.count }, (_, j) => {
    const loc = locationOf(s.id, j + 1);
    return row(
      10,
      "K" + pad(s.id) + "–" + pad(j + 1),
      esc(
        [
          queenLabel(extra, s.id + "-" + (j + 1)),
          extra.groups[s.id + "-" + (j + 1)],
          statusNames[extra.status[s.id + "-" + (j + 1)]],
          ru ? "Материнская матка " : "Mutter ",
        ]
          .filter(Boolean)
          .join(" · "),
      ) +
        s.m +
        " · " +
        (loc < 0 ? (ru ? "Без нуклеуса" : "Ohne Kästchen") : esc(boxName(loc))),
      "go(3," + s.id + "," + (j + 1) + ")",
    );
  }).join("");
}
function inventory() {
  const free = boxes.filter((b, i) => !b && isReady(i, 0)).length;
  let body = segments(
    [ru ? "Матки" : "Königinnen", ru ? "Нуклеусы" : "Kästchen"],
    stock,
    "setStock",
  );
  if (!stock) {
    body += ru
      ? '<input type="search" aria-label="Поиск матки" placeholder="Номер или материнская матка">'
      : '<input type="search" aria-label="Königin suchen" placeholder="Nummer oder Mutter suchen">';
    body +=
      (ru
        ? '<div class="group"><h3>Племенные матки</h3>'
        : '<div class="group"><h3>Zuchtmütter</h3>') +
      mothers
        .map((m, i) =>
          row(
            10,
            m,
            esc(queenLabel(extra, "m:" + m)) +
              (ru ? " Серии · " : " Serien · ") +
              series.filter((s) => s.m === m).length,
            "go(2," + i + ")",
          ),
        )
        .join("") +
      "</div>";
    body +=
      series
        .filter((s) => s.count)
        .map(
          (s) =>
            (ru
              ? '<div class="group"><h3>Серия '
              : '<div class="group"><h3>Serie ') +
            pad(s.id) +
            " · " +
            s.count +
            (s.count === 1
              ? ru
                ? " Дочерняя матка</h3>"
                : " Tochter</h3>"
              : ru
                ? noun(
                    s.count,
                    " дочерняя матка",
                    " дочерние матки",
                    " дочерних маток",
                  ) + "</h3>"
                : " Töchter</h3>") +
            daughters(s) +
            "</div>",
        )
        .join("") +
      (ru
        ? '<p id="empty" hidden>Матка не найдена.</p>'
        : '<p id="empty" hidden>Keine passende Königin gefunden.</p>');
  } else {
    body +=
      '<div class="hero"><div class="label">' +
      free +
      (ru ? " из " : " von ") +
      boxes.length +
      (ru ? " свободно" : " frei") +
      bee +
      "</div><p>" +
      (boxes.length - free) +
      (ru
        ? ' занято или забронировано</p></div><h3>Моя пасека</h3><div class="grid">'
        : ' belegt oder reserviert</p></div><h3>Mein Bestand</h3><div class="grid">') +
      boxes
        .map(
          (q, i) =>
            '<button class="' +
            (q || !isReady(i, 0) ? "taken" : "free") +
            '" data-action="go(4,' +
            i +
            ')">' +
            esc(extra.equipment[i]?.code || pad(i + 1)) +
            "<small>" +
            (q
              ? "K" + pad(q.id) + "–" + pad(q.num)
              : isReady(i, 0)
                ? ru
                  ? "Свободно"
                  : "Frei"
                : ru
                  ? "Забронировано"
                  : "Reserviert") +
            "</small></button>",
        )
        .join("") +
      "</div>";
  }
  if (stock)
    body +=
      (ru
        ? '<input type="search" id="boxfilter" placeholder="Нуклеус, тип или место" aria-label="Поиск нуклеуса">'
        : '<input type="search" id="boxfilter" placeholder="Kästchen, Typ oder Standort" aria-label="Kästchen suchen">') +
      (ru
        ? '<button class="primary" data-action="addBoxes()">Добавить нуклеусы</button>'
        : '<button class="primary" data-action="addBoxes()">Kästchen hinzufügen</button>');
  else if (!mothers.length)
    body += ru
      ? '<p>Здесь появится племенная матка первой серии. После проверки выхода у дочерних маток появятся свои карточки.</p><button class="primary" data-action="go(1)">Запланировать серию</button>'
      : '<p>Die Mutter deiner ersten Serie erscheint hier. Nach der Schlupfkontrolle erhalten ihre Töchter eigene Karten.</p><button class="primary" data-action="go(1)">Serie planen</button>';
  body +=
    row(
      10,
      ru ? "Оценка продуктивности" : "Leistungsprüfung",
      ru ? "Сравнить маток" : "Königinnen vergleichen",
      "go(5,3)",
    ) +
    row(
      2,
      ru ? "Заказы" : "Aufträge",
      ru ? "Продажи и бронирование" : "Verkauf und Reservierungen",
      "go(5,2)",
    );
  page(ru ? "Учёт" : "Bestand", ru ? "Вывод маток" : "Imker Zucht", body);
}
function addBoxes() {
  sheet(
    ru ? "Добавить нуклеусы" : "Kästchen hinzufügen",
    ru
      ? '<form><label>Количество Apidea<input required name="amount" type="number" min="1" max="99" value="1"></label><button class="primary">Добавить</button></form>'
      : '<form><label>Anzahl Apidea<input required name="amount" type="number" min="1" max="99" value="1"></label><button class="primary">Hinzufügen</button></form>',
  );
}
function insertBoxes(e) {
  e.preventDefault();
  boxes.push(...Array(+e.target.elements.amount.value).fill(null));
  draw();
}
function search(v) {
  const clean = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  let any = false;
  for (const g of app.querySelectorAll(".group")) {
    let found = false;
    for (const b of g.querySelectorAll("button")) {
      const show = clean(
        b.textContent + g.querySelector("h3").textContent,
      ).includes(clean(v));
      b.style.display = show ? "" : "none";
      if (show) found = any = true;
    }
    g.hidden = !found;
  }
  app.querySelector("#empty").hidden = any;
}
function mother(i) {
  const m = mothers[i],
    group = series.filter((s) => s.m === m);
  page(
    m,
    ru ? "Племенная матка" : "Zuchtmutter",
    row(
      10,
      ru ? "Племенная книга и оценка" : "Zuchtbuch und Leistung",
      ru ? "Происхождение и оценка" : "Abstammung und Prüfungen",
      "go(5,3,0," + (-i - 1) + ")",
    ) +
      (ru
        ? '<div class="hero"><div class="label">Потомство'
        : '<div class="hero"><div class="label">Nachzucht') +
      bee +
      "</div><p>" +
      (ru ? "Учтённые дочерние матки · " : "Erfasste Töchter · ") +
      group.reduce((n, s) => n + s.count, 0) +
      (ru ? "</p></div><h3>Потомство</h3>" : "</p></div><h3>Nachzucht</h3>") +
      group
        .map((s) =>
          row(
            1,
            (ru ? "Серия " : "Serie ") + pad(s.id),
            date(s.start) + " · " + s.count + (ru ? " вышло" : " geschlüpft"),
            "go(0," + s.id + ")",
          ),
        )
        .join(""),
  );
}
function queen(id, num) {
  const s = get(id),
    loc = locationOf(id, num),
    confirmed = laying.has(id + "-" + num);
  page(
    "K" + pad(id) + "–" + pad(num),
    esc(
      statusNames[extra.status[id + "-" + num]] ||
        (ru ? "Молодая матка" : "Jungkönigin"),
    ),
    (ru
      ? '<div class="hero"><div class="label">Выход подтверждён'
      : '<div class="hero"><div class="label">Schlupf bestätigt') +
      (s.hatchedOn?.[num - 1] ? " · " + date(s.hatchedOn[num - 1]) : "") +
      bee +
      "</div><p>" +
      (loc < 0
        ? ru
          ? "Нуклеус не назначен"
          : "Kein Kästchen zugeordnet"
        : esc(boxName(loc))) +
      "<br>" +
      (confirmed
        ? ru
          ? "Яйцекладка подтверждена"
          : "Eilage bestätigt"
        : ru
          ? "Яйцекладка ещё не проверена"
          : "Eilage noch ungeprüft") +
      "</p></div>" +
      row(
        confirmed ? 5 : 0,
        confirmed
          ? ru
            ? "Яйцекладка подтверждена"
            : "Eilage bestätigt"
          : ru
            ? "Отметить яйцекладку"
            : "Eilage erfassen",
        confirmed
          ? ru
            ? "Исправить запись"
            : "Eintrag korrigieren"
          : ru
            ? "Подтвердить наблюдение"
            : "Beobachtung bestätigen",
        "recordLaying(" + id + "," + num + ")",
      ) +
      row(
        10,
        ru ? "Племенная книга и оценка" : "Zuchtbuch und Leistung",
        esc(
          queenLabel(extra, id + "-" + num) ||
            (ru ? "Метка и родословная" : "Kennzeichnung und Stammbaum"),
        ),
        "go(5,3," + id + "," + num + ")",
      ) +
      row(
        1,
        ru ? "Статус и заметки" : "Verbleib und Notizen",
        esc(
          statusNames[extra.status[id + "-" + num]] ||
            (ru ? "Открыто" : "Offen"),
        ),
        "go(5,0," + id + "," + num + ")",
      ) +
      '<a class="account-link" href="/zucht/konto?queen=' +
      id +
      "-" +
      num +
      (ru ? '">Перенести в дневник</a>' : '">Ins Logbuch übernehmen</a>') +
      (ru ? "<h3>Происхождение</h3>" : "<h3>Herkunft</h3>") +
      row(
        10,
        s.m + "",
        ru ? "Племенная матка" : "Zuchtmutter",
        "go(2," + mothers.indexOf(s.m) + ")",
      ) +
      row(
        1,
        (ru ? "Серия " : "Serie ") + pad(id),
        (ru ? "Прививка личинок · " : "Umlarven · ") + date(s.start),
        "go(0," + id + ")",
      ) +
      (ru ? "<h3>Нуклеус для спаривания</h3>" : "<h3>Begattungskästchen</h3>") +
      (loc < 0
        ? ""
        : row(
            7,
            esc(boxName(loc)),
            ru ? "Моя пасека" : "Mein Bestand",
            "go(4," + loc + ")",
          )) +
      '<button class="primary" data-action="pick(' +
      id +
      "," +
      num +
      ')">' +
      (loc < 0
        ? ru
          ? "Назначить нуклеус"
          : "Kästchen zuordnen"
        : ru
          ? "Сменить нуклеус"
          : "Kästchen wechseln") +
      "</button>",
  );
}
function recordLaying(id, num) {
  const key = id + "-" + num;
  sheet(
    (ru ? "Яйцекладка · K" : "Eilage · K") + pad(id) + "–" + pad(num),
    "<p>" +
      (laying.has(key)
        ? ru
          ? "Отменить подтверждение?"
          : "Die Bestätigung zurücknehmen?"
        : ru
          ? "Вы наблюдали яйцекладку этой матки?"
          : "Hast du die Eilage bei dieser Königin beobachtet?") +
      '</p><button class="primary" data-action="toggleLaying(' +
      id +
      "," +
      num +
      ')">' +
      (laying.has(key)
        ? ru
          ? "Отменить подтверждение"
          : "Bestätigung zurücknehmen"
        : ru
          ? "Подтвердить яйцекладку"
          : "Eilage bestätigen") +
      "</button>",
  );
}
function toggleLaying(id, num) {
  const key = id + "-" + num;
  if (laying.has(key)) laying.delete(key);
  else laying.add(key);
  journal(
    queenName(get(id), num) +
      (laying.has(key)
        ? ru
          ? " · Яйцекладка подтверждена"
          : " · Eilage bestätigt"
        : ru
          ? " · Подтверждение яйцекладки отменено"
          : " · Eilage zurückgenommen"),
    id,
  );
  draw();
}
function box(i) {
  const q = boxes[i],
    available = series
      .flatMap((s) =>
        Array.from({ length: s.count }, (_, k) => ({ id: s.id, num: k + 1 })),
      )
      .filter(
        (x) => active(extra, x.id + "-" + x.num) && locationOf(x.id, x.num) < 0,
      );
  let body =
    '<div class="hero"><div class="label">' +
    (q
      ? ru
        ? "Занято"
        : "Belegt"
      : isReady(i, 0)
        ? ru
          ? "Свободно"
          : "Frei"
        : ru
          ? "Забронировано"
          : "Reserviert") +
    bee +
    (ru ? "</div><p>Моя пасека · " : "</div><p>Mein Bestand · ") +
    esc(boxName(i)) +
    "</p></div>";
  if (q)
    body +=
      row(
        10,
        "K" + pad(q.id) + "–" + pad(q.num),
        (ru ? "Серия " : "Serie ") +
          pad(q.id) +
          (ru ? " · Материнская матка " : " · Mutter ") +
          get(q.id).m,
        "go(3," + q.id + "," + q.num + ")",
      ) +
      '<button class="secondary" data-action="releaseBox(' +
      i +
      (ru ? ')">Освободить нуклеус</button>' : ')">Zuordnung lösen</button>');
  else
    body +=
      (ru ? "<h3>Назначить матку</h3>" : "<h3>Königin zuordnen</h3>") +
      (available
        .map((x) =>
          row(
            10,
            "K" + pad(x.id) + "–" + pad(x.num),
            (ru ? "Серия " : "Serie ") + pad(x.id),
            "assign(" + i + "," + x.id + "," + x.num + ")",
          ),
        )
        .join("") ||
        (ru
          ? "<p>Все дочерние матки уже распределены.</p>"
          : "<p>Alle erfassten Töchter sind bereits zugeordnet.</p>"));
  page(
    esc(boxName(i)),
    ru ? "Нуклеус для спаривания" : "Begattungskästchen",
    body +
      row(
        7,
        ru ? "Данные нуклеуса" : "Kästchendaten",
        esc(
          extra.equipment[i]?.site ||
            (ru ? "Тип, идентификатор и место" : "Typ, Kennung und Standort"),
        ),
        "go(5,5,0," + i + ")",
      ),
  );
}
function releaseBox(i) {
  sheet(
    ru ? "Освободить нуклеус" : "Zuordnung lösen",
    (ru
      ? "<p>Матка останется на учёте. Apidea "
      : "<p>Die Königin bleibt im Bestand. Apidea ") +
      pad(i + 1) +
      (ru
        ? ' освободится.</p><button class="primary" data-action="freeBox('
        : ' wird wieder frei.</p><button class="primary" data-action="freeBox(') +
      i +
      (ru ? ')">Подтвердить</button>' : ')">Bestätigen</button>'),
  );
}
function pick(id, num) {
  if (!active(extra, id + "-" + num))
    return sheet(
      ru ? "Недоступно" : "Nicht verfügbar",
      ru
        ? "<p>Эта матка уже недоступна.</p>"
        : "<p>Diese Königin ist nicht mehr im freien Bestand.</p>",
    );
  const options = boxes
    .map((b, i) =>
      b
        ? ""
        : row(
            7,
            esc(boxName(i)),
            ru ? "Свободно" : "Frei",
            "assign(" + i + "," + id + "," + num + ")",
          ),
    )
    .join("");
  sheet(
    ru ? "Свободный нуклеус" : "Freies Kästchen",
    options ||
      (ru
        ? "<p>Все нуклеусы заняты.</p>"
        : "<p>Alle Kästchen sind belegt.</p>"),
  );
}
function assign(i, id, num) {
  if (boxes[i]) return;
  if (!active(extra, id + "-" + num) || !isReady(i, id))
    return sheet(
      ru ? "Недоступно" : "Nicht verfügbar",
      ru
        ? "<p>Проверьте статус и бронирование.</p>"
        : "<p>Verbleib und Reservierung prüfen.</p>",
    );
  const old = locationOf(id, num);
  if (old >= 0) boxes[old] = null;
  boxes[i] = { id, num };
  journal(queenName(get(id), num) + " → " + boxName(i), id);
  draw();
}
function closeSheet() {
  app.querySelector("aside")?.remove();
  app.querySelectorAll("header,section,nav").forEach((e) => (e.inert = false));
}
function sheet(t, content) {
  closeSheet();
  app.insertAdjacentHTML(
    "beforeend",
    '<aside ><div role="dialog" aria-modal="true" aria-label="' +
      t +
      '"><div class="between"><h2>' +
      t +
      (ru
        ? '</h2><button class="icon" aria-label="Закрыть" data-action="closeSheet()">'
        : '</h2><button class="icon" aria-label="Schließen" data-action="closeSheet()">') +
      icon(6) +
      "</button></div>" +
      content +
      "</div></aside>",
  );
  app.querySelectorAll("header,section,nav").forEach((e) => (e.inert = true));
  app.querySelector("aside button").focus({ preventScroll: true });
}
function work(id, i) {
  if (get(id).archived) return archive(id);
  const s = get(id),
    ctx =
      (ru ? "<p>Серия " : "<p>Serie ") +
      pad(id) +
      " · " +
      s.m +
      " · " +
      date(eventDay(s, i)) +
      "</p>";
  if (i === 1 || i === 4) {
    const max = i === 1 ? s.n : s.accepted;
    if (!max)
      return sheet(
        stages[i],
        ctx +
          (ru
            ? '<p>Сначала укажите число принятых личинок.</p><button class="primary" data-action="work('
            : '<p>Bitte zuerst die Zahl der angenommenen Zellen erfassen.</p><button class="primary" data-action="work(') +
          id +
          (ru
            ? ',1)">Отметить приём</button>'
            : ',1)">Annahme erfassen</button>'),
      );
    return checkCounts(s, i, ctx);
  }
  const info = [
    (ru ? "Прививка " : "Umlarven von ") +
      s.n +
      (ru ? " мисочек. Подтвердите." : " Näpfchen bestätigen."),
    "",
    ru
      ? "Переставить маточники в семью-воспитательницу."
      : "Zellen ins Pflegevolk umhängen.",
    ru
      ? "Подтвердите изоляцию принятых маточников."
      : "Käfigen der angenommenen Zellen bestätigen.",
    "",
    s.count +
      (ru ? " вышло · " : " geschlüpft · ") +
      assigned(id) +
      (ru ? " нуклеусов назначено." : " Kästchen zugeordnet."),
    (ru ? "Случной пункт" : "Belegstelle") +
      (ru
        ? " · Уточните дату на месте. Бронирование не выполняется."
        : " · Termin vor Ort abgleichen. Keine automatische Buchung."),
  ];
  sheet(
    stages[i],
    ctx +
      "<p>" +
      info[i] +
      "</p>" +
      (i === 5
        ? row(
            7,
            ru ? "Посмотреть нуклеусы" : "Kästchen ansehen",
            ru ? "Открыть учёт" : "Bestand öffnen",
            "openBoxes()",
          )
        : "") +
      '<button class="primary" data-action="toggleStep(' +
      id +
      "," +
      i +
      ')">' +
      (s.done[i]
        ? ru
          ? "Открыть снова"
          : "Wieder öffnen"
        : ru
          ? "Отметить выполненной"
          : "Als erledigt markieren") +
      "</button>",
  );
}
function checkCounts(s, i, ctx) {
  const a = i === 1;
  const number = (key, title, n) =>
    "<label>" +
    title +
    '<input id="' +
    key +
    '" type="number" inputmode="numeric" min="0" max="' +
    s.n +
    '" value="' +
    n +
    '" required></label>';
  sheet(
    stages[i],
    ctx +
      (ru
        ? '<label>Дата проверки<input type="date" id="observedDay" required max="'
        : '<label>Kontrolltag<input type="date" id="observedDay" required max="') +
      localDay() +
      '" value="' +
      localDay() +
      (ru
        ? '"></label><details><summary>Распознать числа из диктовки</summary><p class="notice">Продиктуйте с помощью клавиатуры и проверьте числа.</p><textarea id="spoken" rows="2" placeholder="'
        : '"></label><details><summary>Zahlen aus Diktat übernehmen</summary><p class="notice">Mit der Tastatur diktieren, danach Werte prüfen.</p><textarea id="spoken" rows="2" placeholder="') +
      (a
        ? ru
          ? "18 принято, 4 отклонено"
          : "18 angenommen, 4 abgelehnt"
        : ru
          ? "3 вышло, 1 погибла"
          : "3 geschlüpft, 1 ausgefallen") +
      (ru
        ? '"></textarea><button type="button" class="secondary" id="parseCounts">Показать результат</button><p id="proposed"></p></details>'
        : '"></textarea><button type="button" class="secondary" id="parseCounts">Vorschlag anzeigen</button><p id="proposed"></p></details>') +
      number(
        "yes",
        a ? (ru ? "Принято" : "Angenommen") : ru ? "Вышло" : "Geschlüpft",
        a ? s.accepted : s.count,
      ) +
      number(
        "no",
        a
          ? ru
            ? "Отклонено"
            : "Abgelehnt"
          : ru
            ? "Подтверждённые потери при выходе"
            : "Bestätigte Schlupfausfälle",
        a ? s.rejected || 0 : s.failed || 0,
      ) +
      number(
        "damaged",
        ru ? "Повреждено после приёма" : "Beschädigte Zellen nach Annahme",
        s.damaged || 0,
      ) +
      '<p id="remaining" role="status"></p><button class="primary" data-action="recordCounts(' +
      s.id +
      "," +
      i +
      (ru
        ? ',false)">Сохранить проверку</button><button class="secondary" data-action="recordCounts('
        : ',false)">Kontrolle speichern</button><button class="secondary" data-action="recordCounts(') +
      s.id +
      "," +
      i +
      (ru
        ? ',true)">Завершить без данных об остальных</button>'
        : ',true)">Rest unbekannt lassen und abschließen</button>'),
  );
  const dialog = app.querySelector("aside");
  dialog.querySelector("#parseCounts").onclick = () => {
    const proposal = countProposal(dialog.querySelector("#spoken").value, a);
    for (const [key, value] of Object.entries(proposal))
      dialog.querySelector("#" + key).value = value;
    dialog.querySelector("#proposed").textContent = Object.keys(proposal).length
      ? ru
        ? "Изменены только распознанные поля. Проверьте значения."
        : "Nur erkannte Felder geändert. Bitte unten prüfen."
      : ru
        ? "Числа не удалось однозначно определить."
        : "Keine eindeutigen Zahlen erkannt.";
    recordCounts(s.id, i, null);
  };
  dialog.oninput = () => recordCounts(s.id, i, null);
  recordCounts(s.id, i, null);
}
function keyForReduction(s, n) {
  const key = s.id + "-" + n;
  return (
    locationOf(s.id, n) >= 0 ||
    laying.has(key) ||
    extra.status[key] ||
    extra.groups[key] ||
    extra.pedigree?.queens?.[key] ||
    reserved(extra, key) ||
    extra.transfers?.[key]
  );
}
function recordCounts(id, i, finish) {
  const s = get(id),
    a = i === 1,
    dialog = app.querySelector("aside");
  const [yes, no, damaged] = [
    ...dialog.querySelectorAll("input[type=number]"),
  ].map((e) => e.valueAsNumber);
  const temp = {
    ...s,
    damaged,
    ...(a ? { accepted: yes, rejected: no } : { count: yes, failed: no }),
  };
  const { pending, open } = outcomes(temp);
  const rest = a ? pending : open;
  const invalid =
    !!dialog.querySelector("input:invalid") ||
    pending < 0 ||
    open < 0 ||
    Array.from(
      { length: Math.min(99, Math.max(0, s.count - temp.count)) },
      (_, j) => keyForReduction(s, s.count - j),
    ).some(Boolean);
  dialog.querySelector("#remaining").textContent = invalid
    ? ru
      ? "Проверьте числа. Существующие дочерние матки сохранятся."
      : "Zahlen prüfen. Bestehende Töchter bleiben erhalten."
    : yes +
      (ru ? " из " : " von ") +
      (yes + no) +
      (ru ? " подтверждено · " : " bestätigt · ") +
      rest +
      (ru ? " открыто" : " offen");
  dialog
    .querySelectorAll(".primary,.secondary")
    .forEach((b) => (b.disabled = invalid));
  if (invalid || finish === null) return;
  const observed = dialog.querySelector("#observedDay").value;
  if (a && s.accepted !== yes) s.done[4] = false;
  if (!a) {
    const dates =
      s.hatchedOn?.slice(0, yes) ?? Array(s.count).fill(null).slice(0, yes);
    while (dates.length < yes) dates.push(observed);
    temp.hatchedOn = dates;
  }
  Object.assign(s, temp);
  if (a) s.reviewed = true;
  else s.checked = true;
  s.done[i] = finish || rest === 0;
  journal(
    stages[i] +
      (ru ? " от " : " am ") +
      date(observed) +
      " · " +
      yes +
      (ru ? " подтверждено, " : " bestätigt, ") +
      no +
      (ru ? " отрицательно, " : " negativ, ") +
      damaged +
      (ru ? " повреждено, " : " beschädigt, ") +
      rest +
      (ru ? " без результата" : " ohne Ergebnis"),
    id,
  );
  draw();
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (app.querySelector("aside")) closeSheet();
    else if (trail.length) back();
  }
});
function archive(id) {
  const s = get(id);
  sheet(
    (ru ? "Серия " : "Serie ") + pad(id),
    "<p>" +
      (s.archived
        ? ru
          ? "Вернуть открытые задачи в календарь?"
          : "Offene Aufgaben wieder im Kalender anzeigen?"
        : outcomes(s).pending +
          (ru ? " не проверено, " : " ungeprüft, ") +
          outcomes(s).open +
          (ru ? " выход не подтверждён, " : " Schlupf offen, ") +
          assigned(s.id) +
          (ru
            ? " нуклеусов занято. Убрать из календаря и перенести в раздел «Готовые»? Наблюдения и нуклеусы сохранятся."
            : " Kästchen belegt. Aus dem Kalender nehmen und unter „Fertig“ ablegen? Beobachtungen und Kästchen bleiben erhalten.")) +
      '</p><button class="primary" data-action="confirmArchive(' +
      id +
      ')">' +
      (s.archived
        ? ru
          ? "Открыть снова"
          : "Wieder öffnen"
        : ru
          ? "В архив"
          : "Archivieren") +
      "</button>",
  );
}
function confirmArchive(id) {
  const s = get(id);
  s.archived = !s.archived;
  filter = openStep(s) === -1 ? 2 : s.start > localDay() ? 1 : 0;
  tab = 1;
  trail = [];
  draw();
}
const actions = {
  switchLanguage,
  manualDates,
  allCalendar,
  dailyAlert,
  offAlert,
  confirmRestore,
  amountSheet,
  calendarSheet,
  downloadDates,
  editDates,
  archive,
  confirmArchive,
  go,
  back,
  switchTab,
  move,
  work,
  backup,
  setFilter,
  createSeries,
  previewPlan,
  setStock,
  search,
  addBoxes,
  insertBoxes,
  recordLaying,
  toggleLaying,
  pick,
  releaseBox,
  assign,
  closeSheet,
  recordCounts,
  undo,
  ownTask,
  finishTask,
  freeBox,
  openBoxes,
  toggleStep,
  reload: () => location.reload(),
  restore: () => app.querySelector("#file").click(),
};
// Only dispatch known actions with literal numeric or boolean arguments.
function toggleStep(id, i) {
  const s = get(id);
  s.done[i] = !s.done[i];
  journal(
    stages[i] +
      (s.done[i]
        ? ru
          ? " выполнено"
          : " erledigt"
        : ru
          ? " снова открыто"
          : " wieder geöffnet"),
    id,
  );
  draw();
}
app.addEventListener("click", (event) => {
  if (event.defaultPrevented) return;
  if (event.target.matches("aside")) {
    closeSheet();
    return;
  }
  const el = event.target.closest("button[data-action]");
  if (!el) return;
  const [, name, params] = el.dataset.action.match(/^(\w+)\((.*)\)$/);
  actions[name](...JSON.parse("[" + params + "]"));
});
app.addEventListener("submit", (e) =>
  e.target.id === "manual"
    ? saveManual(e)
    : e.target.id === "quantity"
      ? adoptAmount(e)
      : e.target.id === "correction"
        ? correct(e)
        : e.target.elements.amount
          ? insertBoxes(e)
          : createSeries(e),
);
app.addEventListener("change", (e) => {
  if (e.target.closest("#module")) return;
  if (e.target.id === "file") return restoreFile(e.target.files[0]);
  if (e.target.closest("form")?.elements.when) previewPlan();
});
app.addEventListener("input", (e) => {
  if (e.target.form?.id === "quantity") estimate();
  if (e.target.name === "buffer") previewPlan();
  if (e.target.name === "corrected") showChanges();
  if (e.target.name === "total") {
    e.target.form.amountPlan = null;
    previewPlan();
  }
  if (e.target.id === "boxfilter") {
    app
      .querySelectorAll(".grid button")
      .forEach(
        (b, i) =>
          (b.hidden = !(
            boxName(i) +
            " " +
            (extra.equipment[i]?.site || "") +
            " " +
            b.textContent
          )
            .toLowerCase()
            .includes(e.target.value.toLowerCase())),
      );
    return;
  }
  if (e.target.type === "search" && !e.target.closest("#module"))
    search(e.target.value);
});
let pendingRestore;
async function restoreFile(file) {
  if (!file) return;
  app.querySelector("#file").value = "";
  pendingRestore = null;
  try {
    const { data, savedAt } = readBackup(await file.text());
    if (series.length || boxes.length || extra.orders || extra.events.length)
      throw Error();
    pendingRestore = data;
    const daughters = data.series.reduce((sum, s) => sum + s.count, 0);
    const stamp = savedAt
      ? new Date(savedAt).toLocaleString(ru ? "ru-RU" : "de-DE")
      : ru
        ? "Старая копия без даты"
        : "Ältere Sicherung ohne Zeitstempel";
    sheet(
      ru ? "Проверить копию" : "Sicherung prüfen",
      `<p>${stamp}${ru ? '</p><div class="hero"><p>Серии · ' : '</p><div class="hero"><p>Serien · '}${data.series.length}${ru ? "<br>Дочерние матки · " : "<br>Töchter · "}${daughters}${ru ? "<br>нуклеусов · " : "<br>Kästchen · "}${data.boxes.length}${ru ? '</p></div><p>Данные будут перенесены в пустую базу этого браузера.</p><button class="primary" data-action="confirmRestore()">Восстановить копию</button>' : '</p></div><p>Diese Daten werden in den leeren Bestand dieses Browsers übernommen.</p><button class="primary" data-action="confirmRestore()">Sicherung übernehmen</button>'}`,
    );
  } catch {
    sheet(
      ru ? "Не удалось импортировать" : "Import nicht möglich",
      ru
        ? "<p>Неполный или повреждённый файл. Прежние данные сохранены.</p>"
        : "<p>Die Datei ist unvollständig oder ungültig. Vorhandene Daten bleiben erhalten.</p>",
    );
  }
}
function confirmRestore() {
  if (demo || !pendingRestore || series.length || boxes.length) return;
  try {
    validate(pendingRestore);
    revision = saveState(pendingRestore, revision);
    location.reload();
  } catch (err) {
    failure(err);
  }
}
function freeBox(i) {
  boxes[i] = null;
  draw();
}
function openBoxes() {
  stock = 1;
  switchTab(2);
}
start();
if (series) QR();
window.addEventListener("hashchange", QR);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {
    app.insertAdjacentHTML(
      "beforeend",
      ru
        ? '<div role="alert">Автономный запуск недоступен</div>'
        : '<div role="alert">Offline-Start nicht verfügbar</div>',
    );
  });
let lastDay = localDay();
function checkDay() {
  const now = localDay();
  if (now !== lastDay) {
    if (day === lastDay) day = now;
    dailyAlert(false);
    lastDay = now;
    if (!tab && !trail.length && !app.querySelector("aside")) draw();
  }
}
document.addEventListener("visibilitychange", checkDay);
setInterval(checkDay, 60000);
dailyAlert(false);

// A return navigation may restore the page from the back-forward cache.
window.addEventListener("pageshow", (event) => {
  if (!demo && event.persisted) {
    try {
      if ((loadState()?.revision ?? 0) !== revision) location.reload();
    } catch (error) {
      failure(error);
    }
  }
});
