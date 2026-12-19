import test from "node:test";
import assert from "node:assert/strict";
import { classifyDictation, summarizeDictation } from "../app/lib/classify-dictation.ts";

// Handwritten examples, not customer recordings. Each row specifies the exact
// wording that should be in the two editable fields after a single recording.
const examples = [
  ["Ich habe heute die Königin markiert.", ""],
  ["Ich habe den Honigraum heute abgenommen.", ""],
  ["Heute konnte ich die Königin nicht finden.", ""],
  ["Ich habe heute nicht füttern müssen.", ""],
  ["Heute waren noch drei Waben besetzt.", ""],
  ["Ich habe noch genug Futter für die nächste Woche.", ""],
  ["Morgen ist keine Kontrolle nötig.", ""],
  ["", "Morgen ist die nächste Kontrolle."],
  ["", "Ich muss heute Abend noch Sirup anrühren."],
  ["", "Nächste Woche schauen, ob die Königin legt."],
  ["", "Wenn das Wetter gut ist, morgen schleudern."],
  ["", "Prüfen, ob genug Futter da ist."],
  ["", "Nächstes Mal schauen, ob sie gestiftet hat."],
  ["", "Beim nächsten Mal kontrollieren, ob die Behandlung gewirkt hat."],
  ["Futter ist genug da", "morgen die Königin suchen", "Futter ist genug da, aber morgen die Königin suchen"],
  ["Heute Brut kontrolliert", "dann nächste Woche wiederkommen", "Heute Brut kontrolliert und dann nächste Woche wiederkommen"],
  ["Waben gezählt", "ich muss noch Futter kaufen", "Waben gezählt ich muss noch Futter kaufen"],
  ["Heute gefüttert", "morgen kontrollieren", "morgen kontrollieren Heute gefüttert"],
  ["Проверил запасы корма.", ""],
  ["Не смог найти матку.", ""],
  ["Сегодня не пришлось кормить.", ""],
  ["Сегодня увидела матку.", ""],
  ["", "Завтра надо посмотреть, есть ли яйца."],
  ["", "Проверить, хватает ли корма."],
  ["", "Если будет тепло, открыть улей."],
  ["", "На выходных надо осмотреть гнездо."],
  ["Матка есть", "завтра надо проверить корм", "Матка есть, а завтра надо проверить корм"],
  ["Сегодня проверил", "завтра покормлю", "Сегодня проверил завтра покормлю"],
  ["Сегодня осмотрел рамки", "нужно купить сахар", "Сегодня осмотрел рамки нужно купить сахар"],
  ["Корм есть.", "Nächstes Mal wiegen.", "Корм есть. Nächstes Mal wiegen."],
  ["Heute Morgen habe ich gefüttert.", ""],
  ["Für morgen habe ich zwei Waben vorbereitet.", ""],
  ["Ich habe vergessen zu füttern.", ""],
  ["Ich wollte eigentlich füttern, aber es war genug da.", ""],
  ["Die Königin ist da. Brutnest sieht gut aus.", ""],
  ["Keine Stifte gesehen, Futter reicht noch.", ""],
  ["Keine weitere Behandlung nötig.", ""],
  ["Das Volk muss geschwärmt sein.", ""],
  ["Ich musste zwei Waben entfernen.", ""],
  ["Heute nicht gefüttert.", ""],
  ["Den Honigraum hab ich schon aufgesetzt.", ""],
  ["Am Morgen die Milben gezählt.", ""],
  ["Die Bienen sind ruhig und die Königin legt.", ""],
  ["Futter reicht bis nächste Woche.", ""],
  ["", "In einer Woche nochmal nachschauen."],
  ["", "Übermorgen den Drohnenrahmen ausschneiden."],
  ["", "Beim nächsten Besuch bitte die Waage mitnehmen."],
  ["", "Am Samstag schleudern."],
  ["", "Brut und Futter prüfen."],
  ["", "Ich habe vor, eine weitere Zarge aufzusetzen."],
  ["", "Nicht vergessen, die Königin zu zeichnen."],
  ["", "Ich will morgen den Honigraum abnehmen."],
  ["", "Nächste Woche auf keinen Fall füttern."],
  ["", "Die Futtertasche muss noch raus."],
  ["", "Dann noch die Milben zählen."],
  ["", "Kontrolle in 7 Tagen."],
  ["", "Bitte Ersatzrähmchen mitbringen."],
  ["Heute 1,5 Liter gegeben", "in drei Tagen wieder prüfen", "Heute 1,5 Liter gegeben in drei Tagen wieder prüfen"],
  ["Königin gesehen", "nächste Woche zeichnen", "Königin gesehen nächste Woche zeichnen"],
  ["Heute alles ruhig", "bei der nächsten Durchsicht auf Stifte achten", "Heute alles ruhig bei der nächsten Durchsicht auf Stifte achten"],
  ["Heute gefüttert.", "Morgen kontrollieren.", "Morgen kontrollieren. Heute gefüttert."],
  ["Die Königin ist da.", "Futter prüfen.", "Futter prüfen. Die Königin ist da."],
  ["Honigraum aufgesetzt", "am Freitag nachsehen", "Honigraum aufgesetzt und am Freitag nachsehen"],
  ["Keine Brut entdeckt", "noch mal in 5 Tagen schauen", "Keine Brut entdeckt, noch mal in 5 Tagen schauen"],
  ["Heute kontrolliert.", "Brut und Futter prüfen.", "Heute kontrolliert. Brut und Futter prüfen."],
  ["Habe 2,5 kg gegeben.", "Am 12. Mai wiegen.", "Habe 2,5 kg gegeben. Am 12. Mai wiegen."],
  ["Heute gefüttert. Königin gesehen.", "Morgen wiegen.", "Heute gefüttert. Morgen wiegen. Königin gesehen."],
  ["Сегодня утром дал 1,5 литра сиропа.", ""],
  ["Матка есть, расплод хороший.", ""],
  ["Корма достаточно.", ""],
  ["Не успел проверить рамки.", ""],
  ["Хотел подкормить, но корма хватает.", ""],
  ["Подготовил корм на завтра.", ""],
  ["Обработка больше не нужна.", ""],
  ["Поставила магазин и осмотрела гнездо.", ""],
  ["", "Через неделю снова заглянуть."],
  ["", "Через пять дней проверить засев."],
  ["", "Надо будет заменить матку."],
  ["", "Не забыть взять дымарь."],
  ["", "В субботу откачаю мёд."],
  ["", "При следующем осмотре добавить вощину."],
  ["", "Проверить расплод и запасы корма."],
  ["", "На следующей неделе не кормить."],
  ["Матку видел", "через три дня проверить засев", "Матку видел через три дня проверить засев"],
  ["Сегодня дал сироп", "в следующий раз взвесить", "Сегодня дал сироп в следующий раз взвесить"],
  ["Сегодня пчёлы спокойные.", "Завтра проверить корм.", "Завтра проверить корм. Сегодня пчёлы спокойные."],
  ["Расплод есть.", "Завтра добавить рамку.", "Завтра добавить рамку. Расплод есть."],
  ["Проверил рамки", "надо купить вощину", "Проверил рамки, надо купить вощину"],
  ["Матка есть", "на следующей неделе проверить корм", "Матка есть на следующей неделе проверить корм"],
  ["Поставил магазин.", "Через 7 дней проверить.", "Поставил магазин. Через 7 дней проверить."],
];

for (const [done, next, text = done || next] of examples) {
  test(text, () => {
    for (const selected of ["done", "next"]) {
      assert.deepEqual(classifyDictation(text, selected), { done, next }, selected);
    }
  });
}

test("spoken questions without commas stay with the instruction", () => {
  for (const [done, next] of [
    ["Heute war alles in Ordnung", "beim nächsten Mal schauen wir ob sie noch genug Futter haben"],
    ["Heute hab ich zwei Waben rausgenommen und eine neue reingehängt", "nächste Woche muss ich wieder nachschauen"],
    ["Heute habe ich die Waben kontrolliert", "ich habe mir vorgenommen nächste Woche zu füttern"],
    ["Heute habe ich die Königin gesehen", "morgen schauen ob sie gestiftet hat"],
  ]) {
    assert.deepEqual(classifyDictation(done + " und " + next, "done"), { done, next });
  }
});

test("plans without punctuation and unnecessary work", () => {
  for (const [done, next] of [
    ["Königin markiert", "in einem Monat durchsehen"],
    ["Futter nachgelegt", "in 1 Tag prüfen"],
    ["Матка есть", "через сутки проверить расплод"],
    ["Ich muss nicht mehr füttern.", ""],
    ["Больше не надо кормить.", ""],
  ]) {
    assert.deepEqual(classifyDictation([done, next].filter(Boolean).join(" "), "done"), { done, next });
  }
});

import summaries from "./dictation-summaries.json" with { type: "json" };
for (const [text, done, next] of summaries) {
  test("Diktat kürzen: " + text, () => {
    for (const selected of ["done", "next"]) {
      assert.deepEqual(summarizeDictation(text, selected, new Date(2026, 11, 18)), { done, next });
    }
  });
}

test("Gestern uses the previous local calendar day across year, leap day and clock changes", () => {
  for (const [today, date] of [
    [new Date(2027, 0, 1, 0, 15), "31.12.2026"],
    [new Date(2024, 2, 1, 0, 15), "29.02.2024"],
    [new Date(2026, 2, 30, 0, 15), "29.03.2026"],
  ]) {
    assert.equal(summarizeDictation("Gestern gefüttert.", "done", today).done, `Gestern (${date}) gefüttert.`);
  }
});

test("a German note with one Russian word is still compacted", () => {
  const today = new Date(2026, 11, 18);
  assert.equal(summarizeDictation("ich gebe den Bienen мёд", "done", today).done, "Мёд geben");
});

test("next week runs from Monday to Sunday across the year boundary", () => {
  for (const [today, tomorrow, week] of [
    [new Date(2026, 11, 27), "28.12.2026", "28.12.2026–03.01.2027"],
    [new Date(2026, 11, 28), "29.12.2026", "04.01.2027–10.01.2027"],
    [new Date(2026, 11, 31), "01.01.2027", "04.01.2027–10.01.2027"],
  ]) {
    const { next } = summarizeDictation("Morgen wiegen. Nächste Woche prüfen.", "done", today);
    assert.equal(next, `Morgen (${tomorrow}) wiegen. Nächste Woche (${week}) prüfen`);
  }
});

test("relative dates stay local through daylight saving, leap days and month ends", () => {
  for (const [today, when, date] of [
    [new Date(2026, 2, 28, 23, 45), "Übermorgen", "30.03.2026"],
    [new Date(2026, 9, 18, 0, 15), "In zwei Wochen", "01.11.2026"],
    [new Date(2024, 0, 31), "In einem Monat", "29.02.2024"],
    [new Date(2026, 2, 31), "Vor einem Monat", "28.02.2026"],
    [new Date(2026, 11, 27), "Nächsten Montag", "28.12.2026"],
    [new Date(2026, 11, 28), "Nächsten Montag", "04.01.2027"],
  ]) {
    const { done, next } = summarizeDictation(when + " Kontrolle", "done", today);
    assert.equal(done || next, when + " (" + date + ") Kontrolle");
  }
});

test("Russian weekday forms resolve to the requested calendar week across New Year", () => {
  const days = ["ий понедельник", "ий вторник", "ую среду", "ий четверг", "ую пятницу", "ую субботу", "ее воскресенье"];
  const expected = ["28.12.2026", "29.12.2026", "30.12.2026", "31.12.2026", "01.01.2027", "02.01.2027", "03.01.2027"];
  for (const [i, suffix] of days.entries()) {
    const when = "В следующ" + suffix;
    assert.deepEqual(summarizeDictation(when + " осмотр.", "done", new Date(2026, 11, 27)),
      { done: "", next: when + " (" + expected[i] + ") осмотр." });
  }
});
