import { ru } from "./language.js";
import {
  esc,
  active,
  statusNames,
  keyFor,
  queenName,
  batch,
  outcomes,
  rates,
} from "./field.js";
import { addDays } from "./calendar.js";
import qr from "./qr.js";
const btn = (id, text) =>
  '<button type="button" class="secondary" id="' +
  id +
  '">' +
  text +
  "</button>";
const input = (id, title, value = "", type = "text") =>
  "<label>" +
  title +
  '<input maxlength="90" type="' +
  type +
  '" id="' +
  id +
  '" value="' +
  esc(value) +
  '"></label>';
const read = (root, name) => root.querySelector("#" + name).value.trim();
const listen = (root, name, fn) =>
  root.querySelector("#" + name)?.addEventListener("click", () => {
    try {
      fn();
    } catch (e) {
      root.querySelector(".issue").textContent = e.message;
    }
  });
const error = '<p class="issue" role="alert"></p>';
const fmt = (d) =>
  new Date(d).toLocaleDateString(ru ? "ru-RU" : "de-DE", { timeZone: "UTC" });
export function fieldBook(root, ctx, s, num) {
  const selected = num
    ? [num]
    : Array.from({ length: s.count }, (_, i) => i + 1);
  const records = ctx.extra.events
    .filter((e) => e.id === s.id)
    .slice()
    .reverse();
  root.innerHTML =
    error +
    (num
      ? ""
      : input("label", ru ? "Название серии" : "Serienname", s.label) +
        input("nurse", ru ? "Семья-воспитательница" : "Pflegevolk", s.nurse) +
        input("bar", ru ? "Планка или позиция" : "Latte oder Position", s.bar) +
        input(
          "age",
          ru
            ? "Возраст личинок · оставьте пустым, если не уверены"
            : "Larvenalter · unbekannt lassen, wenn unsicher",
          s.age,
        ) +
        btn("meta", ru ? "Сохранить данные" : "Angaben speichern")) +
    (ru
      ? "<h3>Наблюдение или проблема</h3>"
      : "<h3>Beobachtung oder Problem</h3>") +
    input(
      "observed",
      ru ? "Дата наблюдения" : "Beobachtet am",
      ctx.today,
      "date",
    ) +
    (ru
      ? '<textarea id="notes" rows="3" maxlength="1600" placeholder="Что произошло?"></textarea>'
      : '<textarea id="notes" rows="3" maxlength="1600" placeholder="Was ist passiert?"></textarea>') +
    (ru
      ? '<label>Фото к наблюдению<input id="picture" type="file" accept="image/*"></label><p class="notice">Уменьшенная копия войдёт в резервную копию. До 1 МБ фотографий на весь реестр.</p>'
      : '<label>Foto zur Beobachtung<input id="picture" type="file" accept="image/*"></label><p class="notice">Als verkleinerte Kopie in Bestand und Sicherung. Maximal 1 MB Fotos pro Bestand.</p>') +
    btn("speak", ru ? "Диктовать" : "Diktieren") +
    btn("addNote", ru ? "Сохранить наблюдение" : "Beobachtung speichern") +
    (ru ? "<h3>Своя задача</h3>" : "<h3>Eigene Aufgabe</h3>") +
    input("task", ru ? "Задача" : "Aufgabe") +
    input("due", ru ? "Срок" : "Fällig am", ctx.today, "date") +
    btn("addTask", ru ? "Добавить задачу" : "Aufgabe eintragen") +
    (selected.length
      ? (ru
          ? '<h3>Группы и статус</h3><div class="select-list">'
          : '<h3>Teilgruppen und Verbleib</h3><div class="select-list">') +
        selected
          .map((n) => {
            const key = keyFor(s, n);
            return (
              '<label><input type="checkbox" class="target" value="' +
              n +
              '" ' +
              (num ? "checked" : "") +
              ">" +
              queenName(s, n) +
              " · " +
              esc(
                ctx.extra.groups[key] || (ru ? "Без группы" : "Ohne Gruppe"),
              ) +
              " · " +
              esc(
                statusNames[ctx.extra.status[key]] ||
                  (ru ? "Открыто" : "Offen"),
              ) +
              "</label>"
            );
          })
          .join("") +
        "</div>" +
        (ru
          ? '<label>Статус<select id="status"><option value="">Без изменений</option>'
          : '<label>Verbleib<select id="status"><option value="">Unverändert</option>') +
        Object.entries(statusNames)
          .map(([v, t]) => '<option value="' + v + '">' + t + "</option>")
          .join("") +
        "</select></label>" +
        input(
          "group",
          ru
            ? "Общая группа или происхождение"
            : "Gemeinsame Gruppe oder Herkunft",
        ) +
        (ru
          ? '<label><input type="checkbox" id="clearGroup"> Убрать группу</label>'
          : '<label><input type="checkbox" id="clearGroup"> Gruppe aufheben</label>') +
        input(
          "dest",
          ru
            ? "Семья, получатель или причина"
            : "Zielvolk, Empfänger oder Grund",
        ) +
        (ru
          ? '<p class="notice">При передаче, потере или подсадке нуклеус освободится. Данные о матери сохранятся.</p>'
          : '<p class="notice">Bei Abgabe, Verlust oder Einsetzen wird die Kästchenzuordnung gelöst. Die Mutter bleibt erhalten.</p>') +
        btn("apply", ru ? "Сохранить выбор" : "Auswahl speichern")
      : "") +
    (ru ? "<h3>История серии</h3>" : "<h3>Verlauf der Serie</h3>") +
    records
      .map(
        (e) =>
          '<p class="note">' +
          esc(e.text) +
          (e.photo
            ? (ru
                ? '<img loading="lazy" style="width:100%" alt="Фото с пасеки" src="'
                : '<img loading="lazy" style="width:100%" alt="Standfoto" src="') +
              esc(e.photo) +
              '">'
            : "") +
          "<small>" +
          esc(new Date(e.at).toLocaleString(ru ? "ru-RU" : "de-DE")) +
          "</small></p>",
      )
      .join("");
  const value = (id) => read(root, id);
  listen(root, "meta", () => {
    for (const k of ["label", "nurse", "bar", "age"]) s[k] = value(k);
    ctx.save(ru ? "Данные серии обновлены" : "Serienangaben aktualisiert");
  });
  listen(root, "addNote", async () => {
    const button = root.querySelector("#addNote");
    button.disabled = true;
    try {
      let photo;
      const file = root.querySelector("#picture").files[0];
      if (file) {
        if (!file.type.startsWith("image/") || file.size > 20000000)
          throw Error(
            ru
              ? "Выберите изображение до 20 МБ."
              : "Bitte Bild bis 20 MB auswählen.",
          );
        const image = await createImageBitmap(file);
        const scale = Math.min(1, 768 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas
          .getContext("2d")
          .drawImage(image, 0, 0, canvas.width, canvas.height);
        image.close();
        photo = canvas.toDataURL("image/jpeg", 0.72);
        if (
          photo.length +
            ctx.extra.events.reduce(
              (sum, e) => sum + (e.photo?.length || 0),
              0,
            ) >
          1000000
        )
          throw Error(
            ru
              ? "Память для фото заполнена. Сохраните запись без фото."
              : "Fotospeicher voll. Speichere die Beobachtung ohne Foto.",
          );
      }
      if (!root.isConnected) return;
      if (!value("notes") || !value("observed"))
        throw Error(
          ru ? "Укажите дату и текст наблюдения." : "Datum und Notiz fehlen.",
        );
      ctx.save(
        (num ? queenName(s, num) + " · " : "") +
          fmt(value("observed")) +
          " · " +
          value("notes"),
        photo,
      );
    } catch (error) {
      root.querySelector(".issue").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  listen(root, "speak", () => {
    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition)
      throw Error(
        ru
          ? "Используйте диктовку на клавиатуре."
          : "Nutze die Diktierfunktion der Tastatur.",
      );
    if (
      !confirm(
        ru
          ? "Браузер может передавать звук поставщику услуг распознавания речи. Продолжить?"
          : "Die Spracherkennung des Browsers kann Audio an seinen Anbieter übertragen. Fortfahren?",
      )
    )
      return;
    const rec = new Recognition();
    rec.lang = ru ? "ru-RU" : "de-DE";
    rec.onresult = (e) => {
      const t = root.querySelector("#notes");
      t.value = (t.value + " " + e.results[0][0].transcript)
        .trim()
        .slice(0, 1600);
    };
    rec.onerror = () =>
      (root.querySelector(".issue").textContent = ru
        ? "Диктовка недоступна. Введите текст."
        : "Diktat nicht verfügbar. Bitte tippen.");
    rec.start();
  });
  listen(root, "addTask", () => {
    if (!value("due") || !value("task"))
      throw Error(
        ru ? "Укажите задачу и дату." : "Bitte Aufgabe und Datum eintragen.",
      );
    ctx.extra.tasks.push({
      date: value("due"),
      title: (num ? queenName(s, num) + " · " : "") + value("task"),
      id: s.id,
      done: false,
    });
    ctx.save((ru ? "Новая задача · " : "Neue Aufgabe · ") + value("task"));
  });
  listen(root, "apply", () => {
    const nums = Array.from(
      root.querySelectorAll(".target:checked"),
      (e) => +e.value,
    );
    const group = root.querySelector("#clearGroup").checked
      ? ""
      : value("group") || null;
    if (!value("status") && group === null)
      throw Error(
        ru
          ? "Выберите группу или статус."
          : "Bitte Gruppe oder Verbleib wählen.",
      );
    batch(ctx, s, nums, value("status"), group, ctx.blocked);
    ctx.save(
      nums.map((n) => queenName(s, n)).join(", ") +
        " · " +
        [
          statusNames[value("status")],
          group === null
            ? ""
            : group || (ru ? "Группа удалена" : "Gruppe entfernt"),
          value("dest"),
        ]
          .filter(Boolean)
          .join(" · "),
    );
  });
}
export function equipment(root, ctx, i) {
  const b = ctx.extra.equipment[i] || {};
  root.innerHTML =
    error +
    input(
      "boxcode",
      ru ? "Идентификатор" : "Kennung",
      b.code || String(i + 1).padStart(2, "0"),
    ) +
    input("boxtype", ru ? "Тип" : "Typ", b.type || "Apidea") +
    input("boxsite", ru ? "Место" : "Standort", b.site) +
    input(
      "release",
      ru ? "Планируемое освобождение" : "Geplante Freigabe",
      b.release,
      "date",
    ) +
    (ru
      ? '<p class="notice">Дата сама по себе не освобождает нуклеус.</p>'
      : '<p class="notice">Das Datum allein gibt kein Kästchen frei.</p>') +
    btn("savebox", ru ? "Сохранить нуклеус" : "Kästchen speichern");
  listen(root, "savebox", () => {
    const code = read(root, "boxcode"),
      type = read(root, "boxtype");
    if (
      !code ||
      !type ||
      ctx.boxes.some((_, j) => i !== j && ctx.boxName(j) === type + " " + code)
    )
      throw Error(
        ru
          ? "Укажите уникальный идентификатор и тип."
          : "Eindeutige Kennung und Typ erforderlich.",
      );
    ctx.extra.equipment[i] = {
      code,
      type,
      site: read(root, "boxsite"),
      release: read(root, "release"),
    };
    ctx.save(
      (ru ? "нуклеусов " : "Kästchen ") +
        code +
        (ru ? " изменён" : " bearbeitet"),
    );
  });
}
export function reports(root, ctx, s) {
  const rows = s ? [s] : ctx.series;
  const calc = rows.map((r) => {
    const { pending, open } = outcomes(r);
    const q = Array.from({ length: r.count }, (_, i) => keyFor(r, i + 1));
    return [
      (ru ? "Серия " : "Serie ") + r.id,
      r.m,
      r.n,
      r.accepted,
      r.rejected || 0,
      pending,
      r.damaged || 0,
      r.count,
      r.failed || 0,
      open,
      q.filter((k) => ctx.laying.has(k)).length,
      q.filter((k) => active(ctx.extra, k)).length,
    ];
  });
  const headers = [
    ru ? "Серия" : "Serie",
    ru ? "Материнская матка" : "Mutter",
    ru ? "мисочек" : "Näpfchen",
    ru ? "Принято" : "Angenommen",
    ru ? "Отклонено" : "Abgelehnt",
    ru ? "Не проверено" : "Ungeprüft",
    ru ? "Повреждено" : "Beschädigt",
    ru ? "Выход маток" : "Schlupf",
    ru ? "Потери" : "Ausfall",
    ru ? "выход не подтверждён" : "Schlupf offen",
    ru ? "Яйцекладка подтверждена" : "Eilage bestätigt",
    ru ? "На учёте" : "Im Bestand",
  ];
  root.innerHTML =
    error +
    btn(
      "print",
      ru ? "Печать или сохранение PDF" : "Drucken oder PDF sichern",
    ) +
    btn("csv", ru ? "Скачать таблицу" : "Tabelle herunterladen") +
    calc
      .map(
        (r, i) =>
          '<div class="hero report"><h2>' +
          r[0] +
          " · " +
          esc(r[1]) +
          "</h2><small>" +
          fmt(rows[i].start) +
          " · " +
          esc(rows[i].label) +
          "</small>" +
          r
            .slice(2)
            .map(
              (v, j) =>
                '<div class="between">' +
                headers[j + 2] +
                "<b>" +
                v +
                "</b></div>",
            )
            .join("") +
          "</div>",
      )
      .join("") +
    (ru
      ? "<h3>Завершённые проверки</h3>"
      : "<h3>Abgeschlossene Kontrollen</h3>") +
    ["colony", "starter", "finisher"]
      .map((m) => {
        const sample = rows.filter((r) => (r.method || "colony") === m);
        if (!sample.length) return "";
        const dates = sample.map((r) => r.start).sort();
        return (
          '<p class="note">' +
          (m === "finisher"
            ? ru
              ? "Стартер и финишер"
              : "Starter und Finisher"
            : m === "starter"
              ? ru
                ? "Стартовая семья"
                : "Anbrüter"
              : ru
                ? "С маткой"
                : "Weiselrichtig") +
          " · " +
          fmt(dates[0]) +
          (ru ? " до " : " bis ") +
          fmt(dates.at(-1)) +
          "<br>" +
          rates(sample)
            .map(
              ([good, n], i) =>
                (i
                  ? ru
                    ? "Выход маток"
                    : "Schlupf"
                  : ru
                    ? "Приём"
                    : "Annahme") +
                " · " +
                good +
                " / " +
                n +
                (n ? " (" + Math.round((good / n) * 100) + " %)" : ""),
            )
            .join("<br>") +
          "</p>"
        );
      })
      .join("") +
    (ru
      ? "<p>В расчёт входят только известные результаты.</p>"
      : "<p>Nur bekannte Ergebnisse zählen in die Quoten.</p>") +
    (s
      ? (ru ? "<h3>История</h3>" : "<h3>Verlauf</h3>") +
        ctx.extra.events
          .filter((e) => e.id === s.id)
          .map(
            (e) =>
              "<p>" +
              esc(new Date(e.at).toLocaleDateString(ru ? "ru-RU" : "de-DE")) +
              " · " +
              esc(e.text) +
              (e.photo
                ? (ru
                    ? '<img loading="lazy" style="width:100%" alt="Фото с пасеки" src="'
                    : '<img loading="lazy" style="width:100%" alt="Standfoto" src="') +
                  esc(e.photo) +
                  '">'
                : "") +
              "</p>",
          )
          .join("") +
        (ru
          ? '<h3>Этикетки</h3><div class="labels">'
          : '<h3>Etiketten</h3><div class="labels">') +
        Array.from({ length: s.count }, (_, i) => {
          const code = qr(0, "M");
          code.addData(
            location.origin +
              location.pathname +
              (location.search.includes("beispiel") ? "?beispiel=1" : "") +
              "#queen=" +
              encodeURIComponent(s.uid || s.id) +
              "-" +
              (i + 1),
          );
          code.make();
          return (
            "<div>" +
            code.createSvgTag(3, 12) +
            "<b>" +
            queenName(s, i + 1) +
            "</b><br>" +
            esc(s.m) +
            "</div>"
          );
        }).join("") +
        "</div>"
      : "");
  listen(root, "print", () => {
    const closed = [...root.querySelectorAll("details:not([open])")];
    closed.forEach((el) => (el.open = true));
    window.print();
    closed.forEach((el) => (el.open = false));
  });
  listen(root, "csv", () => {
    const csv = [headers, ...calc]
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(";"),
      )
      .join("\r\n");
    const link = document.createElement("a");
    link.download = "zucht-" + ctx.today + ".csv";
    link.href = URL.createObjectURL(
      new Blob(["\ufeff", csv], { type: "text/csv" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
}
export function weekReport(root, ctx, monday, stages, extraTasks, excluded) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const series = ctx.series.filter((s) => !s.archived);
  function entries(s, d) {
    return s.dates.flatMap((date, i) =>
      date === d && !excluded(s, i) ? [i] : [],
    );
  }
  const action = (s, i, compact) =>
    `<button data-action="go(0,${s.id},0,${i})">${s.done[i] ? "✓ " : ""}${stages[i]}${compact ? "" : `<small>${ru ? "Серия" : "Serie"} ${s.id} · ${esc(s.m)}</small>`}</button>`;
  const agenda = dates
    .map((d) => {
      const tasks = series.flatMap((s) =>
        entries(s, d).map((i) => action(s, i, false)),
      );
      for (const task of extraTasks.filter((t) => t.date === d))
        tasks.push(
          `<button data-action="${esc(task.action)}">${esc(task.title)}</button>`,
        );
      return tasks.length ? `<h3>${fmt(d)}</h3>${tasks.join("")}` : "";
    })
    .join("");
  root.innerHTML = `<div class="agenda">${agenda || (ru ? "На этой неделе задач нет." : "Diese Woche gibt es keine Aufgaben.")}</div>
  <details><summary>${ru ? "Сравнить серии" : "Serien vergleichen"}</summary>
  <div class="week-table"><table><thead><tr><th>${ru ? "Серия" : "Serie"}</th>${dates.map((d) => "<th>" + fmt(d).slice(0, 5) + "</th>").join("")}</tr></thead>
  <tbody>${series
    .map(
      (s) =>
        `<tr><th>${s.id} · ${esc(s.m)}</th>${dates
          .map(
            (d) =>
              "<td>" +
              entries(s, d)
                .map((i) => action(s, i, true))
                .join("") +
              "</td>",
          )
          .join("")}</tr>`,
    )
    .join("")}</tbody></table></div></details>`;
}
