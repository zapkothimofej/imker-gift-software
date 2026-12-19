import { ru } from "./language.js";
import { art } from "./art.js";
const t = (de, ruText) => (ru ? ruText : de);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  node.className = cls;
  if (text) node.textContent = text;
  return node;
};
function button(label, fn, cls = "quiet") {
  const b = el("button", cls, label);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function fold(title, items) {
  if (!items.length) return;
  const d = el("details", "extraFields");
  items[0].before(d);
  d.append(el("summary", "", title), ...items);
  return d;
}
function calendar() {
  const node = el("div", "seasonArt");
  node.setAttribute("aria-hidden", "true");
  node.innerHTML = `<svg viewBox="0 0 260 153" fill="none"><circle cx="130" cy="80" r="70" fill="#ffedbf"/><circle cx="182" cy="41" r="23" fill="#ffd675"/><ellipse cx="124" cy="137" rx="85" ry="6" fill="#eae1cf"/>
 <g stroke="#643e1d" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" transform="rotate(-6 119 83)">
 <rect x="57" y="35" width="128" height="100" rx="12" fill="#e6a544"/><rect x="57" y="30" width="128" height="100" rx="12" fill="#fffdf7"/>
 <path d="M57 55V42Q57 30 69 30H173Q185 30 185 42V55Z" fill="#ffbc3d"/>
 <rect x="80" y="21" width="8" height="19" rx="4" fill="#fffefa"/><rect x="154" y="21" width="8" height="19" rx="4" fill="#fffefa"/>
 <rect x="93" y="83" width="75" height="18" rx="9" stroke="none" fill="#ffe198"/>
 ${Array.from({ length: 15 }, (_, i) => `<circle cx="${77 + 22 * (i % 5)}" cy="${71 + 21 * Math.floor(i / 5)}" r="${i === 6 || i === 9 ? 7 : 4}" fill="${i === 6 || i === 9 ? "#ffb633" : "#ddceba"}" stroke="${i === 6 || i === 9 ? "#643e1d" : "none"}"/>`).join("")}
 </g><path d="M187 117q29 1 32-19c2-13-15-13-13-3s36 0 23-26" stroke="#99652b" stroke-width="1.7" stroke-dasharray="4 4"/><image href="./bee.svg" x="195" y="26" width="52" height="52"/></svg>`;
  return node;
}
function prepareResource(panel) {
  const row = panel.querySelector(":scope > .row:last-child");
  if (!row) return;
  const fields = [...row.querySelectorAll("label")];
  const kind = row.querySelector("select");
  if (!kind) return;
  const units = ru
    ? ["Ячеек", "Ячеек", "Планок", "Мест", "Семей"]
    : ["Zellen", "Zellen", "Latten", "Plätze", "Völker"];
  const unit = () =>
    (fields[2].firstChild.textContent = units[kind.selectedIndex]);
  kind.addEventListener("change", unit);
  unit();
  panel.querySelector(":scope > p")?.remove();
  fold(t("Verfügbarkeit ändern", "Изменить доступность"), fields.slice(3));
  if (panel.querySelector(":scope > details"))
    fold(t("Weitere Ressource", "Добавить ресурс"), [row]);
}
function splitFields(panel, at, title) {
  const row = panel.querySelector(":scope > .row");
  if (!row) return;
  const fields = [...row.querySelectorAll(":scope > label")].slice(at);
  if (fields.length) fold(title, fields);
}
export function organize(root, kind, ctx, id, icons) {
  const panels = [...root.querySelectorAll(":scope > details")];
  root.dataset.kind = kind;
  root.classList.add("guided");
  root.previousStep = null;
  const season = kind === 7;
  const series = season && id > 0;
  const hero = root.querySelector(":scope > .hero");
  const main = root.closest("section");
  const heading = root.closest("article").querySelector("header small");
  if (season) {
    root.querySelector(":scope > h3")?.remove();
    heading.textContent = series
      ? (ru ? "Серия " : "Serie ") +
        String(id).padStart(2, "0") +
        " · " +
        ctx.series.find((s) => s.id === id).m
      : "";
    if (hero && !hero.querySelector(".notice")) {
      hero.querySelector(":scope > p")?.remove();
      if (!hero.querySelector("details")) hero.remove();
      else hero.classList.add("onlyHints");
    }
    if (!panels.length) {
      if (series && root.querySelector(".primary")) {
        const intro = el("div", "seasonIntro");
        intro.innerHTML = art;
        intro.append(
          el("h2", "", t("Was braucht die Serie?", "Что нужно для серии?")),
        );
        root.querySelector(".primary").closest(".row").before(intro);
      }
      return;
    }
  } else if (!id) heading.textContent = "";
  if (!panels.length) return;
  const nav = el("div", "taskMenu");
  const names = panels.map((d) =>
    d.querySelector("summary").textContent.replace(/^\d+\s*[·.]\s*/, ""),
  );
  const overview = season && !series;
  const card = kind === 9 && panels.length === 5;
  if (overview) {
    names.splice(
      0,
      3,
      ...(ru
        ? ["Сроки", "Ресурсы", "Серии"]
        : ["Zeitraum", "Kapazitäten", "Belegung"]),
    );
    const intro = el("div", "seasonIntro");
    intro.append(
      calendar(),
      el("h2", "", t("Wann ist deine Saison?", "Когда ваш сезон?")),
    );
    panels[0].querySelector("summary").after(intro);
    const save = panels[0].querySelector(".primary");
    save.textContent = t("Speichern und weiter", "Сохранить и далее");
    prepareResource(panels[1]);
    panels[1].append(button(t("Zur Belegung", "К сериям"), () => show(2)));
  }
  if (kind === 9) {
    const print = hero.querySelector(".primary");
    const destination = panels[card ? 0 : 1];
    destination.append(print);
    hero.querySelector(".row").remove();
    if (!card) {
      names[0] = t("Zuchtkarte öffnen", "Открыть карту");
      names[2] = t("Körung und Anerkennung", "Оценка и признание");
      hero.querySelector("h3").remove();
    }
  }
  if (card) {
    const test = panels[4];
    const rules = test.querySelector(":scope > details");
    if (rules) test.append(rules);

    names[0] = t("Zuchtkarte ansehen", "Посмотреть карту");
    splitFields(
      panels[1],
      3,
      t("Farbe, Herkunft und Züchter", "Цвет и происхождение"),
    );
    splitFields(
      panels[2],
      3,
      t("Herkunft und Nachweis", "Происхождение и документ"),
    );
  }
  if (kind === 8) {
    if (
      !ctx.extra.orders?.orders?.length &&
      !ctx.extra.business?.waitlist?.length
    )
      hero.remove();
    const wait = panels[0];
    if (ctx.extra.business?.waitlist?.length)
      fold(t("Person hinzufügen", "Добавить клиента"), [
        wait.querySelector(":scope > div.row"),
        wait.querySelector(":scope > button.primary"),
      ]);

    const forecast = panels[1];
    fold(
      t("Prognose anpassen", "Изменить прогноз"),
      [...forecast.children].slice(1, 3),
    );
    const docs = panels[4];
    const seller = fold(
      t("Absender", "Отправитель"),
      [...docs.children].slice(2, 4),
    );
    if (seller) seller.open = !ctx.extra.business?.seller?.name;
  }
  if (kind === 10) {
    const help = panels[0].querySelector("small");
    fold(t("Wie wird gerechnet?", "Как считается?"), [help]);
  }
  const compact = overview || kind === 10;
  if (compact) nav.classList.add("segments");
  if (kind === 10)
    names.splice(
      0,
      3,
      ...(ru ? ["Пары", "Оценки", "CSV"] : ["Vergleich", "Zuchtwerte", "CSV"]),
    );
  const symbols =
    kind === 8
      ? [0, 7, 1, 2, 0]
      : kind === 9
        ? card
          ? [10, 1, 7, 5, 0]
          : [10, 0, 5, 7]
        : [7, 1, 2, 7, 10];
  const actions = panels.map((panel, i) => {
    const summary = panel.querySelector("summary");
    const label = names[i];
    const b = button(label, () => show(i), compact ? "" : "menuItem");
    if (!compact) {
      if (series) {
        const [title, dates] = label.split(" · ");
        const name = el("span", "", title);
        if (dates) name.append(el("small", "", dates));
        b.replaceChildren(name);
      }
      const tile = el("span", "tile");
      tile.innerHTML = icons(symbols[i]);
      const arrow = el("span", "nextArrow");
      arrow.innerHTML = icons(3);
      b.prepend(tile);
      b.append(arrow);
    }
    summary.textContent = label;
    panel.classList.add("workPanel");
    if (!compact) {
      summary.addEventListener("click", (e) => {
        e.preventDefault();
        show(-1);
      });
      summary.prepend("‹ ");
    }
    nav.append(b);
    return b;
  });
  panels[0].before(nav);
  const bottom = series ? root.querySelector(":scope > .row:last-child") : null;
  let current = -1;
  function show(i) {
    current = i;
    root.dataset.panel = String(i);
    nav.hidden = !compact && i !== -1;
    if (hero && (!season || (hero.classList.contains("onlyHints") && series)))
      hero.classList.toggle("screenOnlyHidden", i !== -1);
    if (bottom) bottom.hidden = i !== -1;
    panels.forEach((panel, j) => {
      panel.classList.toggle("screenOnlyHidden", j !== i);
      panel.open = j === i;
      if (compact) actions[j].setAttribute("aria-pressed", String(j === i));
    });
    main.scrollTop = 0;
  }
  root.previousStep = () => {
    if (!compact && current >= 0) {
      const prev = current;
      show(-1);
      actions[prev].focus();
      return true;
    }
    if (compact && current > 0) {
      show(current - 1);
      return true;
    }
    return false;
  };
  let initial = kind === 8 ? panels.findIndex((d) => d.open) : -1;
  if (overview)
    initial =
      root.seasonNext ??
      (ctx.extra.season?.res.length ? 2 : ctx.extra.season?.from ? 1 : 0);
  if (kind === 10) initial = 0;
  if (series && root.seasonNext !== undefined) initial = root.seasonNext;
  delete root.seasonNext;
  show(initial);
}
