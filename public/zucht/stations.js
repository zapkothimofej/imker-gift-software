// Begattung: Stand, Belegstelle, Besamung. Lokal in ctx.extra.stations, ohne Abhängigkeiten.
// Datenmodell:
// stations = { profiles: [Profil], plans: { [serienId]: Plan } }
// Profil = { id, kind, name, place, url, stay, late, checklist: [Text], verified: Datum|null, note }
// Plan   = { kind, profile: id|null, delivery: Datum|null, extended, delivered, returned, ready: Datum|null,
//            done: [Checklistentext], boxes: [Position], appts: [{ id, date, title, done }] }

export const KINDS = {
  stand: {
    name: "Standbegattung",
    in: "Aufstellung am Stand",
    out: "Eilage-Kontrolle",
    stay: 21,
    late: 0,
  },
  beleg: {
    name: "Belegstelle",
    in: "Anlieferung",
    out: "Abholung",
    stay: 14,
    late: 7,
  },
  besamung: {
    name: "Besamung",
    in: "Besamungstermin",
    out: "Rückgabe",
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
    ? new Intl.DateTimeFormat("de-DE", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(d + "T00:00:00Z"))
    : "offen";
const uid = (p) =>
  p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const label = (s) => `Serie ${s.id}${s.m ? ` (${s.m})` : ""}`;
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");

export function parsePositions(text, max) {
  const out = new Set();
  for (const part of String(text)
    .split(/[,;\s]+/)
    .filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) throw new Error(`„${part}“ ist keine Kästchenposition.`);
    const a = +m[1],
      b = m[2] ? +m[2] : a;
    if (a < 1 || b < a || b > max)
      throw new Error(`Positionen müssen zwischen 1 und ${max} liegen.`);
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
          text: `Kästchen ${box}: Doppelbelegung mit ${label(o)}`,
        });
      else if (overlap(w.start, w.worst, ow.start, ow.worst))
        out.push({
          box,
          other: o.id,
          level: "möglich",
          text: `Kästchen ${box}: möglicher Konflikt mit ${label(o)} (${op.returned || plan.returned ? "Einsatzbereitschaft offen" : "spätere Abholung"})`,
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
        text: `Kästchen ${box}: derzeit mit Tochter ${occ.num} aus ${o ? label(o) : "unbekannter Serie"} belegt`,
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
          title: `Checkliste${where}: ${open} offen · ${label(s)}`,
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
        title: `${k.out}${where} · ${label(s)}${plan.extended ? " (verschoben)" : ""}`,
      });
    else if (!plan.ready && plan.boxes.length)
      out.push({
        id: s.id,
        date: plan.returned,
        title: `Kästchen einsatzbereit melden · ${label(s)}`,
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
    throw new Error(`Begattungsdaten ungültig: ${m}`);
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
    fail("Struktur");
  const ids = new Set();
  for (const p of st.profiles) {
    if (!obj(p)) fail("Profil");
    text(p.id, 40, "Profilkennung");
    if (ids.has(p.id)) fail(`doppeltes Profil ${p.id}`);
    ids.add(p.id);
    if (!KINDS[p.kind]) fail("Profilart");
    text(p.name, 120, "Profilname");
    if (!p.name.trim()) fail("leerer Profilname");
    text(p.place, 200, "Ort");
    text(p.url, 500, "Link");
    text(p.note, 2000, "Notiz");
    int(p.stay, 120, "Aufenthaltsdauer");
    int(p.late, 60, "Verlängerung");
    optDay(p.verified, "Prüfdatum");
    if (!Array.isArray(p.checklist) || p.checklist.length > 50)
      fail("Checkliste");
    p.checklist.forEach((c) => text(c, 200, "Checklistenpunkt"));
  }
  const known = new Map(series.map((s) => [String(s.id), s]));
  for (const [key, plan] of Object.entries(st.plans)) {
    const s = known.get(key);
    if (!s) fail(`unbekannte Serie ${key}`);
    if (!obj(plan) || !KINDS[plan.kind]) fail("Begattungsart");
    if (plan.profile !== null) {
      const p = st.profiles.find((x) => x.id === plan.profile);
      if (!p) fail(`unbekanntes Profil ${plan.profile}`);
      if (p.kind !== plan.kind) fail("Profil passt nicht zur Begattungsart");
    }
    optDay(plan.delivery, "Anlieferung");
    if (!isDay(plan.delivery || s.dates[6]))
      fail(`Serie ${s.id} ohne Anlieferungsdatum`);
    optDay(plan.returned, "Rücknahme");
    optDay(plan.ready, "Einsatzbereitschaft");
    if (plan.ready && !plan.returned) fail("Einsatzbereit ohne Rücknahme");
    if (plan.returned && plan.ready && plan.ready < plan.returned)
      fail("Einsatzbereit vor Rücknahme");
    if (
      typeof plan.extended !== "boolean" ||
      typeof plan.delivered !== "boolean"
    )
      fail("Status");
    if (plan.returned && !plan.delivered) fail("Rücknahme ohne Anlieferung");
    if (!Array.isArray(plan.done)) fail("Checkliste");
    plan.done.forEach((c) => text(c, 200, "Checklistenpunkt"));
    if (
      !Array.isArray(plan.boxes) ||
      new Set(plan.boxes).size !== plan.boxes.length
    )
      fail("Kästchenreservierung");
    for (const b of plan.boxes)
      if (!Number.isInteger(b) || b < 1 || b > boxes.length)
        fail(`Kästchen ${b} existiert nicht`);
    if (!Array.isArray(plan.appts) || plan.appts.length > 100) fail("Termine");
    for (const a of plan.appts) {
      if (!obj(a) || !isDay(a.date) || typeof a.done !== "boolean")
        fail("Termin");
      text(a.id, 40, "Terminkennung");
      text(a.title, 200, "Termintitel");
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
    root.append(el("p", { class: "notice", text: "Serie nicht gefunden." }));
    return;
  }
  const st = ctx.extra.stations || { profiles: [], plans: {} };
  const plan = st.plans[id];
  const kindOpts = Object.entries(KINDS).map(([k, v]) => [k, v.name]);
  root.append(el("h3", { text: `Begattung · ${label(s)}` }), msg);

  if (!plan) {
    const kind = el("select", {}, ...opts(kindOpts, "beleg"));
    const prof = el(
      "select",
      {},
      ...opts(
        [
          ["", "Ohne Profil (Standardwerte)"],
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
          text: `Noch keine Begattung geplant. ${KINDS.beleg.in} laut Serie am ${fmt(s.dates[6])}.`,
        }),
        el(
          "div",
          { class: "row" },
          field("Art", kind),
          field("Profil", prof),
          button(
            "Begattung planen",
            act("Begattung geplant", () => {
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
        ["", "Ohne Profil"],
        ...st.profiles
          .filter((p) => p.kind === plan.kind)
          .map((p) => [p.id, p.name]),
      ],
      plan.profile || "",
    ),
  );
  const backDate = el("input", { type: "date", value: today });
  const status = plan.ready
    ? `Kästchen einsatzbereit seit ${fmt(plan.ready)}`
    : plan.returned
      ? `Zurückgenommen am ${fmt(plan.returned)} · Einsatzbereitschaft offen`
      : plan.delivered
        ? w.due < today
          ? `${k.out} überfällig seit ${fmt(w.due)}`
          : `Unterwegs bis ${fmt(w.due)}`
        : `${k.in} geplant`;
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
        text: `${k.in}: ${fmt(w.start)} · ${k.out}: ${fmt(w.pickup)}${w.late !== w.pickup ? ` · spätestens ${fmt(w.late)}` : ""}`,
      }),
      plan.extended
        ? el("p", {
            class: "notice",
            text: `Rücknahme verschoben auf ${fmt(w.late)}.`,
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
              text: "Angaben der Station",
            }),
            prof.verified
              ? ` · geprüft am ${fmt(prof.verified)}`
              : " · Angaben ungeprüft",
          )
        : null,
      el(
        "div",
        { class: "row" },
        field(k.in, deliv),
        button(
          "Datum übernehmen",
          act("Begattungstermin geändert", () => {
            if (!isDay(deliv.value))
              throw new Error("Bitte ein gültiges Datum wählen.");
            plan.delivery = deliv.value === s.dates[6] ? null : deliv.value;
          }),
        ),
        field("Profil", profSel),
        button(
          "Profil zuweisen",
          act("Begattungsprofil zugewiesen", () => {
            plan.profile = profSel.value || null;
          }),
        ),
      ),
      el(
        "div",
        { class: "row" },
        !plan.delivered
          ? button(
              `${k.in} bestätigen`,
              act(`${k.in} bestätigt`, () => {
                plan.delivered = true;
              }),
              "primary",
            )
          : null,
        plan.delivered && !plan.returned && w.late !== w.pickup
          ? button(
              plan.extended
                ? "Verschiebung zurücknehmen"
                : `${k.out} verschieben (+${w.late > w.pickup ? Math.round((Date.parse(w.late) - Date.parse(w.pickup)) / 864e5) : 0} Tage)`,
              act(
                plan.extended
                  ? "Rücknahme wieder regulär"
                  : "Rücknahme verschoben",
                () => {
                  plan.extended = !plan.extended;
                },
              ),
            )
          : null,
        plan.delivered && !plan.returned
          ? field("Rücknahme am", backDate)
          : null,
        plan.delivered && !plan.returned
          ? button(
              "Rücknahme bestätigen",
              act("Rücknahme bestätigt", () => {
                if (!isDay(backDate.value) || backDate.value < w.start)
                  throw new Error("Rücknahme muss nach dem Anliefern liegen.");
                plan.returned = backDate.value;
              }),
              "primary",
            )
          : null,
        plan.returned && !plan.ready
          ? button(
              "Kästchen einsatzbereit",
              act("Kästchen einsatzbereit", () => {
                plan.ready = today < plan.returned ? plan.returned : today;
              }),
              "primary",
            )
          : null,
        plan.delivered
          ? button(
              "Bestätigungen zurücksetzen",
              act("Begattungsstatus zurückgesetzt", () => {
                Object.assign(plan, {
                  delivered: false,
                  returned: null,
                  ready: null,
                });
              }),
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
      el("h3", { text: "Checkliste" }),
      el("p", {
        class: "note",
        text: "Eigene Erinnerung, keine Bestätigung der Station.",
      }),
    );
    for (const item of prof.checklist) {
      const cb = el("input", {
        type: "checkbox",
        checked: plan.done.includes(item),
      });
      cb.addEventListener(
        "change",
        act("Checkliste aktualisiert", () => {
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
      placeholder: "z. B. Transport klären",
    });
  root.append(
    el(
      "div",
      {},
      el("h3", { text: "Termine" }),
      ...[...plan.appts]
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map((a) =>
          el(
            "div",
            { class: "row" },
            el("span", {
              text: `${fmt(a.date)} · ${a.title}${a.done ? " · erledigt" : a.date < today ? " · überfällig" : ""}`,
            }),
            button(
              a.done ? "Wieder öffnen" : "Erledigt",
              act("Termin aktualisiert", () => {
                a.done = !a.done;
              }),
            ),
            button(
              "Entfernen",
              act("Termin entfernt", () => {
                plan.appts = plan.appts.filter((x) => x !== a);
              }),
            ),
          ),
        ),
      el(
        "div",
        { class: "row" },
        field("Datum", apDate),
        field("Titel", apTitle),
        button(
          "Termin hinzufügen",
          act("Termin hinzugefügt", () => {
            const t = apTitle.value.trim();
            if (!t || !isDay(apDate.value))
              throw new Error("Datum und Titel angeben.");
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
  const pos = el("input", { type: "text", placeholder: "z. B. 1-12, 15" });
  const free = freeBoxes(ctx.extra, series, boxes, id, today);
  root.append(
    el(
      "div",
      {},
      el("h3", { text: "Kästchen" }),
      el("p", {
        text: plan.boxes.length
          ? `Reserviert (${plan.boxes.length}): ${plan.boxes.join(", ")}`
          : "Keine Kästchen reserviert.",
      }),
      el("p", {
        class: "note",
        text: `Belegt ${fmt(w.start)} bis ${w.end === INF ? "offen" : fmt(w.end)}${w.worst !== w.end ? `, ungünstigstenfalls bis ${w.worst === INF ? "Einsatzbereitschaft" : fmt(w.worst)}` : ""}.`,
      }),
      ...conflicts.map((c) => el("p", { class: "notice", text: c.text })),
      conflicts.length
        ? el("p", {
            class: "note",
            text: free.length
              ? `Konfliktfrei wären: ${free.join(", ")}. Es wird nichts automatisch umgebucht.`
              : "Kein konfliktfreies Kästchen frei. Neuen Termin prüfen.",
          })
        : null,
      boxes.length
        ? el(
            "div",
            { class: "row" },
            field("Positionen", pos),
            button(
              "Reservieren",
              act("Kästchen reserviert", () => {
                plan.boxes = [
                  ...new Set([
                    ...plan.boxes,
                    ...parsePositions(pos.value, boxes.length),
                  ]),
                ].sort((a, b) => a - b);
              }),
            ),
            button(
              "Freigeben",
              act("Kästchen freigegeben", () => {
                const rm = parsePositions(pos.value, boxes.length);
                plan.boxes = plan.boxes.filter((b) => !rm.includes(b));
              }),
            ),
            plan.boxes.length
              ? button(
                  "Alle freigeben",
                  act("Alle Kästchen freigegeben", () => {
                    plan.boxes = [];
                  }),
                )
              : null,
          )
        : el("p", { class: "note", text: "Keine Kästchen angelegt." }),
    ),
  );

  root.append(profileEditor());
  root.append(
    el(
      "div",
      { class: "row" },
      button(
        "Begattungsplanung entfernen",
        act("Begattungsplanung entfernt", () => {
          if (
            globalThis.confirm &&
            !globalThis.confirm("Begattungsplanung dieser Serie entfernen?")
          )
            return false;
          delete st.plans[id];
        }),
      ),
    ),
  );
  return finish();

  function profileEditor() {
    const d = el(
      "details",
      {},
      el("summary", { text: `Profile (${st.profiles.length})` }),
      el("p", {
        class: "note",
        text: "Profile gelten für alle Serien. Angaben je Saison mit Quelle prüfen.",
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
        if (!name) throw new Error("Profilname fehlt.");
        const kd = KINDS[f.kind.value];
        const num = (v, def, max) => {
          if (v === "") return def;
          const n = Number(v);
          if (!Number.isInteger(n) || n < 0 || n > max)
            throw new Error("Tage als ganze Zahl angeben.");
          return n;
        };
        if (used && f.kind.value !== p.kind)
          throw new Error("Die Art eines verwendeten Profils bleibt fest.");
        const url = f.url.value.trim();
        if (url && !safeUrl(url))
          throw new Error("Link muss mit http:// oder https:// beginnen.");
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
              ? `${p.name} · ${KINDS[p.kind].name}${used ? " · in Verwendung" : ""}`
              : "Neues Profil",
          }),
          field("Art", f.kind),
          field("Name", f.name),
          field("Ort", f.place),
          field("Link", f.url),
          field("Tage bis Rücknahme", f.stay),
          field("Spätere Rücknahme (+Tage)", f.late),
          field("Angaben geprüft am", f.verified),
          field("Checkliste (eine Zeile je Punkt)", f.checklist),
          field("Notiz", f.note),
          el(
            "div",
            { class: "row" },
            p
              ? button(
                  "Profil speichern",
                  act("Profil gespeichert", () => {
                    Object.assign(p, read());
                  }),
                  "primary",
                )
              : button(
                  "Profil anlegen",
                  act("Profil angelegt", () => {
                    st.profiles.push({ id: uid("p"), ...read() });
                  }),
                  "primary",
                ),
            p && !used
              ? button(
                  "Profil löschen",
                  act("Profil gelöscht", () => {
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
        el("p", { class: "notice", text: "Archivierte Serie: nur Ansicht." }),
        root.firstChild.nextSibling,
      );
      for (const c of controls) if (c.tagName !== "OPTION") c.disabled = true;
    }
  }
}
