import { copyGuestPhotos } from "../lib/web-photos";
import { useEffect, useRef, useState } from "react";
import { claimGuest, legacyOrigin, transferFlag } from "../lib/guest-import";
import { STORAGE_KEY, parseState, type StoredState } from "../lib/hive-state";
import type { HiveManager } from "../hooks/use-hive-manager";
import { copyIntoManager } from "../lib/web-sync";
import { Sheet } from "./sheet";

export function GuestImport({ manager }: { manager: HiveManager }) {
  const { account, phase, locale: { t } } = manager;
  function clearTransfer() {
    try { sessionStorage.removeItem(transferFlag); } catch { /* No transfer marker available. */ }
  }
  const [step, setStep] = useState<"local" | "legacy" | "manual" | "done">("local");
  const [candidate, setCandidate] = useState<StoredState>();
  const [problem, setProblem] = useState(false);
  const [popup, setPopup] = useState<Window | null>(null);
  function openLegacy() {
    setProblem(false);
    const peer = window.open(legacyOrigin + "/app/transfer", "_blank");
    if (peer) {
      setStep("manual");
      setPopup(peer);
    } else setProblem(true);
  }
  useEffect(() => {
    window.addEventListener("medova-import-legacy", openLegacy);
    return () => window.removeEventListener("medova-import-legacy", openLegacy);
  }, []);
  // A focus refresh can run while the old window is sending its reply.
  // Wait for the first successful fetch, then keep the listener mounted.
  const [connected, setConnected] = useState(false);
  useEffect(() => { if (phase === "synced") setConnected(true); }, [phase]);
  const current = useRef(manager);
  useEffect(() => { current.current = manager; });
  const userId = account?.userId;

  useEffect(() => {
    if (!userId || !connected || candidate || step === "done") return;
    let active = true;
    const finish = () => {
      if (step === "local") {
        let legacy = false;
        try { legacy = !!sessionStorage.getItem(transferFlag); } catch {}
        setStep(legacy ? "legacy" : "done");
      } else {
        clearTransfer();
        setStep("done");
      }
    };
    const fail = () => {
      if (!active) return;
      setProblem(true);
      setStep("done");
    };
    const accept = async (source: StoredState | null, trusted: boolean) => {
      if (!active) return;
      if (source) {
        const sameAccount = await claimGuest(userId);
        if (!active) return;
        if (!trusted || !sameAccount) {
          setCandidate(source);
          return;
        }
        if (step === "local") await copyGuestPhotos(userId, source.notes);
        if (!active) return;
        if (!copyIntoManager(current.current, source)) return fail();
      }
      finish();
    };
    if (step === "local") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        void accept(raw ? parseState(raw) : null, true).catch(fail);
      } catch { fail(); }
      return () => { active = false; };
    }
    const peer = step === "legacy" ? window.opener : popup;
    if (!peer || peer.closed) {
      if (step === "legacy") setStep("manual");
      return;
    }
    const ask = () => peer.postMessage({ type: "medova-request", userId }, legacyOrigin);
    const timeout = setTimeout(() => { if (active) { setPopup(null); setStep("manual"); } }, 8000);
    const receive = (event: MessageEvent) => {
      if (event.origin !== legacyOrigin || event.source !== peer) return;
      if (event.data?.type === "medova-ready") return ask();
      if (event.data?.type !== "medova-guest" || event.data.userId !== userId) return;
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
      try {
        if (event.data.failed || !event.data.data) return fail();
        void accept(parseState(JSON.stringify(event.data.data)), event.data.trusted === true).catch(fail);
      } catch { fail(); }
    };
    window.addEventListener("message", receive);
    if (step === "legacy") ask();
    return () => {
      active = false;
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
    };
  }, [userId, connected, step, popup, candidate]);

  if (!account) return null;
  function dismiss() {
    setCandidate(undefined);
    setStep("done");
    clearTransfer();
  }
  if (candidate) return <Sheet t={t} close={dismiss} title={t("Другой аккаунт", "Anderes Konto")}>
    <p style={{overflowWrap:"anywhere"}}>{t("Скопировать локальный журнал в", "Lokales Journal kopieren nach")} {account.email}?</p>
    <p>{t("Ульи", "Völker")} ({candidate.hives.length}) · {t("Записи", "Einträge")} ({candidate.notes.length})</p>
    <button className="primary honey" onClick={async () => {
      try {
        if (step === "local" && userId) await copyGuestPhotos(userId, candidate.notes);
        if (!copyIntoManager(current.current, candidate)) setProblem(true);
      } catch { setProblem(true); }
      dismiss();
    }}>{t("Скопировать один раз", "Einmalig kopieren")}</button>
    <button className="secondary" onClick={dismiss}>{t("Не копировать", "Nicht kopieren")}</button>
  </Sheet>;
  if (problem) return <p role="alert">{t("Не удалось скопировать журнал. Оригинал сохранён.", "Übernahme fehlgeschlagen. Das Original bleibt erhalten. Unter „Völker → Einstellungen“ kannst du die Sicherungsdatei auswählen.")}</p>;
  if (step === "manual" && !popup) return <button className="primary honey" onClick={openLegacy}>{t("Перенести журнал со старого адреса", "Journal vom bisherigen Weblink übernehmen")}</button>;
  return null;
}
