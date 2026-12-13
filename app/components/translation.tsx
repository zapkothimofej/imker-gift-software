import { useEffect, useRef, useState } from "react";
import type { Translate } from "../hooks/use-language";
import { Sheet } from "./sheet";

export function Translation({ text, t, disabled }: { text: string; t: Translate; disabled?: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [visible, setVisible] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  if (!/[а-яё]/i.test(text)) return null;

  async function translate() {
    setConfirm(false);
    setPending(true);
    setError("");
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal
      });
      if (response.status === 429) {
        setError(t("Повторите через минуту.", "Bitte in einer Minute erneut versuchen."));
        return;
      }
      if (!response.ok) throw new Error();
      const { translation } = await response.json();
      setResult(translation);
      setVisible(true);
    } catch {
      setError(
        t("Перевод недоступен. Попробуйте ещё раз.", "Übersetzung nicht verfügbar. Bitte erneut versuchen.")
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="translation">
      <button
        disabled={pending || disabled}
        onClick={() => (result ? setVisible(!visible) : setConfirm(true))}
      >
        {pending
          ? t("Перевод…", "Übersetze…")
          : visible
            ? t("Скрыть перевод", "Übersetzung ausblenden")
            : t("На немецкий", "Auf Deutsch übersetzen")}
      </button>
      {confirm && (
        <Sheet
          t={t}
          close={() => setConfirm(false)}
          title={t("Перевести на немецкий?", "Ins Deutsche übersetzen?")}
        >
          {text.length > 8000 ? (
            <p>{t("Максимум 8000 символов.", "Maximal 8.000 Zeichen pro Feld.")}</p>
          ) : (
            <>
              <p>
                {t(
                  "Только этот текст будет отправлен в OpenAI через Vercel AI Gateway. Оригинал сохранится без изменений.",
                  "Nur dieser Text wird über Vercel AI Gateway an OpenAI gesendet. Das Original bleibt unverändert."
                )}
              </p>
              <button className="primary honey" onClick={translate}>
                {t("Перевести", "Übersetzen")}
              </button>
            </>
          )}
        </Sheet>
      )}
      {error && <p role="alert">{error}</p>}
      {visible && (
        <p role="status" lang="de">
          {result}
        </p>
      )}
    </div>
  );
}
