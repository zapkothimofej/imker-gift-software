// Saisonplanung: Zeitfenster, Kapazitäten, Belegung pro Serie, Konflikte. Ohne Imports.
// extra.season = { v:1, from, to, res:[Ressource], use:{ [serienId]: Belegung } }
// Ressource = { id, kind, name, cap, from, to }   (from/to: Verfügbarkeit, null = offen)
// Belegung  = { colony, incubator, bar, box: id|null, bars, boxes: Anzahl, drones:[id], mating: Tage }
// Phasen laut Serie: Pflegevolk und Latten d0–d3, Brutschrank d3–d6, Kästchen und Drohnen d6–d6+mating.

const lang = () => {
  try {
    return (
      typeof window !== "undefined" &&
      window.localStorage.getItem("imker-zucht:language") === "ru"
    );
  } catch {
    return false;
  }
};
let ru = lang();
const t = (de, r) => (ru ? r : de);

export const KINDS = ["colony", "incubator", "bar", "box", "drone"];
const NAMES = {
  colony: ["Pflegevolk", "Воспитатель"],
  incubator: ["Brutschrank", "Инкубатор"],
  bar: ["Latten", "Планки"],
  box: ["Kästchen", "Нуклеусы"],
  drone: ["Drohnenvolk", "Трутневая семья"],
};
const kname = (k) => t(...NAMES[k]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v) =>
  typeof v === "string" &&
  DAY.test(v) &&
  new Date(v + "T00:00:00Z").toISOString().startsWith(v);
const addDays = (d, n) =>
  new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const obj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const label = (s) => `${t("Serie ", "Серия ")}${s.id}${s.m ? ` (${s.m})` : ""}`;
const fmt = (d) =>
  d
    ? new Date(d + "T00:00:00Z").toLocaleDateString(ru ? "ru-RU" : "de-DE", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : t("offen", "открыто");
const blank = () => ({
  colony: null,
  incubator: null,
  bar: null,
  box: null,
  bars: 0,
  boxes: 0,
  drones: [],
  mating: 28,
});

// ---------- Logik ----------

/** Belegungsphasen einer Serie: [{ kind, res, amount, from, to }] */
export function seasonPhases(s, u) {
  if (!u || !Array.isArray(s.dates) || s.dates.length !== 7) return [];
  const [d0, , , d3, , , d6] = s.dates;
  const end = addDays(d6, u.mating);
  return [
    { kind: "colony", res: u.colony, amount: s.n, from: d0, to: d3 },
    { kind: "bar", res: u.bar, amount: u.bars, from: d0, to: d3 },
    { kind: "incubator", res: u.incubator, amount: s.n, from: d3, to: d6 },
    { kind: "box", res: u.box, amount: u.boxes, from: d6, to: end },
    ...u.drones.map((res) => ({
      kind: "drone",
      res,
      amount: 1,
      from: d6,
      to: end,
    })),
  ];
}

/** Konflikte: level "fehler" (Kapazität/Verfügbarkeit) oder "hinweis" (fehlt, außerhalb Saison). */
export function seasonConflicts(extra, series) {
  const sz = extra && extra.season;
  if (!sz) return [];
  const out = [];
  const byId = new Map(sz.res.map((r) => [r.id, r]));
  const load = new Map();
  for (const s of series) {
    const u = sz.use[s.id];
    if (!u || s.archived) continue;
    const add = (level, kind, text) =>
      out.push({ level, sid: s.id, kind, text: `${label(s)}: ${text}` });
    for (const p of seasonPhases(s, u)) {
      if (!p.res) {
        if (p.amount > 0)
          add(
            "hinweis",
            p.kind,
            `${kname(p.kind)} ${t("nicht zugeteilt", "не назначен")}`,
          );
        continue;
      }
      const r = byId.get(p.res);
      if ((r.from && p.from < r.from) || (r.to && p.to > r.to))
        add(
          "fehler",
          p.kind,
          `${r.name} ${t("nur verfügbar", "доступен только")} ${fmt(r.from)}–${fmt(r.to)}`,
        );
      if (p.amount > 0)
        (load.get(r.id) || load.set(r.id, []).get(r.id)).push({
          ...p,
          sid: s.id,
        });
    }
    if (!u.drones.length)
      add(
        "hinweis",
        "drone",
        t(
          "kein Drohnenvolk für die Begattung",
          "нет трутневой семьи для спаривания",
        ),
      );
    const ph = seasonPhases(s, u);
    if ((sz.from && ph[0].from < sz.from) || (sz.to && ph[3].to > sz.to))
      add(
        "hinweis",
        "season",
        t("liegt außerhalb des Saisonfensters", "вне окна сезона"),
      );
  }
  for (const [rid, list] of load) {
    const r = byId.get(rid);
    const seen = new Set();
    for (const a of list) {
      const over = list.filter((b) => b.from <= a.from && a.from <= b.to);
      const sum = over.reduce((n, b) => n + b.amount, 0);
      const key = over
        .map((b) => b.sid)
        .sort()
        .join(",");
      if (sum > r.cap && !seen.has(key)) {
        seen.add(key);
        out.push({
          level: "fehler",
          sid: a.sid,
          sids: over.map((x) => x.sid),
          kind: r.kind,
          res: rid,
          text: `${r.name} ${t("überbucht am", "перегружен")} ${fmt(a.from)}: ${sum}/${r.cap} (${over.map((b) => t("Serie ", "серия ") + b.sid).join(", ")})`,
        });
      }
    }
  }
  return out;
}

/** Auslastung je Ressource: { id, peak, day, free } über alle aktiven Serien. */
export function seasonLoad(extra, series) {
  const sz = extra && extra.season;
  if (!sz) return [];
  const ph = series
    .filter((s) => !s.archived && sz.use[s.id])
    .flatMap((s) => seasonPhases(s, sz.use[s.id]));
  return sz.res.map((r) => {
    const mine = ph.filter((p) => p.res === r.id);
    let peak = 0,
      day = null;
    for (const a of mine) {
      const n = mine
        .filter((b) => b.from <= a.from && a.from <= b.to)
        .reduce((x, b) => x + b.amount, 0);
      if (n > peak) ((peak = n), (day = a.from));
    }
    return { id: r.id, peak, day, free: r.cap - peak, used: mine.length };
  });
}

export function validateSeason(extra, series, boxes) {
  const sz = extra && extra.season;
  if (sz === undefined) return true;
  const fail = (m) => {
    throw new Error(
      `${t("Saisonplan ungültig: ", "План сезона недействителен: ")}${m}`,
    );
  };
  const keys = (o, allowed, what) => {
    if (
      !obj(o) ||
      Object.keys(o).length !== allowed.length ||
      allowed.some((k) => !Object.hasOwn(o, k))
    )
      fail(what);
  };
  const optDay = (v, what) => v === null || isDay(v) || fail(what);
  const int = (v, min, max, what) =>
    (Number.isInteger(v) && v >= min && v <= max) || fail(what);
  const range = (a, b, what) => (
    optDay(a, what),
    optDay(b, what),
    !(a && b && a > b) || fail(what)
  );
  keys(sz, ["v", "from", "to", "res", "use"], t("Struktur", "структура"));
  if (
    sz.v !== 1 ||
    !Array.isArray(sz.res) ||
    sz.res.length > 200 ||
    !obj(sz.use)
  )
    fail(t("Struktur", "структура"));
  range(sz.from, sz.to, t("Saisonfenster", "окно сезона"));
  const ids = new Map();
  for (const r of sz.res) {
    keys(
      r,
      ["id", "kind", "name", "cap", "from", "to"],
      t("Ressource", "ресурс"),
    );
    if (
      typeof r.id !== "string" ||
      !/^[a-z0-9]{1,40}$/i.test(r.id) ||
      ids.has(r.id)
    )
      fail(t("Ressourcenkennung", "ID ресурса"));
    if (!KINDS.includes(r.kind)) fail(t("Ressourcenart", "вид ресурса"));
    if (typeof r.name !== "string" || !r.name.trim() || r.name.length > 80)
      fail(t("Name", "название"));
    int(r.cap, 1, 9999, t("Kapazität", "вместимость"));
    range(r.from, r.to, t("Verfügbarkeit", "доступность"));
    ids.set(r.id, r.kind);
  }
  const known = new Set(series.map((s) => String(s.id)));
  const ref = (v, kind) =>
    v === null ||
    ids.get(v) === kind ||
    fail(`${kname(kind)}: ${t("unbekannte Ressource", "неизвестный ресурс")}`);
  for (const [key, u] of Object.entries(sz.use)) {
    if (!known.has(key))
      fail(`${t("unbekannte Serie ", "неизвестная серия ")}${key}`);
    keys(u, Object.keys(blank()), t("Belegung", "занятость"));
    for (const k of ["colony", "incubator", "bar", "box"]) ref(u[k], k);
    int(u.bars, 0, 999, kname("bar"));
    int(u.boxes, 0, Math.max(999, boxes.length), kname("box"));
    int(u.mating, 7, 60, t("Begattungsdauer", "срок спаривания"));
    if (
      !Array.isArray(u.drones) ||
      u.drones.length > 20 ||
      new Set(u.drones).size !== u.drones.length
    )
      fail(kname("drone"));
    u.drones.forEach((d) => ref(d, "drone"));
  }
  return true;
}

// ---------- Oberfläche ----------

export function season(root, ctx, id = 0) {
  ru = !!ctx.ru;
  const doc = root.ownerDocument || globalThis.document;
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
    return n;
  };
  const btn = (text, fn, cls = "secondary") =>
    el("button", { type: "button", class: cls, text, on: { click: fn } });
  const field = (text, input) => el("label", {}, text + " ", input);
  const num = (value, min, max) =>
    el("input", {
      type: "number",
      inputMode: "numeric",
      min,
      max,
      value: String(value),
    });
  const date = (value) => el("input", { type: "date", value: value || "" });
  const sel = (items, cur) =>
    el(
      "select",
      {},
      ...items.map(([v, x]) =>
        el("option", { value: v, text: x, selected: v === cur }),
      ),
    );
  let expanded = false;
  const step = (n, title, open, ...kids) =>
    el(
      "details",
      { open: open && !expanded && (expanded = true) },
      el("summary", { text: `${n}. ${title}` }),
      ...kids,
    );

  const series = ctx.series || [];
  let sz = structuredClone(
    ctx.extra.season || { v: 1, from: null, to: null, res: [], use: {} },
  );
  const msg = el("p", { class: "notice", hidden: true });
  const commit = (event, fn) => () => {
    const before = structuredClone(sz);
    try {
      fn();
      const trial = { ...ctx.extra, season: sz };
      validateSeason(trial, series, ctx.boxes || []);
      ctx.extra.season = sz;
      ctx.save(event);
      if (ctx.present) {
        const index = Number(root.dataset.panel);
        root.seasonNext = id
          ? before.use[id]
            ? index >= 0 && index < 4
              ? index + 1
              : -1
            : 0
          : 1;
      }
      season(root, ctx, id);
    } catch (e) {
      sz.from = before.from;
      sz.to = before.to;
      sz.res.splice(
        0,
        sz.res.length,
        ...before.res.map((saved) =>
          Object.assign(sz.res.find((x) => x.id === saved.id) || {}, saved),
        ),
      );
      for (const key of Object.keys(sz.use))
        if (!before.use[key]) delete sz.use[key];
      for (const [key, value] of Object.entries(before.use))
        sz.use[key] = Object.assign(sz.use[key] || {}, value);
      msg.textContent = e.message;
      msg.hidden = false;
    }
  };
  const nd = (input) => input.value || null;
  const toInt = (input) => {
    const v = Number(input.value);
    if (!Number.isInteger(v))
      throw new Error(t("Bitte ganze Zahl eingeben.", "Введите целое число."));
    return v;
  };
  const conflicts = seasonConflicts({ season: sz }, series);
  const load = new Map(
    seasonLoad({ season: sz }, series).map((l) => [l.id, l]),
  );
  const s = id ? series.find((x) => x.id === id) : null;

  root.replaceChildren(
    el("h3", {
      text: s
        ? `${t("Saison · ", "Сезон · ")}${label(s)}`
        : t("Saisonplanung", "План сезона"),
    }),
    msg,
  );
  if (id && !s)
    return root.append(
      el("p", {
        class: "notice",
        text: t("Serie nicht gefunden.", "Серия не найдена."),
      }),
    );

  const errs = conflicts.filter(
    (c) =>
      c.level === "fehler" && (!s || c.sid === s.id || c.sids?.includes(s.id)),
  );
  const hints = conflicts.filter(
    (c) =>
      c.level === "hinweis" && (!s || c.sid === s.id || c.sids?.includes(s.id)),
  );
  root.append(
    el(
      "div",
      { class: "hero" },
      el("p", {
        text: errs.length
          ? `${errs.length} ${t("Konflikte", "конфликтов")}`
          : t("Keine Konflikte.", "Конфликтов нет."),
      }),
      ...errs.map((c) => el("p", { class: "notice", text: c.text })),
      hints.length
        ? el(
            "details",
            {},
            el("summary", {
              text: t("Noch offen", "Осталось") + " · " + hints.length,
            }),
            ...hints.map((c) => el("p", { text: c.text })),
          )
        : null,
    ),
  );

  if (!s) {
    // 1. Saisonfenster
    const from = date(sz.from),
      to = date(sz.to);
    root.append(
      step(
        1,
        t("Saisonfenster", "Окно сезона"),
        !sz.from,
        el(
          "div",
          { class: "row" },
          field(t("Von", "С"), from),
          field(t("Bis", "По"), to),
          btn(
            t("Speichern", "Сохранить"),
            commit(
              t("Saisonfenster gespeichert", "Окно сезона сохранено"),
              () => {
                sz.from = nd(from);
                sz.to = nd(to);
              },
            ),
            "primary",
          ),
        ),
      ),
    );

    // 2. Kapazitäten und Verfügbarkeiten
    const list = sz.res.map((r) => {
      const l = load.get(r.id);
      const name = el("input", { value: r.name, maxLength: 80 }),
        cap = num(r.cap, 1, 9999),
        rf = date(r.from),
        rt = date(r.to);
      return el(
        "details",
        {},
        el("summary", {
          text: `${r.name} · ${kname(r.kind)} · ${l.peak}/${r.cap}${l.free < 0 ? " ⚠" : ""}`,
        }),
        el(
          "div",
          { class: "row" },
          field(t("Name", "Название"), name),
          field(t("Kapazität", "Вместимость"), cap),
          field(t("Verfügbar ab", "Доступен с"), rf),
          field(t("bis", "по"), rt),
        ),
        el(
          "div",
          { class: "row" },
          btn(
            t("Übernehmen", "Применить"),
            commit(t("Ressource geändert", "Ресурс изменён"), () => {
              Object.assign(r, {
                name: name.value.trim(),
                cap: toInt(cap),
                from: nd(rf),
                to: nd(rt),
              });
            }),
            "primary",
          ),
          btn(
            t("Entfernen", "Удалить"),
            commit(t("Ressource entfernt", "Ресурс удалён"), () => {
              sz.res = sz.res.filter((x) => x !== r);
              for (const u of Object.values(sz.use)) {
                for (const k of ["colony", "incubator", "bar", "box"])
                  if (u[k] === r.id) u[k] = null;
                u.drones = u.drones.filter((d) => d !== r.id);
              }
            }),
          ),
        ),
      );
    });
    const kind = sel(
      KINDS.map((k) => [k, kname(k)]),
      "colony",
    );
    const name = el("input", {
      maxLength: 80,
      placeholder: t("z. B. Pflegevolk 3", "напр. Воспитатель 3"),
    });
    const cap = num(30, 1, 9999),
      rf = date(sz.from),
      rt = date(sz.to);
    root.append(
      step(
        2,
        t("Kapazitäten und Verfügbarkeit", "Вместимость и доступность"),
        !!sz.from && !sz.res.length,
        el("p", {
          text: t(
            "Pflegevolk/Brutschrank: Zellen · Latten: Stück · Kästchen: Plätze · Drohnenvolk: Völker.",
            "Воспитатель/инкубатор: ячейки · планки: шт. · нуклеусы: места · трутневые: семьи.",
          ),
        }),
        ...list,
        el(
          "div",
          { class: "row" },
          field(t("Art", "Вид"), kind),
          field(t("Name", "Название"), name),
          field(t("Kapazität", "Вместимость"), cap),
          field(t("Verfügbar ab", "Доступен с"), rf),
          field(t("bis", "по"), rt),
          btn(
            t("Hinzufügen", "Добавить"),
            commit(t("Ressource angelegt", "Ресурс добавлен"), () => {
              sz.res.push({
                id:
                  "r" +
                  Date.now().toString(36) +
                  Math.random().toString(36).slice(2, 6),
                kind: kind.value,
                name: name.value.trim(),
                cap: toInt(cap),
                from: nd(rf),
                to: nd(rt),
              });
            }),
            "primary",
          ),
        ),
      ),
    );

    // 3. Belegung je Serie
    const active = series.filter((x) => !x.archived);
    root.append(
      step(
        3,
        t("Belegung je Serie", "Занятость по сериям"),
        sz.res.length > 0,
        ...active.map((x) => {
          const n = conflicts.filter(
            (c) => c.sid === x.id && c.level === "fehler",
          ).length;
          return el(
            "div",
            { class: "row" },
            el("span", {
              text: `${label(x)} · ${fmt(x.dates?.[0])}–${fmt(x.dates?.[6])}`,
            }),
            el("small", {
              text: sz.use[x.id] ? (n ? `${n} ⚠` : "✓") : t("offen", "открыто"),
            }),
            btn(t("Planen", "План"), () =>
              ctx.present ? ctx.go(5, 7, x.id) : season(root, ctx, x.id),
            ),
          );
        }),
        !active.length &&
          el("p", { text: t("Keine aktiven Serien.", "Нет активных серий.") }),
      ),
    );
    ctx.present?.(id);
    return;
  }

  // Serienansicht: je Aufgabe ein Schritt
  const u = sz.use[s.id] || null;
  const back = btn(t("Zur Saison", "К сезону"), () =>
    ctx.present ? ctx.go(5, 7) : season(root, ctx, 0),
  );
  if (!u) {
    root.append(
      el(
        "div",
        { class: "row" },
        btn(
          t("Belegung planen", "Планировать занятость"),
          commit(t("Belegung angelegt", "Занятость создана"), () => {
            sz.use[s.id] = { ...blank(), boxes: s.n };
          }),
          "primary",
        ),
        back,
      ),
    );
    ctx.present?.(id);
    return;
  }
  const ph = seasonPhases(s, u);
  const pick = (kind, cur) =>
    sel(
      [
        ["", t("— keine —", "— нет —")],
        ...sz.res
          .filter((r) => r.kind === kind)
          .map((r) => {
            const l = load.get(r.id);
            return [r.id, `${r.name} (${t("frei", "свободно")} ${l.free})`];
          }),
      ],
      cur || "",
    );
  const slot = (n, kind, amountKey, phase) => {
    const s1 = pick(kind, u[kind]);
    const amt = amountKey && num(u[amountKey], 0, 999);
    return step(
      n,
      `${kname(kind)} · ${fmt(phase.from)}–${fmt(phase.to)}`,
      !u[kind],
      el(
        "div",
        { class: "row" },
        field(kname(kind), s1),
        amt && field(t("Anzahl", "Количество"), amt),
        !amountKey &&
          el("small", { text: `${phase.amount} ${t("Zellen", "ячеек")}` }),
        btn(
          t("Speichern", "Сохранить"),
          commit(`${kname(kind)} ${t("geplant", "запланирован")}`, () => {
            u[kind] = s1.value || null;
            if (amt) u[amountKey] = toInt(amt);
          }),
          "primary",
        ),
      ),
    );
  };
  const mating = num(u.mating, 7, 60);
  const checks = [];
  const drones = sz.res
    .filter((r) => r.kind === "drone")
    .map((r) => {
      const box = el("input", {
        type: "checkbox",
        checked: u.drones.includes(r.id),
        value: r.id,
      });
      checks.push(box);
      return el("label", {}, box, ` ${r.name} (${fmt(r.from)}–${fmt(r.to)})`);
    });
  root.append(
    slot(1, "colony", null, ph[0]),
    slot(2, "bar", "bars", ph[1]),
    slot(3, "incubator", null, ph[2]),
    slot(4, "box", "boxes", ph[3]),
    step(
      5,
      `${kname("drone")} · ${fmt(ph[3].from)}–${fmt(ph[3].to)}`,
      !u.drones.length,
      ...(drones.length
        ? drones
        : [
            el("p", {
              text: t(
                "Erst Drohnenvölker unter Kapazitäten anlegen.",
                "Сначала добавьте трутневые семьи.",
              ),
            }),
          ]),
      el(
        "div",
        { class: "row" },
        field(t("Begattungstage", "Дней спаривания"), mating),
        btn(
          t("Speichern", "Сохранить"),
          commit(t("Begattung geplant", "Спаривание запланировано"), () => {
            u.drones = checks.filter((b) => b.checked).map((b) => b.value);
            u.mating = toInt(mating);
          }),
          "primary",
        ),
      ),
    ),
    el(
      "div",
      { class: "row" },
      back,
      btn(
        t("Belegung löschen", "Удалить занятость"),
        commit(t("Belegung gelöscht", "Занятость удалена"), () => {
          delete sz.use[s.id];
        }),
      ),
    ),
  );
  ctx.present?.(id);
}
