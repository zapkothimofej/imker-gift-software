export type NoteAction = { kind: "edit"; done: string; next: string } | { kind: "delete" | "restore" };
export type NoteChange = NoteAction & { id: string; sequence: number; at: string };

export type Note = {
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

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit"
});

export function formatDate(value: string) {
  return dateFormatter.format(new Date(value));
}

function journalFormatters(locale: string) {
  return {
    clock: new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }),
    day: new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }),
    full: new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }),
  };
}

const journalDates = { de: journalFormatters("de-DE"), ru: journalFormatters("ru-RU") };

export function journalDate(value: string, language: "de" | "ru", today: Date, withTime = false) {
  const date = new Date(value);
  const format = journalDates[language];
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

const relativeTime = {
  de: new Intl.RelativeTimeFormat("de"),
  ru: new Intl.RelativeTimeFormat("ru"),
};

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
  if (
    !Array.isArray(state?.hives) ||
    !state.hives.length ||
    !Array.isArray(state.notes) ||
    !state.hives.every((h) => valid(h?.id) && valid(h.name))
  )
    throw new Error("Invalid hives");
  const ids = new Set(state.hives.map((h) => h.id));
  if (
    ids.size !== state.hives.length ||
    !state.notes.every(
      (n) =>
        valid(n?.id) &&
        ids.has(n.hiveId) &&
        typeof n.done === "string" &&
        typeof n.next === "string" &&
        valid(n.createdAt) &&
        Number.isFinite(Date.parse(n.createdAt))
    ) ||
    new Set(state.notes.map((n) => n.id)).size !== state.notes.length
  )
    throw new Error("Invalid notes");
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
