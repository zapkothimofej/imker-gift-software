import { offlineIdentity, offlineKey, forgetOffline, pendingSignOut } from "../lib/offline-account";
import { syncPhotos } from "../lib/web-photos";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { initialState, parseState, STORAGE_KEY, type StoredState } from "../lib/hive-state";
import { hasAdditions, InvalidJournal, journal, JournalConflict, mergeJournal } from "../lib/journal-sync";
import { requestJournal, type SyncPhase, type WebAccount } from "../lib/web-sync";

function phaseFor(error: unknown): SyncPhase {
  const message = error instanceof Error ? error.message : "";
  if (message === "401" || message === "403") return "access";
  if (message === "409" || error instanceof JournalConflict || error instanceof InvalidJournal) return "conflict";
  if (message === "413") return "large";
  if (error instanceof DOMException && error.name === "QuotaExceededError") return "storage";
  return navigator.onLine ? "failed" : "offline";
}

export function useJournalSync(account?: WebAccount) {
  const key = account ? "medova-cloud-v1:" + account.userId : STORAGE_KEY;
  const [boot] = useState(() => {
    if (!account || typeof window === "undefined") {
      return {
        data: account ? { hives: [initialState.hives[0]], notes: [] } : initialState,
        ready: !account,
        readFailed: false,
        raw: null as string | null,
        revision: 0,
        pending: false,
        init: false,
        loaded: false,
      };
    }
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null) {
        const saved = parseState(stored);
        const meta = saved as StoredState & { revision: number; pending: boolean };
        if (!Number.isSafeInteger(meta.revision) || meta.revision < 0 ||
            typeof meta.pending !== "boolean") throw new Error("metadata");
        return {
          data: journal(saved),
          ready: offlineIdentity()?.userId === account.userId,
          readFailed: false,
          raw: stored,
          revision: meta.revision,
          pending: meta.pending,
          init: true,
          loaded: true,
        };
      }
      return {
        data: { hives: [initialState.hives[0]], notes: [] },
        ready: false,
        readFailed: false,
        raw: null as string | null,
        revision: 0,
        pending: false,
        init: true,
        loaded: true,
      };
    } catch {
      return {
        data: { hives: [initialState.hives[0]], notes: [] },
        ready: false,
        readFailed: true,
        raw: null as string | null,
        revision: 0,
        pending: false,
        init: false,
        loaded: true,
      };
    }
  });
  const [data, setData] = useState<StoredState>(boot.data);
  const [ready, setReady] = useState(boot.ready);
  const [readFailed, setReadFailed] = useState(boot.readFailed);
  const [phase, setPhase] = useState<SyncPhase>("loading");
  const [attempt, retry] = useState(0);
  const raw = useRef<string | null>(boot.raw);
  const revision = useRef(boot.revision);
  const pending = useRef(boot.pending);
  const refreshed = useRef(false);
  const running = useRef(false);
  const lastSync = useRef(0);
  const init = useRef(boot.init);
  const loadedKey = useRef<string | null>(boot.loaded ? key : null);
  const sync = useCallback(() => retry(n => n + 1), []);

  // The journal is keyed by user ID. Never reset in-memory data just because
  // the authentication provider refreshed its token or changed a callback.
  useLayoutEffect(() => {
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    try {
      raw.current = localStorage.getItem(key);
      if (raw.current !== null) {
        const saved = parseState(raw.current);
        if (key !== STORAGE_KEY) {
          const meta = saved as StoredState & { revision: number; pending: boolean };
          if (!Number.isSafeInteger(meta.revision) || meta.revision < 0 ||
              typeof meta.pending !== "boolean") throw new Error("metadata");
          revision.current = meta.revision;
          pending.current = meta.pending;
          setData(journal(saved));
        } else setData(saved.notes.some(n => n.changes !== undefined) ||
          saved.hives.some(h => h.changes !== undefined) ? journal(saved) : saved);
      }
      init.current = true;
      setReady(key === STORAGE_KEY || (raw.current !== null && offlineIdentity()?.userId === account?.userId));
    } catch {
      init.current = false;
      setReadFailed(true);
      setReady(false);
    }
  }, [key]);

  useEffect(() => {
    if (!account || readFailed) return;
    const wake = () => {
      if (!running.current && navigator.onLine && !document.hidden && Date.now() - lastSync.current > 5000) sync();
    };
    const offline = () => setPhase("offline");
    const onStorage = (event: StorageEvent) => {
      if ((event.key === null || event.key === offlineKey) &&
          offlineIdentity()?.userId !== account.userId) {
        location.reload();
      }
    };
    window.addEventListener("storage", onStorage);
    const timer = setInterval(wake, 15000);
    window.addEventListener("online", sync);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", offline);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [account, readFailed, sync]);

  useEffect(() => {
    if (!account || !init.current) return;
    if (account.offline || !navigator.onLine) { setPhase("offline"); return; }
    const controller = new AbortController();
    const run = async () => {
      const sent = raw.current;
      if (localStorage.getItem(key) !== sent) return setPhase("changed");
      const parsedSent = sent ? (JSON.parse(sent) as StoredState) : undefined;
      const upload = pending.current && parsedSent ? journal(parsedSent) : undefined;
      // Do not blink or move the status during a routine, unchanged background read.
      if (upload || !refreshed.current) setPhase("syncing");
      lastSync.current = Date.now();
      const result = await requestJournal(account, {
        action: "sync", revision: refreshed.current ? revision.current : 0, journal: upload,
      }, controller.signal);
      if (controller.signal.aborted || sent !== raw.current) return;
      if (localStorage.getItem(key) !== sent) return setPhase("changed");
      if (!Number.isSafeInteger(result.revision) || result.revision < revision.current ||
          (!result.journal && (upload || result.revision !== revision.current))) throw new JournalConflict();
      let currentNotes = parsedSent?.notes;
      if (result.journal) {
        const remote = journal(result.journal);
        // Reject incomplete server responses even if the revision increases.
        const merged = parsedSent ? mergeJournal(remote, parsedSent) : remote;
        if (hasAdditions(merged, remote)) throw new JournalConflict();
        const serialized = JSON.stringify({ ...merged, revision: result.revision, pending: false });
        if (serialized !== sent) {
          localStorage.setItem(key, serialized);
          setData(merged);
        }
        raw.current = serialized;
        currentNotes = merged.notes;
        revision.current = result.revision;
        pending.current = false;
      }
      if (!raw.current) {
        const empty = { hives: [initialState.hives[0]], notes: [] };
        raw.current = JSON.stringify({ ...empty, revision: 0, pending: false });
        currentNotes = empty.notes;
        localStorage.setItem(key, raw.current);
      }
      if (localStorage.getItem(pendingSignOut) === account.userId) throw new Error("401");
      localStorage.setItem(offlineKey, JSON.stringify({ userId: account.userId, email: account.email }));
      setReady(true);
      refreshed.current = true;
      lastSync.current = Date.now();
      if (currentNotes) await syncPhotos(account, currentNotes, controller.signal);
      if (!controller.signal.aborted) setPhase("synced");
    };
    // Coalesce rapid local writes and React's development mount probe.
    const timer = setTimeout(() => {
      running.current = true;
      run().catch(error => {
        if (controller.signal.aborted) return;
        const next = phaseFor(error);
        if (next === "access") {
          // A denied session stays locked during retries, including offline
          // transitions. Only the next verified response can reopen it.
          forgetOffline(account.userId);
          refreshed.current = false;
          setReady(false);
        }
        setPhase(next);
      }).finally(() => {
        if (!controller.signal.aborted) running.current = false;
      });
    }, pending.current ? 180 : 0);
    return () => { clearTimeout(timer); controller.abort(); running.current = false; };
  }, [account, key, attempt]);

  // IndexedDB may finish after a background refresh. Never commit an older
  // render's notes over a newer journal returned while saving the photos.
  const snapshot = raw.current;
  function write(updated: StoredState) {
    if (!ready) return false;
    if (snapshot !== raw.current || localStorage.getItem(key) !== raw.current) {
      setPhase("changed");
      return false;
    }
    const serialized = JSON.stringify(account
      ? { ...journal(updated), revision: revision.current, pending: true }
      : updated);
    if (!account && raw.current) localStorage.setItem(key + ":previous", raw.current);
    localStorage.setItem(key, serialized);
    raw.current = serialized;
    setData(updated);
    if (account) {
      pending.current = true;
      setPhase(navigator.onLine ? "syncing" : "offline");
      sync();
    }
    return true;
  }

  return { data, ready, readFailed, phase, sync, write, original: raw.current, pending: pending.current };
}
