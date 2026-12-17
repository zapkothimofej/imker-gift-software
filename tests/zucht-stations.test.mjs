import test from "node:test";
import assert from "node:assert/strict";
import {
  stations,
  stationTasks,
  validateStations,
  stationConflicts,
  parsePositions,
} from "../public/zucht/stations.js";

// Minimaler DOM-Ersatz: genug für createElement, Text, Listener und Suche.
class Node {
  constructor(tag) {
    this.tagName = tag?.toUpperCase();
    this.children = [];
    this.listeners = {};
    this.parentNode = null;
    this._text = "";
  }
  append(...kids) {
    for (const k of kids) {
      k.parentNode = this;
      this.children.push(k);
    }
  }
  replaceChildren() {
    this.children = [];
  }
  insertBefore(n, ref) {
    n.parentNode = this;
    const i = this.children.indexOf(ref);
    this.children.splice(i < 0 ? this.children.length : i, 0, n);
  }
  get value() {
    if (this._value !== undefined || this.tagName !== "SELECT")
      return this._value ?? "";
    const o = this.children.find((c) => c.selected) || this.children[0];
    return o ? o.value : "";
  }
  set value(v) {
    this._value = v;
  }
  get firstChild() {
    return this.children[0] || null;
  }
  get nextSibling() {
    const c = this.parentNode.children;
    return c[c.indexOf(this) + 1] || null;
  }
  set textContent(v) {
    this.children = [];
    this._text = String(v);
  }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent).join("");
  }
  addEventListener(ev, fn) {
    (this.listeners[ev] ||= []).push(fn);
  }
  fire(ev) {
    for (const fn of this.listeners[ev] || []) fn({ target: this });
  }
  all(pred, out = []) {
    for (const c of this.children) {
      if (pred(c)) out.push(c);
      c.all?.(pred, out);
    }
    return out;
  }
}
const doc = {
  createElement: (t) => new Node(t),
  createTextNode: (t) => {
    const n = new Node();
    n._text = t;
    n.all = () => [];
    return n;
  },
};
const tree = () => {
  const r = new Node("div");
  r.ownerDocument = doc;
  return r;
};
const btn = (root, text) =>
  root.all((n) => n.tagName === "BUTTON" && n.textContent.startsWith(text))[0];

const dates = (d6) => [
  "2026-05-20",
  "2026-05-21",
  "2026-05-23",
  "2026-05-25",
  "2026-05-31",
  "2026-06-01",
  d6,
];
const series = [
  { id: 1, m: "A-12", n: 1, count: 20, dates: dates("2026-06-06") },
  { id: 2, m: "<b>B</b>", n: 2, count: 10, dates: dates("2026-06-22") },
  { id: 3, m: "C", n: 3, count: 5, dates: dates("2026-06-01"), archived: true },
];
const boxes = Array.from({ length: 30 }, () => null);
const profile = {
  id: "p1",
  kind: "beleg",
  name: "Insel",
  place: "Nord",
  url: "https://example.org",
  stay: 14,
  late: 7,
  checklist: ["Gesundheitszeugnis", "Futter"],
  verified: null,
  note: "",
};
const plan = (o = {}) => ({
  kind: "beleg",
  profile: "p1",
  delivery: null,
  extended: false,
  delivered: false,
  returned: null,
  ready: null,
  done: [],
  boxes: [],
  appts: [],
  ...o,
});

function app(extra, id, today = "2026-06-01T08:00:00Z") {
  const root = tree(),
    log = [];
  const ctx = {
    series,
    boxes,
    extra,
    today,
    save: (e) => {
      log.push(e);
      stations(root, ctx, id);
    },
  };
  stations(root, ctx, id);
  return { root, ctx, log };
}

test("Verlängerung macht möglichen Konflikt zur Doppelbelegung, Rücknahme und Einsatzbereitschaft lösen ihn", () => {
  const extra = {
    stations: {
      profiles: [profile],
      plans: {
        1: plan({ boxes: [1, 2, 3], delivered: true }),
        2: plan({ kind: "stand", profile: null, boxes: [3, 4] }),
      },
    },
  };
  validateStations(extra, series, boxes);
  let c = stationConflicts(extra, series, boxes, 2, "2026-06-01");
  assert.deepEqual(
    c.map((x) => [x.box, x.level]),
    [[3, "möglich"]],
  );
  extra.stations.plans[1].extended = true;
  assert.equal(
    stationConflicts(extra, series, boxes, 2, "2026-06-01")[0].level,
    "sicher",
  );
  extra.stations.plans[1].returned = "2026-06-21";
  assert.match(
    stationConflicts(extra, series, boxes, 2, "2026-06-01")[0].text,
    /Einsatzbereitschaft offen/,
  );
  extra.stations.plans[1].ready = "2026-06-21";
  assert.deepEqual(stationConflicts(extra, series, boxes, 2, "2026-06-01"), []);
});

test("belegte Kästchen aus fremder Serie werden erkannt", () => {
  const b = [...boxes];
  b[4] = { id: 1, num: 7 };
  const extra = {
    stations: {
      profiles: [],
      plans: { 2: plan({ kind: "stand", profile: null, boxes: [5] }) },
    },
  };
  const c = stationConflicts(extra, series, b, 2, "2026-06-01");
  assert.equal(c[0].level, "belegt");
  assert.match(c[0].text, /Tochter 7/);
});

test("Termine: Checkliste, Anlieferung, verschobene Abholung, eigene Termine; archiviert ausgelassen", () => {
  const extra = {
    stations: {
      profiles: [profile],
      plans: {
        1: plan({
          done: ["Futter"],
          appts: [
            { id: "t1", date: "2026-06-03", title: "Transport", done: false },
            { id: "t2", date: "2026-06-02", title: "alt", done: true },
          ],
        }),
        3: plan(),
      },
    },
  };
  assert.deepEqual(stationTasks(extra, series), [
    { id: 1, date: "2026-06-03", title: "Transport · Serie 1 (A-12)" },
    {
      id: 1,
      date: "2026-06-05",
      title: "Checkliste Insel: 1 offen · Serie 1 (A-12)",
    },
    { id: 1, date: "2026-06-06", title: "Anlieferung Insel · Serie 1 (A-12)" },
    { id: 1, date: "2026-06-20", title: "Abholung Insel · Serie 1 (A-12)" },
  ]);
  Object.assign(extra.stations.plans[1], { delivered: true, extended: true });
  assert.ok(
    stationTasks(extra, series).some(
      (t) => t.date === "2026-06-27" && /verschoben/.test(t.title),
    ),
  );
  Object.assign(extra.stations.plans[1], {
    returned: "2026-06-27",
    boxes: [1],
  });
  assert.ok(
    stationTasks(extra, series).some((t) => /einsatzbereit/.test(t.title)),
  );
  assert.deepEqual(stationTasks({}, series), []);
});

test("Import-Prüfung wirft bei fehlerhaften Daten", () => {
  const ok = () => ({
    stations: { profiles: [structuredClone(profile)], plans: { 1: plan() } },
  });
  assert.equal(validateStations({}, series, boxes), true);
  validateStations(ok(), series, boxes);
  const bad = [
    (x) => {
      x.stations.plans = [];
    },
    (x) => {
      x.stations.plans[99] = plan();
    },
    (x) => {
      x.stations.plans.__proto__x = plan();
    },
    (x) => {
      x.stations.plans[1].profile = "nope";
    },
    (x) => {
      x.stations.plans[1].kind = "stand";
    },
    (x) => {
      x.stations.plans[1].boxes = [31];
    },
    (x) => {
      x.stations.plans[1].boxes = [2, 2];
    },
    (x) => {
      x.stations.plans[1].delivery = "2026-02-30";
    },
    (x) => {
      x.stations.plans[1].ready = "2026-06-20";
    },
    (x) => {
      x.stations.profiles.push(structuredClone(profile));
    },
    (x) => {
      x.stations.profiles[0].stay = -1;
    },
    (x) => {
      x.stations.plans[1].appts = [
        { id: "a", date: "x", title: "t", done: false },
      ];
    },
  ];
  for (const f of bad) {
    const x = ok();
    f(x);
    assert.throws(() => validateStations(x, series, boxes), /ungültig/);
  }
  assert.deepEqual(parsePositions("1-3, 5 5", 10), [1, 2, 3, 5]);
  assert.throws(() => parsePositions("0-2", 10));
});

test("Oberfläche: planen, Profil anlegen, reservieren, verschieben, Rücknahme bestätigen", () => {
  const extra = {};
  let { root, log, ctx } = app(extra, 2);
  assert.ok(root.all((n) => n.tagName === "FORM").length === 0);
  assert.ok(
    root
      .all((n) => n.tagName === "BUTTON")
      .every((b) => b.type === "button" && !("dataset" in b)),
  );
  // Titel wird als Text gesetzt, nicht als HTML
  assert.ok(
    root.all((n) => n.tagName === "H3")[0].textContent.includes("<b>B</b>"),
  );

  const newProfile = root.all(
    (n) => n.tagName === "DETAILS" && n.textContent.startsWith("Neues Profil"),
  )[0];
  const inputs = newProfile.all(
    (n) => n.tagName === "INPUT" || n.tagName === "TEXTAREA",
  );
  inputs[0].value = "Puan <Klent>"; // Name
  newProfile.all((n) => n.tagName === "TEXTAREA")[0].value =
    "Zeugnis\nZeugnis\nKästchen markiert";
  btn(newProfile, "Profil anlegen").fire("click");
  assert.equal(
    root
      .all((n) => n.className === "notice" && !n.hidden)
      .map((n) => n.textContent)
      .join(),
    "",
  );
  assert.equal(extra.stations.profiles[0].name, "Puan <Klent>");
  assert.deepEqual(extra.stations.profiles[0].checklist, [
    "Zeugnis",
    "Kästchen markiert",
  ]);
  assert.equal(extra.stations.profiles[0].stay, 14);

  root.all((n) => n.tagName === "SELECT")[1].value =
    extra.stations.profiles[0].id;
  btn(root, "Begattung planen").fire("click");
  assert.equal(extra.stations.plans[2].kind, "beleg");

  const pos = root.all((n) => n.placeholder === "z. B. 1-12, 15")[0];
  pos.value = "1-4";
  btn(root, "Reservieren").fire("click");
  assert.deepEqual(extra.stations.plans[2].boxes, [1, 2, 3, 4]);
  const pos2 = root.all((n) => n.placeholder === "z. B. 1-12, 15")[0];
  pos2.value = "99";
  btn(root, "Reservieren").fire("click");
  assert.match(
    root.all((n) => n.className === "notice" && !n.hidden)[0].textContent,
    /zwischen 1 und 30/,
  );

  const cb = root.all((n) => n.type === "checkbox")[0];
  cb.checked = true;
  cb.fire("change");
  assert.deepEqual(extra.stations.plans[2].done, ["Zeugnis"]);

  btn(root, "Anlieferung bestätigen").fire("click");
  btn(root, "Abholung verschieben").fire("click");
  assert.equal(extra.stations.plans[2].extended, true);
  assert.ok(root.textContent.includes("Rücknahme verschoben"));
  root.all((n) => n.type === "date" && n.value === "2026-06-01").at(-2).value =
    "2026-07-13";
  btn(root, "Rücknahme bestätigen").fire("click");
  assert.equal(extra.stations.plans[2].returned, "2026-07-13");
  btn(root, "Kästchen einsatzbereit").fire("click");
  assert.equal(extra.stations.plans[2].ready, "2026-07-13");
  assert.deepEqual(log, [
    "Profil angelegt",
    "Begattung geplant",
    "Kästchen reserviert",
    "Checkliste aktualisiert",
    "Anlieferung bestätigt",
    "Rücknahme verschoben",
    "Rücknahme bestätigt",
    "Kästchen einsatzbereit",
  ]);
  validateStations(extra, series, boxes);
  assert.ok(ctx);
});

test("Oberfläche: Konflikt mit Vorschlag, archivierte Serie nur lesbar", () => {
  const extra = {
    stations: {
      profiles: [profile],
      plans: {
        1: plan({ boxes: [1, 2], extended: true, delivered: true }),
        2: plan({ boxes: [2] }),
        3: plan(),
      },
    },
  };
  const { root } = app(extra, 2);
  assert.ok(root.textContent.includes("Doppelbelegung mit Serie 1"));
  assert.ok(/Konfliktfrei wären: 3, 4/.test(root.textContent));
  const arch = app(extra, 3).root;
  assert.ok(arch.textContent.includes("nur Ansicht"));
  assert.ok(arch.all((n) => n.tagName === "BUTTON").every((b) => b.disabled));
});
