type Field = "done" | "next";

// JS word boundaries do not cover Cyrillic. Match complete words in either
// language, keeping the original transcript untouched for the editable draft.
function words(...patterns: RegExp[]) {
  return new RegExp(String.raw`(?<!\p{L})(?:${patterns.map(p => p.source).join("|")})(?!\p{L})`, "iu");
}

const later = words(
  /morgen|übermorgen|später|demnächst|in einem monat|in einem tag|kommende woche|nächstes mal|nächste[nr]? (?:woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)/,
  /beim nächsten (?:mal|besuch|termin|durchgang)|bei der nächsten (?:durchsicht|kontrolle)/,
  /in (?:\d+|zwei|drei|vier|fünf|sechs|sieben|acht|zehn|vierzehn|einer?|ein paar) (?:tag(?:en)?|wochen?|monaten)/,
  /завтра|послезавтра|позже|в следующий раз|при следующем осмотре|на следующей неделе|в следующем месяце/,
  /через (?:\d+|один|два|три|четыре|пять|шесть|семь|десять|пару|несколько) (?:день|дня|дней|недели|недель)|через (?:сутки|неделю|месяц|день)/
);
const now = words(/heute|gerade|soeben|gestern|diesmal|сегодня|вчера|только что|сейчас/);
const intention = words(
  /muss|müssen|müsste[n]?|möcht(?:en?)?|will|wollen|soll(?:te)?[nt]?|werde[n]? wir|werde|noch zu tun|nicht vergessen|bitte/,
  /hab(?:e|en)? (?:ich |wir )?vor|steht noch an|ist noch zu|vornehmen|vorgenommen|geplant/,
  /надо|нужно|нужн[аы]|необходимо|не забыть|не забудь|планирую|хочу|буду|будем|предстоит|следует|придётся/,
  /проверю|посмотрю|подкормлю|откачаю|добавлю|принесу|поставлю|сниму|дам|заменю|осмотрю|сделаю/
);
const past = words(
  /hab(?:e|en)?|war(?:en)?|wurde[n]?|musste[n]?|wollte[n]?|konnte[n]?|hat(?:te)?|gemacht|gesehen|erledigt|vorbereitet/,
  /(?:über|nach)?geprüft|kontrolliert|(?:nach|ein|zu)?gefüttert|gegeben|behandelt|aufgesetzt|abgenommen|entfernt|entdeckt|gezählt|gewogen|gezeichnet|markiert|ausgetauscht|eingestellt|nachgelegt|geschleudert|eingehängt|reingehängt|rausgenommen|herausgenommen|eingesetzt|gewechselt|gefunden|gebrochen|zugesetzt|erweitert|geschwärmt|nachgesehen|geöffnet|geschaut/,
  /(?:проверил|сделал|осмотрел|дал|подкормил|покормил|кормил|увидел|видел|поставил|снял|добавил|заменил|обработал|откачал|успел|смог|хотел|подготовил|нашёл|нашел|забыл|был|смотрел|взвесил)[аио]?/
);
const action = words(
  /(?:über|nach)?prüfen|kontrollieren|nachsehen|nachschauen|schauen|achten|(?:nach|ein|zu)?füttern|behandeln|aufsetzen|entfernen|geben|wechseln|mitbringen|mitnehmen|schleudern|wiegen|zählen|zeichnen|markieren|abnehmen|ausschneiden|einhängen|ersetzen|erweitern|einlegen|reinigen|nachlegen|austauschen|durchsehen|einengen|auflegen|holen|bestellen|kaufen|machen|einsetzen|umsetzen|bilden/,
  /проверить|осмотреть|посмотреть|подкормить|кормить|обработать|поставить|снять|дать|принести|взять|добавить|взвесить|заменить|купить|откачать|сделать|заглянуть|убрать|расширить|открыть|закрыть|вынуть|привезти/
);
const observation = words(
  /ist|sind|liegt|liegen|legt|sitzt|sitzen|sieht|wirkt|reicht|genug|ausreichend|vorhanden|ruhig|unruhig|weisellos|brutfrei|keine? (?:brut|stifte|eier|königin|futter|schwarmzellen)/,
  /есть|нет|видно|хватает|достаточно|хорош(?:ий|ая|ее|о)|спокойн(?:ые|ая|ое)|работает|сеет/
);
const report = words(
  /(?:muss|müsste) .{0,45} (?:gewesen |worden )?sein|kein\p{L}* .{0,40} (?:nötig|erforderlich)|nicht mehr nötig/u,
  /не нужн[аоы]|не требуется|не пришлось/,
  /(?:muss|müssen|brauche[n]?) (?:\p{L}+ ){0,3}(?:nicht mehr|nichts mehr|nicht) (?:zu )?(?!vergessen)\p{L}+/u,
  /не надо|не нужно|не придётся/
);

function signal(phrase: string): Field | undefined {
  // Without a comma the subordinate verb still belongs to the question,
  // not to the instruction ("prüfen ob sie genug Futter haben").
  const [value] = phrase.replace(/\s+/gu, " ").split(/\s+(?:ob|dass|чтобы)\s+/iu, 1);
  // "Heute Morgen" and "für morgen vorbereitet" describe a past action.
  const time = value.replace(/(?<!\p{L})(?:heute|gestern|am) morgen(?!\p{L})/giu, "heute");
  if (report.test(value) || /(?:hab(?:e|en)?|hat) .+ müssen[.!?]?$/iu.test(value)) return "done";
  if (intention.test(value)) return "next";
  if (past.test(value)) return "done";
  if (action.test(value)) return "next";
  if (later.exec(time)?.index === 0) return "next";
  if (observation.test(value)) return "done";
  if (later.test(time)) return "next";
  if (now.test(value)) return "done";
}

// A change of time can mark a boundary even when speech recognition omitted
// punctuation. Keep "ich will morgen ..." and "für morgen ..." together.
const newPlan = words(/(?:ich|wir) (?:muss|müssen|will|wollen|werde|möcht(?:en?)?|sollten)|надо|нужно|я буду|я хочу/);
const timeChange = new RegExp(String.raw`\s+(?=(${later.source}|${newPlan.source})|${now.source})`, "giu");
const dependent = /(?<!\p{L})(?:für|bis|seit|von|ab|am|на|до|с)(?: die| den| zum)?$/iu;
const boundary = /(?:[,;](?!\d)\s*|(?<=[!?])\s+|(?<=\.)\s+(?!Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)|\n+|\s+(?=(?:und|и|aber|но|а)\s))(?:(?:und|и|aber|но|а)\s+)?/giu;

type Part = { separator: string; text: string; field?: Field };

function splitPhrase(parts: Part[], separator: string, text: string) {
  let start = 0;
  for (const match of text.matchAll(timeChange)) {
    const before = text.slice(start, match.index);
    if (dependent.test(before)) continue;
    if (/^(?:heute|gestern)$/iu.test(before) && match[1]?.toLowerCase() === "morgen") continue;
    // A modal verb still needs its action ("muss heute Abend ...").
    if (!match[1] && !action.test(before) && !later.test(before)) continue;
    if (/\s(?:ob|dass|чтобы)\s/iu.test(before)) continue;
    const field = signal(before);
    const target = match[1] ? "next" : "done";
    if (!field || field === target) continue;
    parts.push({ separator, text: before, field });
    separator = match[0];
    start = match.index + match[0].length;
  }
  const rest = text.slice(start);
  if (rest) parts.push({ separator, text: rest, field: signal(rest) });
}

export function classifyDictation(text: string, selected: Field) {
  const parts: Part[] = [];
  let start = 0;
  let separator = "";
  for (const match of text.matchAll(boundary)) {
    splitPhrase(parts, separator, text.slice(start, match.index).trim());
    separator = match[0];
    start = match.index + separator.length;
  }
  splitPhrase(parts, separator, text.slice(start).trim());

  // Keep the content of a question with the verb that introduces it.
  for (let i = 1; i < parts.length; i++) {
    const current = parts[i];
    const prior = parts[i - 1];
    if (!current.separator.includes(",")) continue;
    if (/^(?:ob|wie|wann|wo|dass|что|чтобы)(?!\p{L})/iu.test(current.text) ||
        /^(?:\p{L}+\s+){1,3}ли(?!\p{L})/iu.test(current.text)) {
      current.field = prior.field;
    }
    if (/^(?:wenn|falls|если)(?!\p{L})/iu.test(prior.text)) {
      prior.field = current.field;
    }
  }

  // A shared verb can close a list, as in "Brut und Futter prüfen".
  for (let i = parts.length - 2; i >= 0; i--) {
    const following = parts[i + 1];
    if (/^(?:und|и)$/iu.test(following.separator.trim()) && !/[.!?]$/.test(parts[i].text)) {
      parts[i].field ??= following.field;
    }
  }
  const result = { done: "", next: "" };
  let previous: Field | undefined;
  for (const part of parts) {
    const field: Field = part.field ?? previous ?? selected;
    const join = field === previous ? part.separator : result[field] ? " " : "";
    result[field] += join + part.text;
    previous = field;
  }
  return result;
}

const counts = "null|ein eins eine einen один|zwei два|drei три|vier четыре|fünf пять|sechs шесть|sieben семь|acht восемь|neun девять|zehn десять|elf|zwölf".split("|").map(group => group.split(" "));
const countPattern = String.raw`\d+|null|ein(?:s|e|en)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf`;
const amountPattern = String.raw`\d+[.,]\d+|(?:${countPattern})(?: komma (?:${countPattern}))?|anderthalb|eineinhalb|zweieinhalb|dreieinhalb|viereinhalb|fünfeinhalb|один|два|три|четыре|пять|шесть|семь|восемь|девять|десять`;
const unitPattern = String.raw`milliliter|ml|kilogramme?|kilo|kg|gramm|litern?|килограмм(?:а|ов)?|литр(?:а|ов)?|кг`;
const quantity = new RegExp(String.raw`(?<![\p{L}\d])(${amountPattern})\s*(${unitPattern})(?!\p{L})`, "giu");
const correction = new RegExp(String.raw`(?<![\p{L}\d.,])(?<!komma )(?:${amountPattern})(?: *(?:${unitPattern}))?,? (?:nein|ich meine|besser gesagt),? (?=(?:${amountPattern}) *(?:${unitPattern})(?!\p{L}))`, "giu");
// A spoken restart can mix digits and words. Only collapse the same count
// immediately before a unit, never the fractional part of a decimal.
const restarts = counts.map((words, number) => {
  const count = "(?:" + [number, ...words].join("|") + ")";
  return count + "(?:,? +" + count + ")+";
}).join("|");
const repeatedCount = new RegExp(String.raw`(?<![\p{L}\d.,])(?<!komma )(?:${restarts})(?= *(?:${unitPattern})(?!\p{L}))`, "giu");

function spokenNumber(amount: string): string {
  const lower = amount.toLowerCase();
  if (lower === "anderthalb") return "1,5";
  if (lower.endsWith("einhalb")) return spokenNumber(lower.slice(0, -7) || "ein") + ",5";
  return lower.split(" komma ").map(word => {
    const index = counts.findIndex(group => group.includes(word));
    return index < 0 ? word : String(index);
  }).join(",");
}

const nextWeek = /(?<!\p{L})(nächste woche|на следующей неделе)(?!\p{L}|\s*\(\d)/iu;

function compact(text: string, field: Field): string {
  if (text.includes(". ")) return text.split(". ").map(sentence => compact(sentence, field)).join(". ");
  const prefix = field === "done"
    ? /^(?:(?:heute|сегодня) (?!morgen |abend |früh |mittag |утром |вечером )|(?:(?:ich|wir) hab(?:e|en)?|hab(?:e|en)? (?:ich|wir)|hab(?:e|en)?(?= heute )|я) ){1,3}/iu
    : /^(?:(?:dann|bitte|nächste woche(?!\s*\(\d)|nächstes mal|beim nächsten (?:mal|besuch)|bei der nächsten durchsicht|в следующий раз|при следующем осмотре|на следующей неделе(?!\s*\(\d)|(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)|(?:möcht(?:en?)?|will|wollen|muss|müssen)(?= (?:nächste woche|nächstes mal|beim nächsten mal))|(?:я )?(?:хочу|планирую)|надо|нужно)[,:]? ){1,5}/iu;
  const note = text.replace(prefix, "")
    .replace(/^(gestern) hab(?:e|en)? (?:ich|wir) /iu, "$1 ")
    .replace(/^(am (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|morgen|übermorgen|in \d+ tagen) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir) /giu, "$1 ")
    .replace(/^(?:gebe? ich|ich gebe?|geben wir|wir geben) (.+?)(?:\.)?$/iu, "$1 geben")
    .replace(/^wird (?:der |die |das )?(.+?) (?:raus|heraus|aus)geschnitten\.?$/iu, "$1 ausschneiden")
    .replace(/ und (?:dann )?(?:(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)) /giu, " und ")
    .replace(/^(?:denen|ihnen|den bienen|meinen bienen) (?:nächste woche|nächstes mal) (?=.+ geben)/giu, "")
    .replace(/(?<!\p{L})(?:meinen bienen|den bienen|denen|ihnen) (?=[^.!?]*(?<!\p{L})(?:gegeben|geben)(?!\p{L}))/giu, "")
    .replace(quantity, (_, amount: string, unit: string) => {
      const symbol = /^лит/iu.test(unit) ? "л" : /^к/iu.test(unit) ? "кг"
        : /^m/i.test(unit) ? "ml" : /^l/i.test(unit) ? "l" : /^g/i.test(unit) ? "g" : "kg";
      return spokenNumber(amount) + " " + symbol;
    });
  if (!note || note === text) return text;
  const week = nextWeek.exec(text)?.[0];
  const summary = week && !nextWeek.test(note) ? week + " " + note : note;
  return summary.charAt(0).toUpperCase() + summary.slice(1).replace(/\.$/, "");
}

// Only compact speech. Typed notes use the lossless classifier directly.
export function summarizeDictation(text: string, selected: Field, today = new Date()) {
  const clean = text.trim()
    .replace(/[, ]+ähm?[, ]+/giu, " ")
    .replace(correction, "")
    .replace(repeatedCount, match => match.slice(match.lastIndexOf(" ") + 1))
    .replace(/ +/giu, " ")
    .replace(/^(?:(?:ja also|hallo|hi|ähm?|also|okay|привет|ну)[,!.\s]+|(?:so|так)[,!.]\s*)+/iu, "").replace(/(?:[\s,]+(?:so|okay|das war(?:s|[’']s)|всё|все понятно)[.!]*)+$/iu, "");
  const parts = classifyDictation(clean || text, selected);
  // Resolve once in local calendar time so reopening a note never moves the date.
  const date = (offset: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
    .toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const monday = 8 - (today.getDay() || 7);
  const dated = (value: string) => value
    .replace(/(?<!heute )(?<!gestern )(?<!am )(?<!jeden )(?<!guten )(?<!frühen )(?<!\p{L})(morgen|завтра)(?!\p{L}|\s*\(\d)/giu, match => match + " (" + date(1) + ")")
    .replace(/(?<!\p{L})(gestern|вчера)(?!\p{L}|\s*\(\d)/giu, match => match + " (" + date(-1) + ")")
    .replace(new RegExp(nextWeek.source, "giu"), match => match + " (" + date(monday) + "–" + date(monday + 6) + ")");
  return { done: dated(compact(parts.done, "done")), next: dated(compact(parts.next, "next")) };
}
