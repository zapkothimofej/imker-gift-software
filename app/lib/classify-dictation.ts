type Field = "done" | "next";

// JS word boundaries do not cover Cyrillic. Match complete words in either
// language, keeping the original transcript untouched for the editable draft.
function words(...patterns: RegExp[]) {
  return new RegExp(String.raw`(?<!\p{L})(?:${patterns.map(p => p.source).join("|")})(?!\p{L})`, "iu");
}

const ruDay = String.raw`(?:понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)`;
const ruSmall = String.raw`(?:один|одну|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать|тринадцать|четырнадцать|пятнадцать|шестнадцать|семнадцать|восемнадцать|девятнадцать|(?:двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто)(?: (?:один|одну|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять))?)`;
const ruInterval = String.raw`(?:(?:[0-9]{1,3}|${ruSmall}) (?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев)|день|сутки|неделю|месяц)`;
const ruFuture = String.raw`в (?:следующий|следующую|следующее) ${ruDay}`;
const ruPast = String.raw`в (?:прошлый|прошлую|прошлое) ${ruDay}`;

const later = words(
  /morgen|übermorgen|später|demnächst|kommenden (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|in einem monat|in einem tag|kommende woche|nächstes mal|nächste[nr]? (?:woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)/,
  /beim nächsten (?:mal|besuch|termin|durchgang)|bei der nächsten (?:durchsicht|kontrolle)/,
  /in (?:\d+|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig|einundzwanzig|eine?[rm]?|ein paar) (?:tag(?:en)?|wochen?|monat(?:en)?)/,
  /завтра|послезавтра|позже|в следующий раз|при следующем осмотре|на следующей неделе|в следующем месяце/,
  new RegExp(String.raw`${ruFuture}|через ${ruInterval}|через (?:пару|несколько) (?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев)`, "iu")
);
const now = words(new RegExp(String.raw`${ruPast}|на прошлой неделе|${ruInterval} назад`, "iu"), /heute|gerade|soeben|gestern|vorgestern|letzte woche|vor (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|diesmal|сегодня|вчера|позавчера|только что|сейчас/u);
const intention = words(
  /muss|müssen|müsste[n]?|möcht(?:en?)?|will|wollen|soll(?:te)?[nt]?|werde[n]? wir|werde|noch zu tun|nicht vergessen|bitte/,
  /hab(?:e|en)? (?:ich |wir )?vor|steht noch an|ist noch zu|vornehmen|vorgenommen|geplant/,
  /надо|нужно|нужн[аы]|необходимо|не забыть|не забудь|планирую|хочу|буду|будем|предстоит|следует|придётся/,
  /проверю|посмотрю|подкормлю|откачаю|добавлю|принесу|поставлю|сниму|дам|заменю|осмотрю|сделаю/
);
const past = words(
  /hab(?:e|en)?|war(?:en)?|wurde[n]?|musste[n]?|wollte[n]?|konnte[n]?|hat(?:te)?|gemacht|gesehen|erledigt|vorbereitet/,
  /(?:über|nach)?geprüft|kontrolliert|(?:nach|ein|zu)?gefüttert|gegeben|behandelt|aufgesetzt|abgenommen|entfernt|entdeckt|gezählt|gewogen|gezeichnet|markiert|ausgetauscht|eingestellt|nachgelegt|geschleudert|eingehängt|reingehängt|rausgenommen|herausgenommen|eingesetzt|gewechselt|gefunden|gebrochen|zugesetzt|erweitert|geschwärmt|nachgesehen|geöffnet|geschaut/,
  /(?:установил|переставил|поменял|убрал|обнаружил|проверил|посмотрел|сделал|осмотрел|дал|подкормил|покормил|кормил|увидел|видел|поставил|снял|добавил|заменил|обработал|откачал|успел|смог|хотел|подготовил|нашёл|нашел|забыл|был|смотрел|взвесил)[аио]?/
);
const action = words(
  /(?:über|nach)?prüfen|kontrollieren|nachsehen|nachschauen|schauen|achten|(?:nach|ein|zu)?füttern|behandeln|aufsetzen|entfernen|geben|wechseln|mitbringen|mitnehmen|schleudern|wiegen|zählen|zeichnen|markieren|abnehmen|ausschneiden|einhängen|ersetzen|erweitern|einlegen|reinigen|nachlegen|austauschen|durchsehen|einengen|auflegen|holen|bestellen|kaufen|machen|einsetzen|umsetzen|bilden/,
  /поменять|проконтролировать|установить|переставить|проверить|осмотреть|посмотреть|подкормить|кормить|обработать|поставить|снять|дать|принести|взять|добавить|взвесить|заменить|купить|откачать|сделать|заглянуть|убрать|расширить|открыть|закрыть|вынуть|привезти/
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
  const time = value.replace(/(?<!\p{L})(?:heute|gestern|vorgestern|am) morgen(?!\p{L})/giu, "heute");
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
const newPlan = words(/(?:ich|wir) (?:muss|müssen|will|wollen|werde|möcht(?:en?)?|sollten)|надо|нужно|я буду|я хочу|я планирую|мне надо|мне нужно/);
const timeChange = new RegExp(String.raw`\s+(?=(${later.source}|${newPlan.source})|${now.source})`, "giu");
const dependent = /(?<!\p{L})(?:für|bis|seit|von|ab|am|на|до|с)(?: die| den| zum)?$/iu;
const boundary = /(?:[,;](?!\d)\s*|(?<=[!?])\s+|(?<=\.)\s+(?!Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)|\n+|\s+(?=(?:und|и|aber|но|а)\s))(?:(?:und|и|aber|но|а)\s+)?/giu;

type Part = { separator: string; text: string; field?: Field };

function splitPhrase(parts: Part[], separator: string, text: string) {
  let start = 0;
  for (const match of text.matchAll(timeChange)) {
    const before = text.slice(start, match.index);
    if (dependent.test(before)) continue;
    if (/^(?:heute|gestern|vorgestern)$/iu.test(before) && match[1]?.toLowerCase() === "morgen") continue;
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

const counts = "null ноль|ein eins eine einen einem einer один одну одна|zwei два две|drei три|vier четыре|fünf пять|sechs шесть|sieben семь|acht восемь|neun девять|zehn десять|elf одиннадцать|zwölf двенадцать|dreizehn тринадцать|vierzehn четырнадцать|fünfzehn пятнадцать|sechzehn шестнадцать|siebzehn семнадцать|achtzehn восемнадцать|neunzehn девятнадцать|zwanzig двадцать|einundzwanzig|zweiundzwanzig|dreiundzwanzig|vierundzwanzig|fünfundzwanzig|sechsundzwanzig|siebenundzwanzig|achtundzwanzig|neunundzwanzig|dreißig".split("|").map(group => group.split(" "));
const countPattern = String.raw`\d+|null|ein(?:s|e|en)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zwanzig|(?:ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)undzwanzig|dreißig`;
const ruNumber = String.raw`(?:(?:сто|двести|триста|четыреста|пятьсот|шестьсот|семьсот|восемьсот|девятьсот)(?: ${ruSmall})?|${ruSmall})`;
const amountPattern = String.raw`\d+[.,]\d+|(?:${countPattern})(?: komma (?:${countPattern}))?|anderthalb|eineinhalb|zweieinhalb|dreieinhalb|viereinhalb|fünfeinhalb|полтора|полторы|(?:ноль|${ruNumber}|\d+)(?: с половиной| запятая (?:${ruSmall}|\d+))?`;
const unitPattern = String.raw`(?:brut|futter|honig|leer|drohnen)?waben?|rähmchen|zargen?|weiselzellen?|schwarmzellen?|milben?|mittelwand|mittelwände|honigraum|honigräume|uhr|stunden?|minuten?|prozent|grad(?: celsius| fahrenheit)?|рам(?:ка|ки|ку|ок)|маточн(?:ая ячейка|ые ячейки|ых ячеек)|сот(?:а|ы|ов)?|маточни(?:к|ка|ков)|клещ(?:а|ей)?|корпус(?:а|ов)?|час(?:а|ов)?|минут(?:а|ы|у)?|процент(?:а|ов)?|градус(?:а|ов)?(?: цельсия| по цельсию| по фаренгейту)?|milliliter|ml|kilogramme?|kilo|kg|gramm|litern?|(?:килограмм|грамм|миллилитр|литр)(?:а|ов)?|кило|кг|мл|г|л`;
const quantity = new RegExp(String.raw`(?<![\p{L}\d])(${amountPattern})\s*(${unitPattern})(?!\p{L})`, "giu");
const correction = new RegExp(String.raw`(?<![\p{L}\d.,])(?<!komma )(?<!запятая )(?:${amountPattern})(?: *(?:${unitPattern}))?,? (?:nein|ich meine|besser gesagt|нет|точнее|вернее|то есть),? (?=(?:${amountPattern}) *(?:${unitPattern})(?!\p{L}))`, "giu");
// A spoken restart can mix digits and words. Only collapse the same count
// immediately before a unit, never the fractional part of a decimal.
const restarts = counts.map((words, number) => {
  const count = "(?:" + [number, ...words].join("|") + ")";
  return count + "(?:,? +" + count + ")+";
}).join("|");
const repeatedCount = new RegExp(String.raw`(?<![\p{L}\d.,])(?<!komma )(?<!запятая )(?:${restarts})(?= *(?:${unitPattern})(?!\p{L}))`, "giu");

const russianValues = new Map(counts.flatMap((group, n) => group.map(word => [word, n] as const)));
"двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто".split(" ").forEach((word, i) => russianValues.set(word, (i + 2) * 10));
"сто двести триста четыреста пятьсот шестьсот семьсот восемьсот девятьсот".split(" ").forEach((word, i) => russianValues.set(word, (i + 1) * 100));

function spokenNumber(amount: string): string {
  const lower = amount.toLowerCase();
  if (lower === "полтора" || lower === "полторы") return "1,5";
  if (lower.endsWith(" с половиной")) return spokenNumber(lower.slice(0, -" с половиной".length)) + ",5";
  if (lower.includes(" запятая ")) return lower.split(" запятая ").map(spokenNumber).join(",");
  if (/^[а-яё]+(?: [а-яё]+)*$/u.test(lower)) {
    const values = lower.split(" ").map(word => russianValues.get(word));
    if (values.every(n => n !== undefined)) return String(values.reduce((sum, n) => sum + n, 0));
  }
  if (lower === "anderthalb") return "1,5";
  if (lower.endsWith("einhalb")) return spokenNumber(lower.slice(0, -7) || "ein") + ",5";
  return lower.split(" komma ").map(word => {
    const index = counts.findIndex(group => group.includes(word));
    return index < 0 ? word : String(index);
  }).join(",");
}

const nextWeek = /(?<!\p{L})(nächste woche|на следующей неделе)(?!\p{L}|\s*\(\d)/iu;

// Only abbreviate units we recognize. Keep the inflection of counted items.
function unitSymbol(unit: string) {
  const lower = unit.toLowerCase();
  if (/^(grad|градус)/u.test(lower)) {
    if (/celsius|цельси/u.test(lower)) return "°C";
    if (/fahrenheit|фаренгейту/u.test(lower)) return "°F";
    return "°";
  }
  if (/^(prozent|процент)/u.test(lower)) return "%";
  if (/^кило/u.test(lower)) return "кг";
  if (/^грамм/u.test(lower)) return "г";
  if (/^литр/u.test(lower)) return "л";
  if (/^миллилитр/u.test(lower)) return "мл";
  if (/^kilo/.test(lower)) return "kg";
  if (/^liter/.test(lower)) return "l";
  if (lower === "gramm") return "g";
  if (lower === "milliliter") return "ml";
  return unit;
}

const RELATIVE_DATE_HINTS = [
  "morgen", "gestern", "woche", "tag", "monat",
  "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag",
  "завтра", "вчера", "недел", "назад", "через", "следующ", "прошл",
];

function hasCyrillicChar(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0x0400 && c <= 0x04ff) return true;
  }
  return false;
}

function hasRelativeDateHint(text: string): boolean {
  if (text.length < 3) return false;
  const lower = text.toLowerCase();
  for (let i = 0; i < RELATIVE_DATE_HINTS.length; i++) {
    if (lower.includes(RELATIVE_DATE_HINTS[i])) return true;
  }
  return false;
}

function compact(text: string, field: Field): string {
  if (text.includes(". ")) return text.split(". ").map(sentence => compact(sentence, field)).join(". ");
  const prefix = field === "done"
    ? /^(?:(?:heute|сегодня) (?!ist |sind |war |waren |hat |haben |liegt |sitzt |morgen |abend |früh |mittag |утром |вечером )|(?:(?:ich|wir) hab(?:e|en)?|hab(?:e|en)? (?:ich|wir)|hab(?:e|en)?(?= heute )|я) ){1,3}/iu
    : /^(?:(?:dann|bitte|nächste woche(?!\s*\(\d)|nächstes mal|beim nächsten (?:mal|besuch)|bei der nächsten durchsicht|в следующий раз|при следующем осмотре|на следующей неделе(?!\s*\(\d)|(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)(?= (?:nächste woche|nächstes mal|beim nächsten mal|morgen|übermorgen|in (?:\d+|\p{L}+) (?:tag|woche|monat)))|(?:я )?(?:хочу|планирую)|(?:мне |нам )?(?:надо|нужно|необходимо)(?: будет)?)[,:]? ){1,5}/iu;
  let note = text.replace(prefix, "");
  // Russian rules need Cyrillic to match. German rules always run: a German note may contain one Russian word.
  if (hasCyrillicChar(note)) {
    note = note
      .replace(/(?<!\p{L})(завтра|послезавтра|через (?:[а-яё0-9]+ ){0,3}(?:день|дня|дней|сутки|неделю|недели|недель|месяц|месяца|месяцев)|в следующ(?:ий|ую|ее) [а-яё]+)(?:,)? (?:(?:я )?(?:хочу|планирую)|(?:мне |нам )?(?:надо|нужно|необходимо)(?: будет)?) /giu, "$1 ")
      .replace(/(?<!\p{L})(вчера|позавчера|назад|в прошл(?:ый|ую|ое) [а-яё]+) я /giu, "$1 ");
  }
  note = note
    .replace(/((?:vor (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|(?:vorgestern|gestern)(?: abend| morgen| früh| mittag)?)) hab(?:e|en)? (?:ich|wir) /iu, "$1 ")
    .replace(/(?:^|(?<= und ))(am (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:morgen|übermorgen)(?: früh| abend| mittag)?|in (?:\d+|\p{L}+) (?:tag(?:en)?|wochen?|monat(?:en)?)|nächsten (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)) (?:(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir) |bitte )/giu, "$1 ")
    .replace(/^(?:gebe? ich|ich gebe?|geben wir|wir geben) (.+?)(?:\.)?$/iu, "$1 geben")
    .replace(/^wird (?:der |die |das )?(.+?) (?:raus|heraus|aus)geschnitten\.?$/iu, "$1 ausschneiden")
    .replace(/ und (?:dann )?(?:(?:ich|wir) (?:möcht(?:en?)?|will|wollen|muss|müssen|werden?)|(?:möcht(?:en?)?|will|wollen|muss|müssen|werden?) (?:ich|wir)) /giu, " und ")
    .replace(/^(?:denen|ihnen|den bienen|meinen bienen) (?:nächste woche|nächstes mal) (?=.+ geben)/giu, "");
  if (note.toLowerCase().includes("geben")) {
    note = note.replace(/(?<!\p{L})(?:meinen bienen|den bienen|denen|ihnen) (?=[^.!?]*(?<!\p{L})(?:gegeben|geben)(?!\p{L}))/giu, "");
  }
  const measured = formatQuantities(note);
  if (!note) return text;
  if (measured === text) return hasRelativeDateHint(text) && startsWithDate.test(text) ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  const week = nextWeek.exec(text)?.[0];
  const summary = week && !nextWeek.test(measured) ? week + " " + measured : measured;
  return summary.charAt(0).toUpperCase() + summary.slice(1).replace(/\.$/, "");
}

// Only compact speech. Typed notes use the lossless classifier directly.
export function summarizeDictation(text: string, selected: Field, today = new Date()) {
  const clean = text.trim()
    .replace(/[, ]+ähm?[, ]+/giu, " ")
    .replace(correction, "")
    .replace(repeatedCount, match => match.slice(match.lastIndexOf(" ") + 1))
    .replace(/ +/giu, " ")
    .replace(/^(?:(?:ja also|hallo|hi|ähm?|also|okay|привет|здравствуйте|добрый день|ну)[,!.\s]+|(?:so|так)[,!.]\s*)+/iu, "").replace(/(?:[\s,]+(?:so|okay|das war(?:s|[’']s)|всё|все понятно)[.!]*)+$/iu, "");
  const parts = classifyDictation(clean || text, selected);
  const dated = (value: string) => dateReferences(value, today);
  return { done: dated(compact(parts.done, "done")), next: dated(compact(parts.next, "next")) };
}

// Match the whole expression once, so "nächste Woche am Freitag" gets just one date.
const relativePhrase = String.raw`(?<!\p{L})(?:(?<!heute )(?<!gestern )(?<!vorgestern )(?<!am )(?<!jeden )(?<!guten )(?<!frühen )morgen|завтра|übermorgen|послезавтра|gestern|вчера|vorgestern|позавчера|(?:nächsten|kommenden|letzten|(?:nächste|kommende|letzte) woche(?: am)?) (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:nächste|kommende|letzte) woche|${ruFuture}|${ruPast}|на (?:следующей|прошлой) неделе во? ${ruDay}|на следующей неделе|на прошлой неделе|${ruInterval} назад|(?:in|vor) (?:[0-9]{1,3}|[\p{L}]+) (?:tag(?:en)?|wochen?|monat(?:en)?)|через ${ruInterval})`;
const relativeDate = new RegExp(relativePhrase + String.raw`(?!\p{L}|\s*\(\d)`, "giu");
const startsWithDate = new RegExp("^" + relativeDate.source, "iu");
const weekdays = "montag dienstag mittwoch donnerstag freitag samstag sonntag понедельник вторник среду четверг пятницу субботу воскресенье".split(" ");
const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

function resolveDate(phrase: string, today: Date) {
  const lower = phrase.toLowerCase();
  const ago = lower.endsWith(" назад");
  const tokens = lower.split(" ");
  if (ago) { tokens.pop(); tokens.unshift("vor"); }
  const unit = tokens[tokens.length - 1];
  const weekday = weekdays.indexOf(unit) % 7;
  const day = today.getDay() || 7;
  const date = (offset: number) => dateFormat.format(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset));
  const result = (value: string) => phrase + " (" + value + ")";
  const previous = ago || /^(?:letzt|на прошлой|в прошл|vor )/.test(lower);
  const monday = (previous ? -6 : 8) - day;
  if (weekday >= 0) return result(date(monday + weekday));
  if (/^(?:nächste|kommende|letzte|на )/.test(lower)) return result(date(monday) + "–" + date(monday + 6));
  if (tokens.length === 1) {
    const days = /^(?:übermorgen|послезавтра)$/.test(lower) ? 2 : /^(?:vorgestern|позавчера)$/.test(lower) ? -2
      : /^(?:gestern|вчера)$/.test(lower) ? -1 : 1;
    return result(date(days));
  }
  const count = tokens.length === 2 ? 1 : Number(spokenNumber(tokens.slice(1, -1).join(" ")));
  if (!Number.isInteger(count) || count < 1) return phrase;
  const amount = previous ? -count : count;
  if (/^(?:monat|месяц)/.test(unit)) {
    // Clamp 31 January + one month to the last day of February.
    const last = new Date(today.getFullYear(), today.getMonth() + amount + 1, 0);
    last.setDate(Math.min(today.getDate(), last.getDate()));
    return result(dateFormat.format(last));
  }
  return result(date(amount * (/^(?:woche|недел)/.test(unit) ? 7 : 1)));
}


function formatQuantities(text: string) {
  return text.replace(quantity, (_, amount: string, unit: string) =>
    spokenNumber(amount) + " " + unitSymbol(unit));
}

export function dateReferences(text: string, anchor: Date) {
  if (!Number.isFinite(anchor.getTime()) || !hasRelativeDateHint(text)) return text;
  return text.replace(relativeDate, phrase => resolveDate(phrase, anchor));
}

// The stored wording belongs to the original inspection. On a later visit,
// anchor the reminder to that visit, never to the day the app was reopened.
const datedReference = new RegExp(relativePhrase + String.raw` \((\d{2}\.\d{2}\.\d{4})(?:–(\d{2}\.\d{2}\.\d{4}))?\)`, "giu");

export function historicalDates(text: string, anchor: Date) {
  const resolved = dateReferences(text, anchor);
  if (resolved === text) return "";
  return [...new Set(Array.from(resolved.matchAll(datedReference), m => m[2] ? m[1] + "–" + m[2] : m[1]))].join(" · ");
}

export function visitReminder(text: string, anchor: Date, today: Date, language: "de" | "ru") {
  const dated = dateReferences(text, anchor);
  if (!Number.isFinite(anchor.getTime())) return text;
  const current = dateFormat.format(today);
  if (dateFormat.format(anchor) === current) return dated;
  const tomorrow = dateFormat.format(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
  return dated.replace(datedReference, (_, start: string, end?: string) => {
    if (end) return start + "–" + end;
    const label = start === current ? (language === "ru" ? "Сегодня" : "Heute")
      : start === tomorrow ? (language === "ru" ? "Завтра" : "Morgen") : "";
    return label ? label + " (" + start + ")" : start;
  });
}

const searchCache = new WeakMap<object, string>();
const yoCache = new WeakMap<object, string>();
const fullMeasureRe = new RegExp("^(?:" + quantity.source + "|\\d+(?:[.,]\\d+)? *(?:%|°[cf]?))$", "iu");
type JournalText = { done: string; next: string; createdAt: string };
function normalized(text: string) {
  return formatQuantities(text.toLowerCase().replace(/ё/g, "е")).toLowerCase()
    .replace(/(\d)\.(?=\d+ (?:kg|g|l|ml|кг|г|л|мл|°|%))/g, "$1,").replace(/(\d)\s*(?=%|°)/g, "$1 ");
}

// Compile once per search, and only expand old entries for a relevant query.
export function extraJournalMatch(query: string, today: Date) {
  const raw = query.trim().toLowerCase();
  if (!raw) return;
  const when = dateReferences(raw, today);
  const isToday = /^(heute|сегодня)$/.test(raw);
  const date = isToday ? dateFormat.format(today) : when.startsWith(raw + " (") ? when.slice(raw.length + 2, -1) : "";
  const foldedRaw = raw.includes("ё") ? raw.replace(/ё/g, "е") : raw;
  const needle = normalized(raw);
  const fullMeasure = fullMeasureRe.test(raw);
  const hasDigit = /\d/.test(raw);
  const hasYoLetter = /[её]/iu.test(raw);
  if (!date && !fullMeasure && !/\d[.]\d/.test(raw) && !hasYoLetter && needle === raw) return;
  if (!date && !fullMeasure && !hasDigit && needle === foldedRaw && hasYoLetter) {
    return (note: JournalText): boolean | undefined => {
      let folded = yoCache.get(note);
      if (folded === undefined) {
        const base = note.done.toLowerCase() + "\0" + note.next.toLowerCase();
        folded = base.includes("ё") ? base.replace(/ё/g, "е") : base;
        yoCache.set(note, folded);
      }
      return folded.includes(foldedRaw) || undefined;
    };
  }
  const exact = fullMeasure ? new RegExp(String.raw`(?<![\d.,])` + needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + String.raw`(?![\p{L}\d])`, "iu") : null;
  return (note: JournalText): boolean | undefined => {
    let content = searchCache.get(note);
    if (content === undefined) {
      const anchor = new Date(note.createdAt);
      content = normalized(dateReferences(note.done + "\0" + note.next, anchor));
      searchCache.set(note, content);
    }
    if (exact) return exact.test(content);
    if (date && !isToday) return content.includes(date);
    if (date && content.includes(date)) return true;
    return content.includes(needle) || undefined;
  };
}
