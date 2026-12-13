export type Note = {
  id: string;
  hiveId: string;
  done: string;
  next: string;
  createdAt: string;
};

export type Hive = {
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
