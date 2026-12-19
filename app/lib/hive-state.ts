export type NoteAction = { kind: "edit"; done: string; next: string } | { kind: "delete" | "restore" };
export type NoteChange = NoteAction & { id: string; sequence: number; at: string };

export type Note = {
  photoCount?: number;
  changes?: NoteChange[];
  id: string;
  hiveId: string;
  done: string;
  next: string;
  createdAt: string;
};

export type Point = { lat: number; lng: number };
export type Site = { name: string; address: string; point: Point | null };
export type HiveAction = { kind: "move"; site: Site | null } | { kind: "rename"; name: string } | { kind: "archive" | "restore" };
export type HiveChange = HiveAction & { id: string; sequence: number; at: string };

export type Hive = {
  changes?: HiveChange[];
  id: string;
  name: string;
};

export type StoredState = {
  hives: Hive[];
  notes: Note[];
};

export const STORAGE_KEY = "imker-pwa-state-v1";

export const DEFAULT_HIVES: Hive[] = Array.from({ length: 8 }, (_, index) => ({
  id: `hive-${index + 1}`,
  name: `${index + 1}`
}));

export const initialState: StoredState = {
  hives: DEFAULT_HIVES,
  notes: []
};

let _dateFormatter: Intl.DateTimeFormat | undefined;
function getDateFormatter() {
  return (_dateFormatter ??= new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }));
}

const TWO = Array.from({ length: 60 }, (_, i) => (i < 10 ? "0" + i : String(i)));

type DateParts = {
  ms: number;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

type JournalLocaleTemplate = {
  months: string[];
  monthsLower: string[];
  dayMonthSep: string;
  fullDayMonthSep: string;
  fullDayMonthSepLower: string;
  monthYearSep: string;
  monthYearSepLower: string;
  yearSuffix: string;
  yearSuffixLower: string;
  todayPrefix: string;
  todayPrefixLower: string;
};

let formatDateSep: string | null | undefined;
function getFormatDateSep(): string | null {
  if (formatDateSep !== undefined) return formatDateSep;
  try {
    const parts = getDateFormatter().formatToParts(new Date(2025, 0, 2, 4, 5));
    if (
      parts.length === 9 &&
      parts[0].type === "day" && parts[0].value === "02" &&
      parts[1].type === "literal" && parts[1].value === "." &&
      parts[2].type === "month" && parts[2].value === "01" &&
      parts[3].type === "literal" && parts[3].value === "." &&
      parts[4].type === "year" && parts[4].value === "2025" &&
      parts[5].type === "literal" &&
      parts[6].type === "hour" && parts[6].value === "04" &&
      parts[7].type === "literal" && parts[7].value === ":" &&
      parts[8].type === "minute" && parts[8].value === "05"
    ) {
      formatDateSep = parts[5].value;
      return formatDateSep;
    }
  } catch { /* fall back to Intl */ }
  formatDateSep = null;
  return null;
}

function formatDateFromParts(p: DateParts, sep: string): string {
  const year = p.year >= 1000 ? String(p.year) : String(p.year).padStart(4, "0");
  return `${TWO[p.day]}.${TWO[p.month]}.${year}${sep}${TWO[p.hour]}:${TWO[p.minute]}`;
}

export function formatDate(value: string) {
  const date = new Date(value);
  const sep = getFormatDateSep();
  if (sep !== null && !Number.isNaN(date.getTime())) {
    const year = date.getFullYear();
    const y = year >= 1000 ? String(year) : String(year).padStart(4, "0");
    return `${TWO[date.getDate()]}.${TWO[date.getMonth() + 1]}.${y}${sep}${TWO[date.getHours()]}:${TWO[date.getMinutes()]}`;
  }
  return getDateFormatter().format(date);
}

type JournalFormatterSet = {
  clock: Intl.DateTimeFormat;
  day: Intl.DateTimeFormat;
  full: Intl.DateTimeFormat;
};

const journalDatesCache: Partial<Record<"de" | "ru", JournalFormatterSet>> = {};
function getJournalFormatters(language: "de" | "ru"): JournalFormatterSet {
  let set = journalDatesCache[language];
  if (!set) {
    const locale = language === "de" ? "de-DE" : "ru-RU";
    set = {
      clock: new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }),
      day: new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }),
      full: new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }),
    };
    journalDatesCache[language] = set;
  }
  return set;
}

const journalTemplates: Partial<Record<"de" | "ru", JournalLocaleTemplate | null>> = {};

function getJournalTemplate(language: "de" | "ru"): JournalLocaleTemplate | null {
  if (Object.hasOwn(journalTemplates, language)) return journalTemplates[language] ?? null;
  try {
    const fmt = getJournalFormatters(language);
    const clockParts = fmt.clock.formatToParts(new Date(2025, 0, 2, 4, 5));
    if (
      clockParts.length !== 3 ||
      clockParts[0].type !== "hour" || clockParts[0].value !== "04" ||
      clockParts[1].type !== "literal" || clockParts[1].value !== ":" ||
      clockParts[2].type !== "minute" || clockParts[2].value !== "05"
    ) {
      journalTemplates[language] = null;
      return null;
    }
    const months: string[] = [];
    const monthsLower: string[] = [];
    let dayMonthSep = "";
    let fullDayMonthSep = "";
    let monthYearSep = "";
    let yearSuffix = "";
    for (let m = 0; m < 12; m++) {
      const sample = new Date(2025, m, 2);
      const dayParts = fmt.day.formatToParts(sample);
      const fullParts = fmt.full.formatToParts(sample);
      if (
        dayParts.length !== 3 ||
        dayParts[0].type !== "day" || dayParts[0].value !== "2" ||
        dayParts[1].type !== "literal" ||
        dayParts[2].type !== "month"
      ) {
        journalTemplates[language] = null;
        return null;
      }
      if (
        (fullParts.length !== 5 && fullParts.length !== 6) ||
        fullParts[0].type !== "day" || fullParts[0].value !== "2" ||
        fullParts[1].type !== "literal" ||
        fullParts[2].type !== "month" || fullParts[2].value !== dayParts[2].value ||
        fullParts[3].type !== "literal" ||
        fullParts[4].type !== "year" || fullParts[4].value !== "2025" ||
        (fullParts.length === 6 && fullParts[5].type !== "literal")
      ) {
        journalTemplates[language] = null;
        return null;
      }
      const dSep = dayParts[1].value;
      const fSep = fullParts[1].value;
      const mySep = fullParts[3].value;
      const ySuf = fullParts.length === 6 ? fullParts[5].value : "";
      if (m === 0) {
        dayMonthSep = dSep;
        fullDayMonthSep = fSep;
        monthYearSep = mySep;
        yearSuffix = ySuf;
      } else if (dSep !== dayMonthSep || fSep !== fullDayMonthSep || mySep !== monthYearSep || ySuf !== yearSuffix) {
        journalTemplates[language] = null;
        return null;
      }
      months.push(dayParts[2].value);
      monthsLower.push(dayParts[2].value.toLowerCase());
    }
    if (fullDayMonthSep.toLowerCase().replace(". ", " ") !== " " || yearSuffix.includes(". ")) {
      journalTemplates[language] = null;
      return null;
    }
    const todayPrefix = language === "ru" ? "Сегодня, " : "Heute, ";
    const tpl: JournalLocaleTemplate = {
      months,
      monthsLower,
      dayMonthSep,
      fullDayMonthSep,
      fullDayMonthSepLower: fullDayMonthSep.toLowerCase(),
      monthYearSep,
      monthYearSepLower: monthYearSep.toLowerCase(),
      yearSuffix,
      yearSuffixLower: yearSuffix.toLowerCase(),
      todayPrefix,
      todayPrefixLower: todayPrefix.toLowerCase(),
    };
    journalTemplates[language] = tpl;
    return tpl;
  } catch {
    journalTemplates[language] = null;
    return null;
  }
}

export function journalDate(value: string, language: "de" | "ru", today: Date, withTime = false) {
  const date = new Date(value);
  const tpl = getJournalTemplate(language);
  if (tpl && !Number.isNaN(date.getTime())) {
    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();
    if (year === today.getFullYear() && month === today.getMonth() && day === today.getDate()) {
      return tpl.todayPrefix + TWO[date.getHours()] + ":" + TWO[date.getMinutes()];
    }
    const label = year === today.getFullYear()
      ? `${day}${tpl.dayMonthSep}${tpl.months[month]}`
      : `${day}${tpl.fullDayMonthSep}${tpl.months[month]}${tpl.monthYearSep}${year}${tpl.yearSuffix}`;
    return withTime ? `${label}, ${TWO[date.getHours()]}:${TWO[date.getMinutes()]}` : label;
  }
  const format = getJournalFormatters(language);
  if (date.toDateString() === today.toDateString())
    return (language === "ru" ? "Сегодня, " : "Heute, ") + format.clock.format(date);
  const label = (date.getFullYear() === today.getFullYear() ? format.day : format.full).format(date);
  return withTime ? label + ", " + format.clock.format(date) : label;
}

function formatNoteCount(count: number, language: "de" | "ru") {
  if (language === "de")
    return count === 0 ? "Keine Einträge" : count === 1 ? "1 Eintrag" : `${count} Einträge`;
  if (count === 0) return "Нет записей";
  if (count % 10 === 1 && count % 100 !== 11) return `${count} запись`;
  if ([2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100)) return `${count} записи`;
  return `${count} записей`;
}

let _relativeTime: { de: Intl.RelativeTimeFormat; ru: Intl.RelativeTimeFormat } | null | undefined;
function getRelativeTime() {
  if (_relativeTime === undefined) {
    _relativeTime = typeof Intl.RelativeTimeFormat === "function"
      ? { de: new Intl.RelativeTimeFormat("de"), ru: new Intl.RelativeTimeFormat("ru") }
      : null;
  }
  return _relativeTime;
}

// Compare local calendar days, including 23- and 25-hour days.
function calendarDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

export function lastEntryTime(createdAt: string | undefined, language: "de" | "ru", today: Date) {
  if (!createdAt) return language === "ru" ? "Пока нет записей" : "Noch kein Eintrag";
  const date = new Date(createdAt);
  const days = calendarDay(today) - calendarDay(date);
  if (days <= 0) return language === "ru" ? "Сегодня" : "Heute";
  if (days === 1) return language === "ru" ? "Вчера" : "Gestern";

  const relativeTime = getRelativeTime();
  if (!relativeTime) return journalDate(createdAt, language, today);
  const format = relativeTime[language];
  if (days < 14) return format.format(-days, "day");
  const months = (today.getFullYear() - date.getFullYear()) * 12 + today.getMonth() - date.getMonth()
    - Number(today.getDate() < date.getDate());
  if (months < 2) return format.format(-Math.floor(days / 7), "week");
  if (months < 12) return format.format(-months, "month");
  return format.format(-Math.floor(months / 12), "year");
}

type HiveActivity = { createdAt?: string; today: Date; site?: string };

export function hiveCardLabel(name: string, activity: HiveActivity | number, language: "de" | "ru") {
  const label = (language === "de" ? "Volk " : "Улей ") + name;
  const title = /^\p{L}/u.test(name) ? name : label;
  // Native cards still show an entry count.
  if (typeof activity === "number") return { label, title, summary: formatNoteCount(activity, language) };
  const summary = lastEntryTime(activity.createdAt, language, activity.today);
  return { label: [label, activity.site, summary].filter(Boolean).join(", "), title, summary };
}

export function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function parseState(raw: string): StoredState {
  const state = JSON.parse(raw) as StoredState;
  const valid = (value: unknown) => typeof value === "string" && value.trim().length > 0;
  if (!Array.isArray(state?.hives) || !state.hives.length || !Array.isArray(state.notes))
    throw new Error("Invalid hives");
  const ids = new Set<string>();
  for (let i = 0; i < state.hives.length; i++) {
    const h = state.hives[i];
    if (!valid(h?.id) || !valid(h.name)) throw new Error("Invalid hives");
    if (ids.has(h.id)) throw new Error("Invalid notes");
    ids.add(h.id);
  }
  const noteIds = new Set<string>();
  for (let i = 0; i < state.notes.length; i++) {
    const n = state.notes[i];
    if (
      !valid(n?.id) ||
      !ids.has(n.hiveId) ||
      typeof n.done !== "string" ||
      typeof n.next !== "string" ||
      !valid(n.createdAt) ||
      !Number.isFinite(Date.parse(n.createdAt)) ||
      noteIds.has(n.id)
    )
      throw new Error("Invalid notes");
    noteIds.add(n.id);
  }
  return state;
}

export function downloadBackup(raw: string) {
  const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `paseka-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

let _calendarDates: Intl.DateTimeFormat[] | undefined;
function getCalendarDates() {
  return (_calendarDates ??= ["de-DE", "ru-RU"].map(locale =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" })
  ));
}

const NUMERIC_DATE_RE = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4})?)?$/;
const NAMED_DATE_RE = /^(\d{1,2})\.?\s+(\p{L}.*)$/u;
const NUMERIC_FORMAT_RE = /^[\d.,:\s]+$/;
const WORD_QUERY_RE = /^[\p{L}\p{M}\s]+$/u;
const EXACT_YEAR_RE = /^\d{4}$/;
const EXACT_CLOCK_RE = /^(\d{2}):(\d{2})$/;
const DIGIT_RE = /\d/;

export function matchesNote(
  note: Pick<Note, "done" | "next" | "createdAt">,
  query: string,
  dateLabel: string
): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return true;

  const done = note.done.toLowerCase();
  const next = note.next.toLowerCase();
  if (done.includes(text) || next.includes(text)) return true;

  // Match day and month together, even when the journal only displays "Heute".
  const numeric = NUMERIC_DATE_RE.exec(text);
  if (numeric) {
    const date = new Date(note.createdAt);
    return date.getDate() === Number(numeric[1]) &&
      date.getMonth() + 1 === Number(numeric[2]) &&
      (!numeric[3] || date.getFullYear() === Number(numeric[3]));
  }

  const named = NAMED_DATE_RE.exec(text);
  if (named) {
    const date = new Date(note.createdAt);
    const prefix = Number(named[1]) + " " + named[2];
    return getCalendarDates().some(formatter =>
      formatter.format(date).toLowerCase().replace(". ", " ").startsWith(prefix)
    );
  }

  const label = dateLabel.toLowerCase();
  if (label.includes(text)) return true;
  const relative = /^(?:heute|сегодня)(, .*)?$/.exec(label);
  if (relative && ["heute", "сегодня"].some(word => (word + (relative[1] ?? "")).includes(text))) return true;
  if (!NUMERIC_FORMAT_RE.test(text) && getCalendarDates().some(formatter =>
    formatter.format(new Date(note.createdAt)).toLowerCase().includes(text)
  )) return true;
  if (NUMERIC_FORMAT_RE.test(text)) return formatDate(note.createdAt).includes(text);

  // Only split words in note content. Date fragments must stay together.
  return WORD_QUERY_RE.test(text) &&
    text.split(/\s+/).every(word => done.includes(word) || next.includes(word));
}

type EntrySearchCache = {
  texts: (string | undefined)[];
  dates: (DateParts | undefined)[] | null;
};

const noteTextCache = new WeakMap<Note, string>();
const noteDateCache = new WeakMap<Note, DateParts>();
const entryListCache = new WeakMap<readonly Note[], EntrySearchCache>();

function getNoteSearchText(note: Note): string {
  let cached = noteTextCache.get(note);
  if (cached !== undefined) return cached;
  cached = note.next
    ? note.done.toLowerCase() + "\0" + note.next.toLowerCase()
    : note.done.toLowerCase();
  noteTextCache.set(note, cached);
  return cached;
}

function getNoteDateParts(note: Note): DateParts {
  let cached = noteDateCache.get(note);
  if (cached !== undefined) return cached;
  const date = new Date(note.createdAt);
  const ms = date.getTime();
  cached = Number.isNaN(ms)
    ? { ms, year: 0, month: 0, day: 0, hour: 0, minute: 0 }
    : {
        ms,
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        day: date.getDate(),
        hour: date.getHours(),
        minute: date.getMinutes(),
      };
  noteDateCache.set(note, cached);
  return cached;
}

function getEntryListCache(entries: readonly Note[]): EntrySearchCache {
  let cache = entryListCache.get(entries);
  if (!cache) {
    cache = { texts: new Array<string | undefined>(entries.length), dates: null };
    entryListCache.set(entries, cache);
  }
  return cache;
}

// Compile once per keystroke. A plain text query that cannot occur in a
// localized date needs no date parsing at all.
function dateMatcher(text: string, formats: JournalLocaleTemplate[], today: Date, sep: string) {
  const numeric = NUMERIC_DATE_RE.exec(text);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]);
    const year = numeric[3] ? Number(numeric[3]) : undefined;
    return (p: DateParts) => p.day === day && p.month === month && (year === undefined || p.year === year);
  }

  const named = NAMED_DATE_RE.exec(text);
  if (named) {
    const day = Number(named[1]);
    return (p: DateParts) => p.day === day && formats.some(format => {
      const month = format.monthsLower[p.month - 1];
      return (month + format.monthYearSepLower + p.year + format.yearSuffixLower).startsWith(named[2]);
    });
  }

  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const day = today.getDate();
  const numericFormat = NUMERIC_FORMAT_RE.test(text);
  const candidates = formats.filter(tpl => DIGIT_RE.test(text) || numericFormat ||
    tpl.todayPrefixLower.includes(text) || tpl.yearSuffixLower.includes(text) ||
    tpl.monthsLower.some(name => (tpl.fullDayMonthSepLower + name + tpl.monthYearSepLower).includes(text)));
  if (!candidates.length) return null;

  if (EXACT_YEAR_RE.test(text)) {
    const target = Number(text);
    return (p: DateParts) => p.year === target;
  }
  const clock = EXACT_CLOCK_RE.exec(text);
  if (clock) {
    const hour = Number(clock[1]);
    const minute = Number(clock[2]);
    return (p: DateParts) => p.hour === hour && p.minute === minute;
  }
  if (numericFormat) return (p: DateParts) => formatDateFromParts(p, sep).includes(text);
  return (p: DateParts) => candidates.some(tpl => {
    if (p.year === year && p.month === month && p.day === day &&
        (tpl.todayPrefixLower + TWO[p.hour] + ":" + TWO[p.minute]).includes(text)) return true;
    const name = tpl.monthsLower[p.month - 1];
    return `${p.day}${tpl.fullDayMonthSepLower}${name}${tpl.monthYearSepLower}${p.year}${tpl.yearSuffixLower}`.includes(text);
  });
}

export function searchNotes(
  entries: readonly Note[],
  query: string,
  language: "de" | "ru",
  today: Date,
  limit: number,
  editedResult = "",
  extraMatch?: (note: Note) => boolean | undefined
): { notes: Note[]; hasMore: boolean; outside: string } {
  const text = query.trim().toLowerCase();
  if (!text) {
    return {
      notes: entries.slice(0, limit),
      hasMore: entries.length > limit,
      outside: "",
    };
  }

  const tpl = getJournalTemplate(language);
  const sep = getFormatDateSep();
  const other = getJournalTemplate(language === "de" ? "ru" : "de");
  const fallback = !tpl || !other || sep === null || text.includes("\0");
  const matchesDate = fallback ? null : dateMatcher(text, [tpl, other], today, sep);
  const cache = getEntryListCache(entries);
  const dates = matchesDate ? (cache.dates ??= new Array(entries.length)) : null;
  const words = WORD_QUERY_RE.test(text) && /\s/.test(text)
    ? text.split(/\s+/).sort((a, b) => b.length - a.length)
    : null;

  const notes: Note[] = [];
  let outside = "";
  for (let i = 0; i < entries.length; i++) {
    const note = entries[i];
    let matched: boolean;
    const enhanced = extraMatch?.(note);
    if (enhanced !== undefined) {
      matched = enhanced;
    } else if (fallback) {
      matched = matchesNote(note, text, journalDate(note.createdAt, language, today));
    } else {
      const content = cache.texts[i] ??= getNoteSearchText(note);
      matched = words ? words.every(word => content.includes(word)) : content.includes(text);
      if (!matched && dates && matchesDate) {
        const parts = dates[i] ??= getNoteDateParts(note);
        matched = !Number.isNaN(parts.ms) && matchesDate(parts);
      }
    }
    if (!matched && note.id !== editedResult) continue;
    // One extra hit is enough for pagination. Keep edited rows in place.
    if (notes.length === limit) return { notes, hasMore: true, outside };
    if (!matched) outside = note.id;
    notes.push(note);
  }
  return { notes, hasMore: false, outside };
}
