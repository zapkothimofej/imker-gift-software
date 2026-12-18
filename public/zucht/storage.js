import { ru } from "./language.js";
// Lokaler Speicher für Imker Zucht. Eigener Schlüssel, keine Abhängigkeiten.
const KEY = "imker-zucht:state:v1";

const fail = (code, message) => Object.assign(new Error(message), { code });
const isObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const isRevision = (n) => Number.isSafeInteger(n) && n >= 0;

function storage() {
  try {
    const s = globalThis.localStorage;
    if (s) return s;
  } catch {}
  throw fail("unavailable", "localStorage ist nicht verfügbar");
}

function read(s) {
  const raw = s.getItem(KEY);
  if (raw === null) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = undefined;
  }
  if (
    !isObject(parsed) ||
    !isRevision(parsed.revision) ||
    parsed.revision < 1 ||
    !isObject(parsed.data)
  ) {
    throw fail(
      "corrupt",
      ru
        ? "Сохранённые данные повреждены"
        : "Gespeicherter Zustand ist beschädigt",
    );
  }
  return { revision: parsed.revision, data: parsed.data };
}

export function loadState() {
  return read(storage());
}

export function saveState(data, expectedRevision) {
  if (!isObject(data))
    throw fail(
      "invalid",
      ru ? "Ожидается объект JSON" : "data muss ein JSON-Objekt sein",
    );
  if (!isRevision(expectedRevision))
    throw fail("invalid", "expectedRevision muss eine ganze Zahl >= 0 sein");
  const json = JSON.stringify(data); // wirft bei zyklischen Strukturen oder BigInt
  const s = storage();
  const current = read(s)?.revision ?? 0;
  if (current !== expectedRevision) {
    throw fail(
      "conflict",
      `${ru ? "Устаревшая версия, ожидалась " : "Veralteter Stand: erwartet "}${expectedRevision}${ru ? ", сохранена " : ", gespeichert "}${current}`,
    );
  }
  const revision = current + 1;
  try {
    s.setItem(KEY, `{"revision":${revision},"data":${json}}`);
  } catch (cause) {
    throw Object.assign(
      fail(
        "write-failed",
        ru ? "Не удалось сохранить" : "Speichern fehlgeschlagen",
      ),
      {
        cause,
      },
    );
  }
  return revision;
}
