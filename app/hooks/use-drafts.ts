import { useLayoutEffect, useState } from "react";
import type { Hive } from "../lib/hive-state";

export type Draft = { done: string; next: string };
type Drafts = Record<string, Draft>;

function read(key: string): Drafts {
  if (typeof window === "undefined") return {};
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || "{}") as Drafts;
    return Object.fromEntries(Object.entries(saved).filter(([, draft]) =>
      typeof draft?.done === "string" && typeof draft?.next === "string"));
  } catch {
    return {};
  }
}

// A tab keeps drafts across a reload, never across accounts. They are separate
// from backups and the synchronised journal until the user explicitly saves.
export function useDrafts(userId: string | undefined, ready: boolean, hives: Hive[]) {
  const key = "imker-drafts:" + (userId ?? "local");
  const [drafts, setDrafts] = useState<Drafts>(() => read(key));
  const [unavailable, setUnavailable] = useState(false);

  useLayoutEffect(() => {
    if (!ready) return;
    const store = () => {
      try {
        const entries = Object.entries(drafts).filter(([id, draft]) =>
          (draft.done || draft.next) && hives.some(h => h.id === id));
        if (entries.length) sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)));
        else sessionStorage.removeItem(key);
        setUnavailable(false);
      } catch {
        if (Object.values(drafts).some(d => d.done || d.next)) setUnavailable(true);
      }
    };
    const hidden = () => { if (document.hidden) store(); };
    const timer = setTimeout(store, 240);
    window.addEventListener("pagehide", store);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", store);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [drafts, hives, key, ready]);

  return { drafts, setDrafts, unavailable };
}
