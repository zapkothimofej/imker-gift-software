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
  const [data, setData] = useState<StoredState>(() => account
    ? { hives: [initialState.hives[0]], notes: [] }
    : initialState);
  const [ready, setReady] = useState(!account);
  const [readFailed, setReadFailed] = useState(false);
  const [phase, setPhase] = useState<SyncPhase>("loading");
  const [attempt, retry] = useState(0);
  const key = account ? "medova-cloud-v1:" + account.userId : STORAGE_KEY;
  const raw = useRef<string | null>(null);
  const revision = useRef(0);
  const pending = useRef(false);
  const refreshed = useRef(false);
  const lastSync = useRef(0);
  const init = useRef(false);
  const sync = useCallback(() => retry(n => n + 1), []);

  // The journal is keyed by user ID. Never reset in-memory data just because
  // the authentication provider refreshed its token or changed a callback.
  useLayoutEffect(() => {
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
      setReady(key === STORAGE_KEY || raw.current !== null);
    } catch {
      init.current = false;
      setReadFailed(true);
      setReady(false);
    }
  }, [key]);

  useEffect(() => {
    if (!account || readFailed) return;
    const wake = () => {
      if (!document.hidden && Date.now() - lastSync.current > 5000) sync();
    };
    const offline = () => setPhase("offline");
    const timer = setInterval(wake, 60000);
    window.addEventListener("online", sync);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", offline);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [account, readFailed, sync]);

  useEffect(() => {
    if (!account || !init.current) return;
    if (!navigator.onLine) { setPhase("offline"); return; }
    const controller = new AbortController();
    const run = async () => {
      const sent = raw.current;
      if (localStorage.getItem(key) !== sent) return setPhase("changed");
      const upload = pending.current && sent ? journal(JSON.parse(sent)) : undefined;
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
      if (result.journal) {
        const remote = journal(result.journal);
        // Reject incomplete server responses even if the revision increases.
        const merged = sent ? mergeJournal(remote, JSON.parse(sent)) : remote;
        if (hasAdditions(merged, remote)) throw new JournalConflict();
        const serialized = JSON.stringify({ ...merged, revision: result.revision, pending: false });
        if (serialized !== sent) {
          localStorage.setItem(key, serialized);
          setData(merged);
        }
        raw.current = serialized;
        revision.current = result.revision;
        pending.current = false;
      }
      setReady(true);
      refreshed.current = true;
      lastSync.current = Date.now();
      if (raw.current) await syncPhotos(account, JSON.parse(raw.current).notes, controller.signal);
      if (!controller.signal.aborted) setPhase("synced");
    };
    // Coalesce rapid local writes and React's development mount probe.
    const timer = setTimeout(() => {
      run().catch(error => {
        if (controller.signal.aborted) return;
        const next = phaseFor(error);
        if (next === "access") {
          // A denied session stays locked during retries, including offline
          // transitions. Only the next verified response can reopen it.
          refreshed.current = false;
          setReady(false);
        }
        setPhase(next);
      });
    }, pending.current ? 180 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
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
