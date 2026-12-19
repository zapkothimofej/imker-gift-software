"use client";
import { useAuth } from "@clerk/react";
import { useEffect, useRef, useState } from "react";
import { validate } from "../../../public/zucht/model.js";

type Member = { id: string; email: string; mine: boolean };
export function Team({ ru, owner }: { ru: boolean; owner: string }) {
  const { getToken } = useAuth();
  const [rows, setRows] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const windows = useRef(new Set<Window>());
  useEffect(
    () => () => {
      for (const tab of windows.current)
        if (!tab.closed)
          tab.postMessage({ kind: "team-disconnect" }, location.origin);
      windows.current.clear();
    },
    [],
  );
  const t = (de: string, r: string) => (ru ? r : de);
  async function call(body: object) {
    const token = await getToken();
    if (!token) throw Error();
    const res = await fetch("/api/web/zucht/team", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        "x-medova-user": owner,
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw Error(String(res.status));
    return res.json();
  }
  async function refresh(action?: object) {
    setBusy(true);
    setStatus("");
    try {
      if (action) await call(action);
      setRows(await call({ action: "list" }));
      if (action) setEmail("");
    } catch (error) {
      setStatus(
        error instanceof Error && error.message === "400"
          ? t(
              "Aktives Konto und bestehende Freigaben prüfen.",
              "Проверьте аккаунт и доступ.",
            )
          : t("Team derzeit nicht verfügbar.", "Команда недоступна."),
      );
    } finally {
      setBusy(false);
    }
  }
  function openTeam(member: Member) {
    const tab = window.open("/zucht/index.html?team=1", "_blank");
    if (!tab) {
      setStatus(t("Bitte Pop-ups zulassen.", "Разрешите всплывающие окна."));
      return;
    }
    windows.current.add(tab);
    const port = new MessageChannel();
    let revision = 0;
    const init = async (event: MessageEvent) => {
      if (
        event.origin !== location.origin ||
        event.source !== tab ||
        event.data?.kind !== "team-ready"
      )
        return;
      window.removeEventListener("message", init);
      try {
        const state = await call({ action: "read", id: member.id });
        validate(state.data);
        if (!windows.current.has(tab)) return;
        revision = state.revision;
        tab.postMessage(
          { kind: "team-state", data: state.data, email: member.email },
          location.origin,
          [port.port2],
        );
      } catch {
        tab.close();
        setStatus(
          t(
            "Freigabe prüfen. Der Betrieb muss zuerst seinen Stand hochladen.",
            "Проверьте доступ и загрузку данных.",
          ),
        );
      }
    };
    port.port1.onmessage = async (e) => {
      if (!windows.current.has(tab) || tab.closed) return;
      try {
        validate(e.data);
        const saved = await call({
          action: "write",
          id: member.id,
          revision,
          data: e.data,
        });
        revision = saved.revision;
        port.port1.postMessage({ ok: true });
      } catch (err) {
        port.port1.postMessage({
          ok: false,
          conflict: err instanceof Error && err.message === "409",
        });
      }
    };
    window.addEventListener("message", init);
    setTimeout(() => window.removeEventListener("message", init), 30000);
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void refresh();
      }}
    >
      <summary>{t("Mitarbeiter und Freigaben", "Сотрудники и доступ")}</summary>
      <p>
        {t(
          "Freigaben erlauben Lesen und Bearbeiten des gesamten Zuchtkontos, einschließlich Kunden und Umsatz. Das Logbuch bleibt privat.",
          "Участники видят и меняют все данные разведения, включая клиентов и выручку. Дневник остаётся закрытым.",
        )}
      </p>
      <label>
        {t("E-Mail des bestehenden Kontos", "Почта аккаунта")}
        <input
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <button
        className="secondary"
        disabled={busy || !email.trim()}
        onClick={() => {
          if (
            confirm(
              t(
                "Gesamten Zuchtstand zum Bearbeiten freigeben für ",
                "Дать полный доступ для ",
              ) +
                email.trim() +
                "?",
            )
          )
            void refresh({ action: "grant", email });
        }}
      >
        {t("Zugriff geben", "Дать доступ")}
      </button>
      {rows.map((m) => (
        <button
          key={m.id + String(m.mine)}
          disabled={busy}
          className="secondary"
          onClick={() => {
            if (!m.mine) return openTeam(m);
            if (confirm(t("Zugriff entziehen?", "Отозвать доступ?")))
              void refresh({ action: "revoke", id: m.id });
          }}
        >
          {m.email} ·{" "}
          {m.mine ? t("Entziehen", "Отозвать") : t("Öffnen", "Открыть")}
        </button>
      ))}
      <p role="status">{status}</p>
    </details>
  );
}
