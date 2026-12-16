import { sessionToken } from "./session-token";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Alert, AppState, Platform, Text, View } from "react-native";
import storage from "expo-sqlite/kv-store";
import {
  initialState,
  parseState,
  STORAGE_KEY,
  type StoredState,
} from "../../app/lib/hive-state";
import {
  journal,
  mergeJournal,
  hiveEntries,
  hiveName,
  hiveLists,
  hasAdditions,
  receiveJournal,
  JournalConflict,
} from "../../app/lib/journal-sync";

type State = StoredState & {
  selected: string;
  german: boolean;
  revision: number;
  dirty: boolean;
  lastSync?: number;
};
type Phase =
  | "local"
  | "waiting"
  | "syncing"
  | "refreshing"
  | "synced"
  | "error"
  | "conflict"
  | "auth"
  | "large";
type Patch = Partial<Pick<State, "selected" | "german" | "hives" | "notes">>;
type Cloud = {
  removing: { current: boolean };
  accountId: string;
  getToken: () => Promise<string | null>;
};
function load(key: string, german: boolean): State | null {
  try {
    const raw = storage.getItemSync(key);
    const data = (
      raw === null ? initialState : parseState(raw)
    ) as StoredState & Partial<State>;
    return {
      ...data,
      ...journal(data),
      selected:
        data.hives.find((h) => h.id === data.selected)?.id ?? data.hives[0].id,
      german: data.german ?? german,
      revision: data.revision ?? 0,
      dirty: data.dirty ?? raw !== null,
    };
  } catch {
    return null;
  }
}
const Context = createContext<{
  data: State;
  save: (patch: Patch) => boolean;
  phase: Phase;
  sync: () => void;
  refresh: () => void;
} | null>(null);
const server =
  process.env.EXPO_PUBLIC_API_URL || "https://imker-gift-software.vercel.app";
export function Provider({
  children,
  storageKey = STORAGE_KEY,
  german = false,
  cloud,
}: {
  children: ReactNode;
  storageKey?: string;
  german?: boolean;
  cloud?: Cloud;
}) {
  const [data, setData] = useState(() => load(storageKey, german));
  const latest = useRef(data);
  const [phase, setPhase] = useState<Phase>(cloud ? "waiting" : "local");
  const run = useRef<() => void>(() => {});
  const commit = useCallback(
    (value: State) => {
      storage.setItemSync(storageKey, JSON.stringify(value));
      latest.current = value;
      setData(value);
    },
    [storageKey],
  );
  const accountId = cloud?.accountId,
    getToken = cloud?.getToken,
    removing = cloud?.removing;
  useEffect(() => {
    if (!accountId || !getToken) return;
    const tokenForSync = getToken;
    let refreshed = false;
    let active = true,
      running = false,
      queued = false;
    const controller = new AbortController();
    async function sync() {
      if (!active || AppState.currentState === "background") return;
      if (running) {
        queued = true;
        return;
      }
      const sent = latest.current;
      if (!sent) return;
      running = true;
      if (sent.dirty || !sent.lastSync)
        setPhase((p) => (p === "refreshing" ? p : "syncing"));
      const request = new AbortController();
      const cancel = () => request.abort();
      controller.signal.addEventListener("abort", cancel);
      const timeout = setTimeout(cancel, 15000);
      try {
        const token = await sessionToken(tokenForSync);
        if (!active) return;
        if (!token) {
          setPhase("auth");
          return;
        }
        const response = await fetch(server + "/api/beta/journal", {
          method: "POST",
          signal: request.signal,
          headers: {
            "Content-Type": "application/json",
            "X-Journal-Sites": "1",
            Authorization: "Bearer " + token,
            "x-beta-platform": Platform.OS,
          },
          body: JSON.stringify({
            accountId,
            // Older versions cached immutable originals without change history.
            revision: refreshed ? sent.revision : 0,
            journal: sent.dirty ? journal(sent) : undefined,
          }),
        });
        if (!active) return;
        if (!response.ok) {
          setPhase(
            response.status === 409
              ? "conflict"
              : response.status === 413
                ? "large"
                : [401, 403].includes(response.status)
                  ? "auth"
                  : "error",
          );
          return;
        }
        const result = await response.json();
        const current = latest.current;
        if (!active || !current || removing?.current) return;
        if (!Number.isSafeInteger(result.revision) || result.revision < 0)
          throw new Error();
        if (result.revision < sent.revision) throw new JournalConflict();
        if (!result.journal) {
          if (!result.revision) {
            if (!sent.dirty) {
              commit({ ...current, dirty: true });
              queued = true;
              return;
            }
            throw new Error();
          }
          if (sent.dirty || result.revision !== sent.revision)
            throw new Error();
        }
        // A save can happen while the response is in flight. Merge into the newest
        // local snapshot and acknowledge only records present in the response.
        const merged = result.journal
          ? receiveJournal(result.journal, current)
          : current;
        const dirty = result.journal
          ? hasAdditions(merged, result.journal)
          : current.dirty;
        if (result.journal || !current.lastSync)
          commit({
            ...current,
            ...merged,
            selected: merged.hives.some((h) => h.id === current.selected)
              ? current.selected
              : merged.hives[0].id,
            revision: result.revision,
            dirty,
            lastSync: Date.now(),
          });
        refreshed = true;
        setPhase(dirty ? "waiting" : "synced");
        if (dirty) queued = true;
      } catch (error) {
        if (active)
          setPhase(error instanceof JournalConflict ? "conflict" : "error");
      } finally {
        clearTimeout(timeout);
        controller.signal.removeEventListener("abort", cancel);
        running = false;
        if (active && queued) {
          queued = false;
          void sync();
        }
      }
    }
    run.current = () => {
      if (AppState.currentState !== "background") setPhase("syncing");
      void sync();
    };
    void sync();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void sync();
    });
    const timer = setInterval(sync, 60000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      subscription.remove();
      run.current = () => {};
    };
  }, [accountId, getToken, commit, removing]);
  if (!data)
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24 }}>
        <Text>
          Не удалось прочитать данные. Данные не изменены.{"\n"}Lesefehler. Die
          Daten blieben unverändert.
        </Text>
      </View>
    );
  function save(patch: Patch) {
    const current = latest.current;
    if (!current || removing?.current) return false;
    try {
      const changes = !!(patch.notes || patch.hives);
      const updated = { ...current, ...patch };
      if (changes) {
        Object.assign(updated, mergeJournal(current, updated));
        updated.dirty = true;
      }
      commit(updated);
      if (changes && accountId) {
        setPhase("waiting");
        run.current();
      }
      return true;
    } catch {
      Alert.alert(
        current.german
          ? "Speichern fehlgeschlagen. Bitte Speicherplatz prüfen."
          : "Не удалось сохранить. Проверьте свободное место.",
      );
      return false;
    }
  }
  return (
    <Context.Provider
      value={{
        data,
        save,
        phase,
        sync: () => run.current(),
        refresh: () => {
          run.current();
          setPhase("refreshing");
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useApiary() {
  const { data, save, phase, sync, refresh } = useContext(Context)!;
  // Separate colonies with the same name can be added independently offline.
  const { visible } = useMemo(() => hiveLists(data.hives), [data.hives]);
  const names = new Map<string, number>();
  for (const h of visible) {
    const key = hiveName(h).toLowerCase();
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  const displayName = (h: State["hives"][number]) =>
    (names.get(hiveName(h).toLowerCase()) ?? 0) > 1
      ? hiveName(h) + " · " + h.id.slice(-5)
      : hiveName(h);
  const hive = visible.find((h) => h.id === data.selected) ?? visible[0];
  const { active: notes, trash } = useMemo(
    () => hiveEntries(data.notes, hive.id),
    [data.notes, hive.id],
  );
  const t = (ru: string, de: string) => (data.german ? de : ru);
  return {
    data: { ...data, hives: visible, selected: hive.id },
    save,
    hive,
    displayName,
    t,
    phase: phase === "refreshing" ? "syncing" : phase,
    refreshing: phase === "refreshing",
    refresh,
    sync,
    notes,
    trash,
  };
}
