"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { cloudOrigin, legacyOrigin, serveGuest } from "../lib/guest-import";
import { STORAGE_KEY } from "../lib/hive-state";
import type { Language } from "../hooks/use-language";

export function LoginLink({ className, children, newTab, language }: {
  className: string; children: ReactNode; newTab?: boolean; language?: Language;
}) {
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  const russian = language === "ru";
  return <a className={className} href={russian ? "/app/cloud?lang=ru" : "/app/cloud"} target={newTab ? "_blank" : undefined}
    rel="noopener" onClick={(event) => {
      if (location.origin !== legacyOrigin || event.metaKey || event.ctrlKey || event.shiftKey) return;
      try {
        if (!localStorage.getItem(STORAGE_KEY)) return;
        const peer = window.open(cloudOrigin + "/app/cloud?legacy=1" + (russian ? "&lang=ru" : ""), "_blank");
        if (!peer) return;
        event.preventDefault();
        stop.current();
        stop.current = serveGuest(peer, false);
      } catch { /* The regular link still works with blocked storage. */ }
    }}>{children}</a>;
}
