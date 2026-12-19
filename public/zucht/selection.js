import { knownQueens, originOf, queenLabel } from "./pedigree.js";
import { esc } from "./field.js";
import { ru } from "./language.js";

const t = (de, ruText) => (ru ? ruText : de);
// Subset of https://www2.hu-berlin.de/beebreed/ZWS/do/en/import.pdf.
// Never emit optional blank fields: BeeBreed interprets them as deletions.
const columns = ["L1A", "LV1A", "Z1A", "NR1A", "J1A", "ANPAARTYP"];
const validCode = (code) =>
  typeof code === "string" &&
  /^[A-Z]{2}-[1-9]\d?-[1-9]\d{0,2}-[1-9]\d{0,4}-(19\d\d|20\d\d|2100)$/.test(
    code,
  );
const fail = () => {
  throw Error(
    t(
      "BeeBreed-Kennung oder Anpaarungsart prüfen.",
      "Проверьте код и тип спаривания.",
    ),
  );
};
function check(row) {
  if (
    !row ||
    !validCode(row.code) ||
    ![1, 2, 5].includes(row.type) ||
    (row.value != null &&
      (!Number.isFinite(row.value) || Math.abs(row.value) > 10000)) ||
    typeof row.basis !== "string" ||
    row.basis.length > 120 ||
    (row.value != null && !row.basis.trim())
  )
    fail();
}
export function validateSelection(extra, series) {
  if (extra.selection === undefined) return;
  if (
    !extra.selection ||
    typeof extra.selection !== "object" ||
    Array.isArray(extra.selection)
  )
    fail();
  const seen = new Set(),
    keys = new Set(knownQueens(extra.pedigree, series, true));
  for (const [key, row] of Object.entries(extra.selection)) {
    check(row);
    if (!keys.has(key) || seen.has(row.code)) fail();
    seen.add(row.code);
  }
}
export function beeCSV(rows) {
  if (!rows.length) fail();
  const seen = new Set();
  return (
    [
      columns.join(";"),
      ...rows.map((row) => {
        check(row);
        if (seen.has(row.code)) fail();
        seen.add(row.code);
        return row.code.split("-").join(";") + ";" + row.type;
      }),
    ].join("\r\n") + "\r\n"
  );
}
export function parseBee(text) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  const split = (line) =>
    line.split(";").map((x) => x.trim().replace(/^"([^"]*)"$/, "$1"));
  const head = split(lines.shift());
  if (
    !lines.length ||
    head.length !== columns.length ||
    !columns.every((x) => head.includes(x))
  )
    fail();
  const seen = new Set();
  return lines.map((line) => {
    const fields = split(line);
    if (fields.length !== head.length) fail();
    const values = columns.map((x) => fields[head.indexOf(x)]);
    const type = values.pop();
    if (!/^[125]$/.test(type) || !values.slice(1).every((x) => /^\d+$/.test(x)))
      fail();
    const row = {
      code: [values[0], ...values.slice(1).map(Number)].join("-"),
      type: +type,
      basis: "",
      value: null,
    };
    check(row);
    if (seen.has(row.code)) fail();
    seen.add(row.code);
    return row;
  });
}

// Expected IBD for one daughter given a queen and a single known drone-producing
// queen. Different drones are independent gametes. No shared-drone or pooled-sire inference.
export function kinship(left, right, parents) {
  const paths = new Set(),
    order = new Map(),
    edges = new Map(),
    memo = new Map();
  let missing = 0;
  function visit(key) {
    if (!key) {
      missing++;
      return;
    }
    if (order.has(key)) return;
    if (paths.has(key) || paths.size >= 60 || order.size > 500)
      throw Error(
        t(
          "Stammbaum prüfen: Kreis oder zu viele Vorfahren.",
          "Проверьте родословную.",
        ),
      );
    paths.add(key);
    const pair = parents(key);
    edges.set(key, pair);
    pair.forEach(visit);
    paths.delete(key);
    order.set(key, order.size);
  }
  visit(left);
  visit(right);
  function f(a, b) {
    if (!a || !b) return 0;
    if (order.get(a) < order.get(b)) return f(b, a);
    const id = order.get(a) * 1024 + order.get(b);
    if (!memo.has(id)) {
      const [m, d] = edges.get(a);
      memo.set(id, a === b ? (1 + f(m, d)) / 2 : (f(m, b) + f(d, b)) / 2);
    }
    return memo.get(id);
  }
  return { coefficient: f(left, right), missing };
}
export function selection(root, ctx) {
  const { extra, series } = ctx;
  const keys = knownQueens(extra.pedigree, series, true);
  if (!keys.length) {
    root.textContent = t(
      "Zuerst eine Serie planen.",
      "Сначала создайте серию.",
    );
    return;
  }
  const labels = keys
    .map(
      (key) =>
        `<option value="${esc(key)}">${esc([key.replace(/^m:/, ""), queenLabel(extra, key)].filter(Boolean).join(" · "))}</option>`,
    )
    .join("");
  const rows = extra.selection || {};
  root.innerHTML = `<p class="issue" role="alert"></p>
 <details open><summary>${t("Anpaarung vergleichen", "Сравнение пар")}</summary>
 <label>${t("Königin", "Матка")}<select id="left">${labels}</select></label>
 <label>${t("Einzelne Drohnenmutter", "Одна трутневая матка")}<select id="right">${labels}</select></label>
 <button class="primary" id="compare">${t("Berechnen", "Рассчитать")}</button><div id="prediction" role="status"></div>
 <small>${t("Modell für eine bekannte Drohnenmutter und verschiedene Drohnen. Fehlende Vorfahren gelten als unverwandt. Nicht für Sammelanpaarungen.", "Модель для одной трутневой матки и разных трутней. Неизвестные предки считаются неродственными. Не для группового спаривания.")}</small></details>
 <details><summary>${t("Kennung und Zuchtwert", "Код и племенная ценность")}</summary>
 <label>${t("Königin", "Матка")}<select id="queen">${labels}</select></label>
 <label>BeeBreed 1A<input id="code" placeholder="DE-1-12-123-2026" maxlength="24"></label>
 <label>${t("Anpaarung", "Спаривание")}<select id="type"><option value="">—</option><option value="1">${t("Besamung", "Осеменение")}</option><option value="2">${t("Belegstelle", "Случной пункт")}</option><option value="5">${t("Stand", "Пасека")}</option></select></label>
 <label>${t("Zuchtwert (optional)", "Племенная ценность")}<input type="number" step="any" id="value"></label>
 <label>${t("Merkmal, Quelle und Bezugsjahr", "Признак, источник и год")}<input id="basis" maxlength="120"></label>
 <button class="primary" id="saveValue">${t("Speichern", "Сохранить")}</button></details>
 <details><summary>BeeBreed · CSV</summary><p class="notice">${t("Nur 1A und Anpaarungsart. Kein Leistungsdatenimport. Bestehende Daten vor dem Hochladen prüfen.", "Только 1A и тип спаривания. Перед загрузкой проверьте данные.")}</p>
 <a href="https://www2.hu-berlin.de/beebreed/ZWS/do/en/import.pdf" target="_blank" rel="noopener">BeeBreed · ${t("Format", "Формат")}</a>
 <button id="export" class="secondary">${t("CSV herunterladen", "Скачать CSV")} (${Object.keys(rows).length})</button>
 <label>${t("Kennungen einlesen", "Загрузить коды")}<input id="import" type="file" accept=".csv"></label><div id="mapping"></div></details>`;
  const q = (id) => root.querySelector("#" + id);
  const run = (fn) => async () => {
    q("prediction").textContent = "";
    root.querySelector(".issue").textContent = "";
    try {
      await fn();
    } catch (err) {
      root.querySelector(".issue").textContent = err.message;
    }
  };
  if (keys.length > 1) q("right").selectedIndex = 1;
  q("compare").onclick = run(() => {
    const left = q("left").value,
      right = q("right").value;
    if (left === right)
      throw Error(
        t("Zwei verschiedene Königinnen wählen.", "Выберите разных маток."),
      );
    const { coefficient, missing } = kinship(left, right, (k) => {
      const o = originOf(extra.pedigree, series, k);
      return [o.mother.key, o.sire.key];
    });
    const a = rows[left],
      b = rows[right];
    const mid =
      a?.value != null && b?.value != null && a.basis === b.basis
        ? (a.value + b.value) / 2
        : null;
    q("prediction").innerHTML =
      `<div class="note">${t("Inzucht der Tochter · Modell", "Инбридинг дочери · модель")} ${(100 * coefficient).toFixed(2)} %<small>${t("Unbekannte Elternstellen", "Неизвестные родители")} · ${missing}. ${t("Der Wert kann zu niedrig sein.", "Значение может быть занижено.")}</small></div>` +
      (mid == null
        ? `<p>${t("Für den Vergleich zwei Zuchtwerte derselben Bezugsbasis eintragen.", "Введите две оценки на одной базе.")}</p>`
        : `<p>${esc(a.basis)} · ${a.value} / ${b.value}</p><b>${t("Elternmittel", "Среднее родителей")} ${mid.toFixed(2)}</b>`);
  });
  q("queen").onchange = () => {
    const item = rows[q("queen").value];
    for (const key of ["code", "type", "basis", "value"])
      q(key).value = item?.[key] ?? "";
  };
  q("queen").onchange();
  function save(key, row) {
    const selection = { ...rows, [key]: row };
    validateSelection({ ...extra, selection }, series);
    extra.selection = selection;
    ctx.save("BeeBreed · " + key + " · " + row.code);
  }
  q("saveValue").onclick = run(() =>
    save(q("queen").value, {
      code: q("code").value.trim().toUpperCase(),
      type: +q("type").value,
      basis: q("basis").value.trim(),
      value: q("value").value ? q("value").valueAsNumber : null,
    }),
  );
  q("export").onclick = run(() => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([beeCSV(Object.values(rows))], {
        type: "text/csv;charset=utf-8",
      }),
    );
    a.download = "BeeBreed-1A.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  q("import").onchange = run(async () => {
    const file = q("import").files[0];
    q("mapping").replaceChildren();
    if (!file || file.size > 500000) fail();
    const data = parseBee(await file.text());
    q("mapping").innerHTML =
      `<select>${data.map((x) => "<option>" + x.code + "</option>").join("")}</select><select>${labels}</select><button class="primary">${t("Kennung zuordnen", "Привязать код")}</button>`;
    const [entry, target] = q("mapping").querySelectorAll("select");
    q("mapping").querySelector("button").onclick = run(() => {
      const key = target.value,
        previous = rows[key],
        row = data[entry.selectedIndex];
      if (previous && !confirm(previous.code + " → " + row.code + "?")) return;
      save(key, {
        ...row,
        value: previous?.value ?? null,
        basis: previous?.basis || "",
      });
    });
  });
}
