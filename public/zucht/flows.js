import { ru } from "./language.js";
import { art } from "./art.js";
import { esc } from "./field.js";

const t = (de, translated) => (ru ? translated : de);
const options = (list) =>
  list.map((label, i) => `<option value="${i}">${label}</option>`).join("");
const track = (n, total) =>
  '<div class="track">' +
  Array.from(
    { length: total },
    (_, i) => '<i class="' + (i <= n ? "now" : "") + '"></i>',
  ).join("") +
  "</div>";
const progress = (n, total) => [n + 1, total].join(t(" von ", " из "));
const next = t("Weiter", "Далее");
const back = t("Zurück", "Назад");

export function planFlow(
  app,
  {
    old,
    mode,
    series,
    mothers,
    stages,
    icon,
    today,
    previewPlan,
    motherPattern,
    createSeries,
  },
) {
  const modes = [
    ["start", stages[0]],
    ["target", t("Belegstellentermin", "Доставка на случной пункт")],
    ["delivery", t("Liefertermin", "Срок поставки")],
  ];
  const methods = [
    ["colony", t("Weiselrichtiges Volk", "Семья с маткой")],
    ["starter", t("Anbrüter", "Стартовая семья")],
    ["finisher", t("Starter und Finisher", "Стартер и финишер")],
  ];
  const choices = (items, name) =>
    `<input type="hidden" name="${name}" value="${items[0][0]}">` +
    items
      .map(
        ([value, label], i) =>
          `<button type="button" class="choice" data-name="${name}" data-value="${value}">${icon([0, 7, 2][i])}<span>${label}</span>${icon(3)}</button>`,
      )
      .join("");
  const section = app.querySelector("section");
  section.insertAdjacentHTML(
    "beforeend",
    `<form id="planning" novalidate class="wizard">
 <div class="steps"></div>
 <div class="stage"><div class="intro">${art}</div><h2>${t("Welcher Termin steht fest?", "Какая дата известна?")}</h2>${choices(modes, "mode")}</div>
 <div class="stage"><h2>${t("An welchem Tag?", "В какой день?")}</h2><label><span id="whenLabel"></span><input name="when" required type="date" min="2000-01-01" max="2099-12-31" value="${today}"></label>
 <label id="bufferLabel" hidden>${t("Tage von der Belegstelle bis zur Lieferung", "Дней от случного пункта до поставки")}<input name="buffer" type="number" min="1" max="365"></label></div>
 <div class="stage"><h2>${t("Wie ziehst du die Königinnen auf?", "Как вы выводите маток?")}</h2>
 <details class="more"><summary>${t("Serie läuft schon?", "Серия уже началась?")}</summary><label>${t("Erster offener Schritt", "Первый этап")}<select name="skip">${options(stages)}</select></label><small>${t("Frühere Schritte bleiben ungeprüft.", "Предыдущие этапы останутся неизвестными.")}</small></details>
 ${choices(methods, "method")}</div>
 <div class="stage"><h2>${t("Welche Zuchtmutter?", "Какая племенная матка?")}</h2>
 <label>${t("Kennung", "Идентификатор")}<input name="mom" list="mothers" maxlength="24" required placeholder="${t("z. B. M12", "Например, M12")}"><datalist id="mothers">${mothers.map((m) => '<option value="' + esc(m) + '"></option>').join("")}</datalist></label>
 <label>${t("Näpfchen", "Мисочки")}<input name="total" type="number" inputmode="numeric" min="1" max="99" required value="24"></label>
 <button type="button" class="secondary" data-action="amountSheet()">${t("Menge aus Ziel berechnen", "Рассчитать исходя из цели")}</button></div>
 <div class="stage"><h2>${t("Dein Zeitplan", "Расписание")}</h2><div class="summary"></div><div id="preview"></div>
 <details class="more"><summary>${t("Richtwerte nach Kirchhain", "Ориентиры по Кирххайну")}</summary>
 <p>${t("Der Umlarvtag zählt als Tag 1. Je nach Verfahren folgt das Umhängen nach 1, 2 oder 4 Tagen. Die Annahmekontrolle ist ein zusätzlicher Termin. Larvenalter und Termine prüfen. Keine automatische Buchung.", "День прививки считается первым. Перестановка через 1, 2 или 4 дня в зависимости от метода. Проверка приёма добавлена для планирования. Уточните возраст личинок и сроки. Бронирование не выполняется.")}</p>
 <a target="_blank" rel="noopener noreferrer" href="https://www.carnica.ch/index.php/downloads-947.html?file=files%2Fcto_layout%2Fpdf%2FBieneninstitut_Kirchhain_Koeniginnenzucht.pdf#page=3">Kirchhain 865 · 2010</a></details></div>
 <div class="bottom"><button class="primary"></button></div></form>`,
  );
  const f = section.querySelector("form"),
    fields = f.elements;
  if (old) {
    fields.method.value = old.method || "colony";
    fields.total.value = old.n;
    fields.mom.value = old.m;
    f.amountPlan = old.amount;
  }
  const sources = series.flatMap((s) =>
    Array.from({ length: s.count }, (_, i) => ({
      key: s.id + "-" + (i + 1),
      name:
        "K" +
        String(s.id).padStart(2, "0") +
        "-" +
        String(i + 1).padStart(2, "0"),
      start: s.start,
      m: s.m,
    })),
  );
  if (sources.length) {
    const select = document.createElement("select"),
      label = document.createElement("label");
    label.textContent = t(
      "Eigene Tochter als Mutter",
      "Своя дочь как материнская матка",
    );
    select.name = "source";
    select.add(new Option(t("Andere Kennung", "Другой номер"), ""));
    for (const entry of sources)
      select.add(new Option(entry.name + " · " + entry.m, entry.key));
    label.append(select);
    fields.mom.closest("label").before(label);
    select.onchange = () => {
      fields.mom.value =
        sources.find((x) => x.key === select.value)?.name || "";
      fields.mom.readOnly = !!select.value;
      fields.mom.setCustomValidity("");
    };
    if (old?.source && mode !== 1) {
      select.value = old.source;
      select.onchange();
    }
  }
  if (mode === 1) {
    fields.when.value = old.start;
    fields.mom.value = "";
    f.amountPlan = null;
  }
  const first = mode === 1 ? 3 : 0;
  let step = first;
  function show(i) {
    step = i;
    f.querySelector(".steps").innerHTML = track(i - first, 5 - first);
    app.querySelector("header small").textContent = progress(
      i - first,
      5 - first,
    );
    f.querySelectorAll(".stage").forEach((el, j) => (el.hidden = j !== i));
    f.querySelectorAll(".choice").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.value === fields[b.dataset.name].value),
      ),
    );
    f.querySelector("#whenLabel").textContent = modes.find(
      ([key]) => key === fields.mode.value,
    )[1];
    f.querySelector(".bottom").hidden = i === 0 || i === 2;
    f.querySelector(".primary").innerHTML =
      i === 4
        ? t("Serie anlegen", "Создать серию")
        : (i === 3 ? t("Zeitplan ansehen", "Показать план") : next) + icon(4);
    if (i === 4)
      f.querySelector(".summary").textContent = [
        fields.mom.value,
        fields.total.value + t(" Näpfchen", " мисочек"),
        methods.find(([key]) => key === fields.method.value)[1],
      ].join(" · ");
    previewPlan();
    section.scrollTop = 0;
  }
  f.previousStep = () => {
    if (step === first) return false;
    show(step - 1);
    return true;
  };
  f.querySelectorAll(".choice").forEach(
    (b) =>
      (b.onclick = () => {
        fields[b.dataset.name].value = b.dataset.value;
        show(step + 1);
      }),
  );
  fields.mom.oninput = () => fields.mom.setCustomValidity("");
  f.onsubmit = (e) => {
    e.preventDefault();
    if (step === 4) return createSeries(e);
    if (step === 0 || step === 2) return;
    if (step === 3 && fields.source?.value) {
      const linked = sources.find((x) => x.key === fields.source.value);
      const start = mode === 1 ? old.start : previewPlan()?.start;
      if (!start || start <= linked.start) {
        fields.source.setCustomValidity(
          t(
            "Die Mutter muss aus einer früheren Serie stammen.",
            "Выберите более раннюю серию.",
          ),
        );
        fields.source.reportValidity();
        fields.source.setCustomValidity("");
        return;
      }
    }
    if (step === 3)
      fields.mom.setCustomValidity(
        motherPattern.test(fields.mom.value)
          ? ""
          : t("Kennung prüfen, z. B. M12", "Проверьте номер, например M12"),
      );
    for (const el of f.querySelectorAll(".stage:not([hidden]) input"))
      if (!el.reportValidity()) return;
    show(step + 1);
  };
  show(first);
}

export function countFlow(
  app,
  { s, a, icon, today, ctx, closeSheet, countProposal, record },
) {
  const dialog = app.querySelector("aside>div");
  dialog.classList.add("countFlow");
  const yes = a ? t("Angenommen", "Принято") : t("Geschlüpft", "Вышло");
  const no = a ? t("Abgelehnt", "Отклонено") : t("Ausfälle", "Потери");
  const total = a ? s.n : s.accepted;
  const number = (id, label, value) =>
    `<input type="number" id="${id}" min="0" max="${total}" aria-label="${label}" inputmode="numeric" required value="${value}">`;
  const counter = (id, title, label, n) =>
    `<div class="stage tally"><h2>${title}</h2><div class="counter"><button aria-label="${t("Weniger", "Меньше")}">−</button>${number(id, label, n)}<button aria-label="${t("Mehr", "Больше")}">+</button></div><small></small><button class="quiet fill"></button></div>`;
  dialog.innerHTML = `<header><button class="icon" aria-label="${back}">${icon(9)}</button><div><h1>${esc(dialog.getAttribute("aria-label"))}</h1><small>${ctx.replace(/<\/?p>/g, "")}</small></div><span class="progress"></span></header>
 <div class="wizard"><div class="steps"></div><div class="cells" aria-hidden="true"></div>
 ${counter("yes", a ? t("Wie viele wurden angenommen?", "Сколько принято?") : t("Wie viele sind geschlüpft?", "Сколько вышло?"), yes, a ? s.accepted : s.count)}
 ${counter("no", a ? t("Wie viele wurden abgelehnt?", "Сколько отклонено?") : t("Wie viele sind ausgefallen?", "Сколько потерь?"), no, a ? s.rejected || 0 : s.failed || 0)}
 <div class="stage"><h2>${t("Deine Kontrolle", "Проверка")}</h2><div class="hero">${[yes, no, t("Offen", "Осталось")].map((label) => `<button class="entry between"><span>${label}</span><b></b>${icon(3)}</button>`).join("")}</div>
 <label>${t("Kontrolltag", "Дата проверки")}<input id="observedDay" required type="date" max="${today}" value="${today}"></label>
 <details class="more damage" ${s.damaged ? "open" : ""}><summary>${t("Beschädigte Zellen", "Повреждённые маточники")}</summary><label>${t("Nach Annahme beschädigt", "Повреждено после приёма")}${number("damaged", "", s.damaged || 0)}</label></details></div>
 <div class="bottom"><details class="more speech"><summary>${t("Zahlen diktieren", "Диктовка")}</summary><textarea id="spoken" placeholder="${a ? t("18 angenommen, 4 abgelehnt", "18 принято, 4 отклонено") : t("3 geschlüpft, 1 ausgefallen", "3 вышло, 1 погибла")}"></textarea><button class="quiet" id="parseCounts">${t("Zahlen übernehmen", "Применить")}</button><small id="proposed"></small></details>
 <div id="remaining" role="status"></div><button class="primary"></button><button class="secondary"></button></div></div>`;
  const q = (sel) => dialog.querySelector(sel),
    all = (sel) => [...dialog.querySelectorAll(sel)];
  const counts = all("input[type=number]"),
    [positive, negative, damaged] = counts;
  const damagedCount = () => damaged.valueAsNumber || 0;
  let step = 0;
  function update() {
    const x = positive.valueAsNumber,
      y = negative.valueAsNumber;
    const max = Math.max(0, total - (a ? 0 : damagedCount()));
    const left = max - x - y;
    const limit = step === 0 ? max : max - x;
    const input = counts[step];
    const summary = step === 2;
    q(".cells").hidden = summary;
    if (!summary) {
      const stage = all(".stage")[step];
      stage.querySelector("small").textContent = t("von ", "из ") + limit;
      stage.querySelector(".fill").textContent =
        step === 0
          ? a
            ? t("Alle angenommen", "Все приняты")
            : t("Alle geschlüpft", "Все вышли")
          : a
            ? t("Alle übrigen abgelehnt", "Остальные отклонены")
            : t("Alle übrigen ausgefallen", "Остальные погибли");
      stage.querySelector(".fill").onclick = () => {
        input.value = limit;
        update();
      };
      stage
        .querySelectorAll(".counter button")
        .forEach(
          (b, j) =>
            (b.disabled = j
              ? input.valueAsNumber >= limit
              : !(input.valueAsNumber > 0)),
        );
      q(".cells").style.setProperty(
        "--cols",
        Math.min(11, Math.max(4, Math.ceil(Math.sqrt(total * 1.5)))),
      );
      q(".cells").innerHTML = Array.from(
        { length: max },
        (_, i) =>
          '<i class="' +
          (i < x ? "yes" : step === 1 && i < x + y ? "no" : "") +
          '"></i>',
      ).join("");
      q(".primary").disabled =
        !input.validity.valid || input.valueAsNumber > limit;
      q("#remaining").textContent = q(".primary").disabled
        ? t("Ganze Zahl von 0 bis ", "Целое число от 0 до ") + limit
        : "";
      q(".primary").innerHTML = next + icon(4);
    } else {
      all(".entry b").forEach((el, i) => (el.textContent = [x, y, left][i]));
      record(null);
      if (!q(".primary").disabled) q("#remaining").textContent = "";
      else if (!q("#observedDay").validity.valid)
        q("#remaining").textContent = t(
          "Kontrolltag prüfen.",
          "Проверьте дату.",
        );
      else if (left < 0 || (damagedCount() > x && a))
        q("#remaining").textContent = t(
          "Die Zahlen passen nicht zum Bestand.",
          "Количество не соответствует учёту.",
        );
      q(".primary").textContent = left
        ? t("Zwischenstand speichern", "Сохранить результат")
        : t("Kontrolle abschließen", "Завершить проверку");
      q(".secondary").textContent = t(
        "Rest unbekannt lassen und abschließen",
        "Завершить без данных об остальных",
      );
    }
    q(".secondary").hidden = !summary || !(left > 0);
    if (
      summary &&
      (!damaged.value || !damaged.validity.valid || (damagedCount() > x && a))
    )
      q(".damage").open = true;
  }
  function show(i) {
    step = i;
    all(".stage").forEach((el, j) => (el.hidden = i !== j));
    q(".speech").hidden = i !== 0;
    q(".steps").innerHTML = track(i, 3);
    q(".progress").textContent = progress(i, 3);
    update();
    dialog.scrollTop = 0;
    q("header button").focus({ preventScroll: true });
  }
  q("header button").onclick = () => {
    if (!step) return closeSheet();
    show(
      step === 2 &&
        positive.valueAsNumber === total - (a ? 0 : damagedCount()) &&
        !negative.valueAsNumber
        ? 0
        : step - 1,
    );
  };
  all(".entry").forEach((b, i) => (b.onclick = () => show(Math.min(i, 1))));
  all(".counter button").forEach(
    (b, i) =>
      (b.onclick = () => {
        const el = counts[step];
        el.value = (el.valueAsNumber || 0) + (i % 2 ? 1 : -1);
        update();
      }),
  );
  counts.forEach((el) => (el.onfocus = () => el.select()));
  q("#parseCounts").onclick = () => {
    const result = countProposal(q("#spoken").value, a);
    if (!Object.keys(result).length) {
      q("#proposed").textContent = t(
        "Keine eindeutigen Zahlen erkannt.",
        "Числа не распознаны.",
      );
      return;
    }
    for (const [key, value] of Object.entries(result))
      q("#" + key).value = value;
    if (result.damaged != null) q(".damage").open = true;
    show(2);
    if (!q(".primary").disabled)
      q("#remaining").textContent = t(
        "Erkannte Zahlen bitte prüfen.",
        "Проверьте распознанные числа.",
      );
  };
  dialog.oninput = update;
  q(".primary").onclick = () => {
    if (step === 2) return record(false);
    if (
      step === 0 &&
      positive.valueAsNumber === total - (a ? 0 : damagedCount()) &&
      !negative.valueAsNumber
    )
      show(2);
    else show(step + 1);
  };
  q(".secondary").onclick = () => record(true);
  show(0);
}

// Move the original controls, keeping their values and event listeners intact.
function fold(title, items, open = false) {
  if (!items.length) return;
  const details = document.createElement("details"),
    summary = document.createElement("summary");
  summary.textContent = title;
  items[0].before(details);
  details.append(summary, ...items);
  details.open = open;
  return details;
}
export function groupContent(root, kind) {
  root.dataset.kind = kind;
  if (kind === 0 || kind === 4) {
    const headings = [...root.querySelectorAll(":scope > h3")];
    for (const heading of headings) {
      const nodes = [];
      for (
        let node = heading.nextElementSibling;
        node && node.tagName !== "H3";
        node = node.nextElementSibling
      )
        nodes.push(node);
      fold(heading.textContent, nodes);
      heading.remove();
    }
    if (kind === 0) {
      const meta = [];
      for (
        let n = root.querySelector(".issue")?.nextElementSibling;
        n && n.tagName !== "DETAILS";
        n = n.nextElementSibling
      )
        meta.push(n);
      fold(t("Seriendaten", "Данные серии"), meta);
    } else {
      for (const report of root.querySelectorAll(".report")) {
        const title = report.querySelector("h2");
        fold(
          title.textContent,
          [report],
          root.querySelectorAll(".report").length === 1,
        );
        title.remove();
      }
    }
  }
  if (kind === 1) {
    root.querySelector(":scope > h3")?.remove();
    for (const heading of root.querySelectorAll(":scope > div > h3")) {
      const box = heading.parentElement;
      fold(
        heading.textContent,
        [box],
        !!box.querySelector(".notice:not(:empty)"),
      );
      heading.remove();
    }
    const change = root.querySelector(
      ".hero > .row:has(input[type=date]):has(select)",
    );
    if (change)
      fold(t("Termin und Profil ändern", "Изменить дату и профиль"), [change]);
  }
  if (kind === 3)
    root.querySelectorAll(".pd > details").forEach((el) => (el.open = false));
  if (kind === 2) {
    const create = root.querySelector(".new-order"),
      customers = root.querySelector(".customers");
    const title = create.querySelector("h3");
    const wrap = fold(title.textContent, [create]);
    title.remove();
    const customerTitle = customers.querySelector("h3");
    fold(customerTitle.textContent, [customers]);
    customerTitle.remove();
    const [customer, contact, order, note, submit] =
      create.querySelectorAll(":scope > .row");
    const advance = document.createElement("button"),
      previous = document.createElement("button");
    advance.type = previous.type = "button";
    advance.className = "primary";
    previous.className = "secondary";
    advance.textContent = next;
    previous.textContent = back;
    const name = contact.querySelector("input"),
      choice = customer.querySelector("select");
    function step(second) {
      customer.hidden = second;
      contact.hidden = second || !!choice.value;
      advance.hidden = second;
      for (const el of [order, note, submit, previous]) el.hidden = !second;
    }
    advance.onclick = () => {
      if (!choice.value && !name.value.trim()) {
        name.focus();
        name.setCustomValidity(t("Name eingeben", "Укажите имя"));
        name.reportValidity();
        return;
      }
      step(true);
      order.querySelector("input").focus();
    };
    name.oninput = () => name.setCustomValidity("");
    previous.onclick = () => step(false);
    create.append(advance, previous);
    step(false);
    wrap.ontoggle = () => {
      if (wrap.open) wrap.scrollIntoView({ block: "nearest" });
    };
  }
}

// Keep all inputs mounted, so the calculation can still read the entire form.
export function quantityFlow(form, estimate) {
  const goal = form.querySelector(".between");
  const rates = [...form.querySelectorAll(":scope > label,.notice")];
  const result = form.querySelector("#result");
  const submit = form.querySelector("button.primary");
  const advance = document.createElement("button"),
    previous = document.createElement("button");
  previous.type = advance.type = "button";
  advance.className = "primary";
  previous.className = "secondary";
  advance.textContent = next;
  previous.textContent = back;
  form.append(advance, previous);
  function step(second) {
    goal.hidden = advance.hidden = second;
    for (const el of [...rates, result, submit, previous]) el.hidden = !second;
    if (second) estimate();
  }
  advance.onclick = () => {
    for (const input of goal.querySelectorAll("input"))
      if (!input.reportValidity()) return;
    step(true);
  };
  previous.onclick = () => step(false);
  form.onkeydown = (e) => {
    if (e.key === "Enter" && !advance.hidden) {
      e.preventDefault();
      advance.click();
    }
  };
  step(false);
}

export function dateFlow(form, stages) {
  const labels = [...form.querySelectorAll("label")];
  const choices = document.createElement("select");
  for (const [i, label] of labels.entries()) {
    const field = label.querySelector("input");
    if (!field.disabled) choices.add(new Option(stages[i], String(i)));
    label.firstChild.textContent = t("Datum", "Дата");
  }
  const label = document.createElement("label");
  label.textContent = t("Termin", "Событие");
  label.append(choices);
  form.prepend(label);
  function show() {
    labels.forEach((el, i) => (el.hidden = String(i) !== choices.value));
  }
  choices.onchange = show;
  for (const el of labels)
    el.querySelector("input").oninvalid = () => {
      choices.value = String(labels.indexOf(el));
      show();
    };
  if (!choices.options.length) {
    label.textContent = t("Keine offenen Termine.", "Нет открытых событий.");
    form.querySelector("button").hidden = true;
  }
  show();
}
