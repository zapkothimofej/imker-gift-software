"use client";

import { useLayoutEffect, useState } from "react";
import JournalApp from "../../components/journal-app";
import { offlineIdentity, offlineKey, forgetOffline, pendingSignOut } from "../../lib/offline-account";
import type { WebAccount } from "../../lib/web-sync";

// Static, data-free entry point. Never cache a signed-in HTML response or a token.
export default function OfflineJournal() {
  const [account, setAccount] = useState<WebAccount>();
  useLayoutEffect(() => {
    const identity = offlineIdentity();
    const reconnect = () => location.replace("/app/cloud");
    const lock = () => {
      setAccount(undefined);
      location.replace("/offline.html");
    };
    if (!identity || !localStorage.getItem("medova-cloud-v1:" + identity.userId)) {
      forgetOffline();
      lock();
      return;
    }
    if (navigator.onLine) { reconnect(); return; }
    const check = () => {
      if (offlineIdentity()?.userId !== identity.userId) lock();
      else if (navigator.onLine) reconnect();
    };
    const storage = (e: StorageEvent) => { if (!e.key || e.key === offlineKey) check(); };
    setAccount({
      ...identity, offline: true,
      token: async () => null,
      signOut: async () => {
        localStorage.setItem(pendingSignOut, identity.userId);
        forgetOffline(identity.userId);
        lock();
      },
    });
    window.addEventListener("online", reconnect);
    window.addEventListener("pageshow", check);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("storage", storage);
    };
  }, []);
  return account ? <JournalApp key={account.userId} account={account} /> : null;
}
