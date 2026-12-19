import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Translate } from "../hooks/use-language";
import { Sheet } from "./sheet";

type Props = { t: Translate; disabled?: boolean } & (
  | { text: string; children?: never }
  | { text: [string, string]; children: (translations: string[]) => ReactNode }
);

export function Translation({ text, t, disabled, children }: Props) {
  const fields = typeof text === "string" ? [text] : text;
  const textKey = typeof text === "string" ? text : text[0] + "\0" + text[1];
  const russian = fields.map(field => /[а-яё]/i.test(field));
  const [prevKey, setPrevKey] = useState(textKey);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<string[]>();
  const [visible, setVisible] = useState(false);
  const request = useRef<AbortController | null>(null);
  if (prevKey !== textKey) {
    setPrevKey(textKey);
    if (confirm) setConfirm(false);
    if (pending) setPending(false);
    if (error) setError("");
    if (result !== undefined) setResult(undefined);
    if (visible) setVisible(false);
  }
  // A text change cancels the request. Only the current request may set a result or an error.
  useEffect(() => () => { request.current?.abort(); request.current = null; }, [textKey]);
  if (!russian.some(Boolean)) return children?.([]) ?? null;

  async function translate() {
    setConfirm(false);
    setPending(true);
    setError("");
    const controller = new AbortController();
    request.current = controller;
    try {
      // The endpoint accepts one field. Keep the indexes even for mixed-language notes.
      const translations = await Promise.all(fields.map(async (field, index) => {
        if (!russian[index]) return "";
        const response = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: field }),
          signal: controller.signal
        });
        if (!response.ok) throw response.status;
        const { translation } = await response.json();
        return translation as string;
      }));
      if (request.current !== controller) return;
      setResult(translations);
      setVisible(true);
    } catch (status) {
      if (request.current !== controller) return;
      controller.abort();
      setError(status === 429
        ? t("Повторите через минуту.", "Bitte in einer Minute erneut versuchen.")
        : t("Перевод недоступен. Попробуйте ещё раз.", "Übersetzung nicht verfügbar. Bitte erneut versuchen.")
      );
    } finally {
      if (request.current === controller) setPending(false);
    }
  }

  const controls = (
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
          {fields.some((field, index) => russian[index] && field.length > 8000) ? (
            <p>{t("Максимум 8000 символов.", "Maximal 8.000 Zeichen pro Feld.")}</p>
          ) : (
            <>
              <p>
                {children ? t(
                  "Только поля этой записи с русским текстом будут отправлены в OpenAI через Vercel AI Gateway. Оригинал сохранится без изменений.",
                  "Nur die Felder dieses Eintrags mit russischem Text werden über Vercel AI Gateway an OpenAI gesendet. Das Original bleibt unverändert."
                ) : t(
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
      {!children && visible && (
        <p role="status" lang="de">
          {result?.[0]}
        </p>
      )}
    </div>
  );
  return children ? <>{children(visible && result ? result : [])}{controls}</> : controls;
}
