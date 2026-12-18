"use client";
import { useAuth } from "@clerk/react";
import { useState, useEffect } from "react";

export function Notifications({
  ru,
  publicKey,
}: {
  ru: boolean;
  publicKey?: string;
}) {
  const { getToken, userId } = useAuth();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [existing, setExisting] = useState(false);
  const unsupported = ru
    ? "Откройте установленное приложение в браузере с поддержкой Web Push."
    : "Öffne die installierte App in einem Browser mit Web-Push-Unterstützung.";
  useEffect(() => {
    navigator.serviceWorker
      ?.getRegistration("/zucht/")
      .then((r) => r?.pushManager?.getSubscription())
      .then((s) => setExisting(!!s))
      .catch(() => setStatus(unsupported));
  }, [unsupported]);

  async function change(enable: boolean) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      if (
        !("serviceWorker" in navigator) ||
        !("Notification" in window) ||
        !("PushManager" in window)
      )
        throw Error(unsupported);
      if (
        enable &&
        Notification.permission !== "granted" &&
        (await Notification.requestPermission()) !== "granted"
      )
        throw Error(
          ru ? "Уведомления не разрешены." : "Mitteilungen sind nicht erlaubt.",
        );
      const reg = await navigator.serviceWorker.getRegistration("/zucht/");
      if (!reg || new URL(reg.scope).pathname !== "/zucht/")
        throw Error(unsupported);
      let sub = await reg.pushManager.getSubscription();
      if (enable && !sub) {
        if (!publicKey) throw Error(unsupported);
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        });
      }
      if (!sub) {
        setExisting(false);
        return;
      }
      setExisting(true);
      const token = await getToken();
      if (!token || !userId)
        throw Error(ru ? "Войдите снова." : "Bitte erneut anmelden.");
      const res = await fetch("/api/web/zucht/push", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "x-medova-user": userId,
        },
        body: JSON.stringify(
          enable
            ? {
                action: "subscribe",
                subscription: sub.toJSON(),
                lang: ru ? "ru" : "de",
              }
            : { action: "unsubscribe", endpoint: sub.endpoint },
        ),
      });
      if (!res.ok)
        throw Error(
          res.status === 409
            ? ru
              ? "Это устройство связано с другим аккаунтом."
              : "Dieses Gerät gehört zu einem anderen Konto."
            : ru
              ? "Отправка не подтверждена. Проверьте подключение и повторите."
              : "Versand nicht bestätigt. Bitte Verbindung prüfen und erneut versuchen.",
        );
      if (!enable) {
        await sub.unsubscribe();
        setExisting(false);
      }
      setStatus(
        enable
          ? ru
            ? "Пробное уведомление отправлено. Проверьте получение."
            : "Test an den Push-Dienst übergeben. Bitte Empfang prüfen."
          : ru
            ? "Уведомления отключены."
            : "Mitteilungen deaktiviert.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error && !(error instanceof DOMException)
          ? error.message
          : unsupported,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article>
      <h2>{ru ? "Уведомления" : "Push-Erinnerungen"}</h2>
      <p>
        {ru
          ? "Один раз утром, даже если приложение закрыто. Учитываются только задачи из последней синхронизации, включая завтрашние. После изменений синхронизируйте данные."
          : "Einmal morgens, auch bei geschlossener App. Grundlage sind offene Aufgaben bis morgen im letzten Kontostand. Nach Änderungen bitte erneut abgleichen."}
      </p>
      {publicKey ? (
        <button
          className="primary honey"
          disabled={busy}
          onClick={() => change(true)}
        >
          {ru ? "Включить и проверить" : "Aktivieren und testen"}
        </button>
      ) : (
        <p>
          {ru
            ? "На сервере пока не настроено."
            : "Auf diesem Server noch nicht eingerichtet."}
        </p>
      )}
      {existing && (
        <button
          className="secondary"
          disabled={busy}
          onClick={() => change(false)}
        >
          {ru ? "Отключить на устройстве" : "Auf diesem Gerät ausschalten"}
        </button>
      )}
      <p role="status">{status}</p>
    </article>
  );
}
