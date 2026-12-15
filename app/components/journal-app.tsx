"use client";

import type { WebAccount } from "../lib/web-sync";
import { GuestImport } from "./guest-import";
import { AccountStatus, JournalStatus } from "./journal-status";
import { useDrafts, type Draft } from "../hooks/use-drafts";
import { MedovaIntro } from "../components/medova-intro";
import { Translation } from "../components/translation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HiveSelector } from "../components/hive-selector";
import { NoteHistory } from "../components/note-history";
import { Icon } from "../components/app-icon";
import { Sheet } from "../components/sheet";
import { liveScribe } from "../lib/live-scribe";
import { useKeyboardInset } from "../hooks/use-keyboard-inset";
import { useHiveManager } from "../hooks/use-hive-manager";
import { formatDate, type Note } from "../lib/hive-state";

const empty = { done: "", next: "" };


export default function JournalApp({ account }: { account?: WebAccount }) {
  useKeyboardInset();
  const manager = useHiveManager(account);
  const { t, speech } = manager.locale;
  const tabs = [
    ["record", t("Осмотр", "Durchsicht"), "edit"],
    ["notes", t("Журнал", "Journal"), "book"],
    ["hives", t("Пасека", "Völker"), "hive"]
  ] as const;
  const [limit, setLimit] = useState(30);
  const editTrigger = useRef<string | null>(null);
  const { hive, error, setError } = manager;
  const [view, setView] = useState<(typeof tabs)[number][0]>("record");
  const [editing, setEditing] = useState<Note>();
  const [editDraft, setEditDraft] = useState(empty);
  const { drafts, setDrafts, unavailable } = useDrafts(account?.userId, manager.ready, manager.data.hives);
  const draft = editing ? editDraft : (Object.hasOwn(drafts, hive.id) ? drafts[hive.id] : empty);
  const [targetField, setTargetField] = useState<keyof Draft>("done");
  const [discard, setDiscard] = useState(false);
  const [saved, setSaved] = useState("");
  const [recording, setRecording] = useState(false);
  const [pending, setPending] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const busy = recording || transcribing || pending;
  const [recordError, setRecordError] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const live = useRef<ReturnType<typeof liveScribe> | null>(null);
  const [preview, setPreview] = useState("");
  const [connection, setConnection] = useState<"connecting" | "live" | "fallback">("connecting");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const pendingRequest = useRef(0);
  const [query, setQuery] = useState("");
  const [editedResult, setEditedResult] = useState("");
  const recordStream = useRef<MediaStream | undefined>(undefined);
  const request = useRef<AbortController | undefined>(undefined);


  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (field && (preview || transcribing)) field.scrollTop = field.scrollHeight;
  }, [preview, transcribing]);
  const dirty = editing && (draft.done !== editing.done || draft.next !== editing.next);
  const entry = view === "record" || !!editing;
  const returnTo = useRef(0);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return () => {
      pendingRequest.current++;
      request.current?.abort();
      recordStream.current?.getTracks().forEach(track => track.stop());
      live.current?.cancel();
      live.current = null;
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.onstop = recorder.onerror = null;
        mediaRecorderRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  useEffect(() => {
    // Losing access while the microphone is open removes the stop controls.
    // Release the stream immediately, including a late permission response.
    if (!manager.ready && busy) cancelWait();
  }, [manager.ready, busy]);

  useLayoutEffect(() => {
    if (editing) document.querySelector<HTMLElement>(".editing h1")?.focus({ preventScroll: true });
    else if (editTrigger.current) {
      document.getElementById(editTrigger.current)?.focus({ preventScroll: true });
      editTrigger.current = null;
    }
    window.scrollTo(0, view === "notes" && !editing ? returnTo.current : 0);
  }, [view, editing]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(""), 2400);
    return () => clearTimeout(timer);
  }, [saved]);

  useEffect(() => {
    setSeconds(0);
    if (!recording) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    const stop = () => {
      if (mediaRecorderRef.current) stopRecording();
    };
    const limit = setTimeout(stop, 180000);
    const onHidden = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      clearInterval(timer);
      clearTimeout(limit);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [recording]);

  function change(field: keyof Draft, update: (value: string) => string) {
    const apply = (current: Draft) => ({ ...current, [field]: update(current[field]) });
    if (editing) setEditDraft(apply);
    else setDrafts((all) => ({ ...all, [hive.id]: apply(Object.hasOwn(all, hive.id) ? all[hive.id] : empty) }));
  }

  function search(value: string) {
    setQuery(value);
    setLimit(30);
    setEditedResult("");
  }

  function navigate(next: typeof view) {
    if (view === next && !editing) {
      window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      return;
    }
    setError("");
    setRecordError("");
    setDiscard(false);
    setEditing(undefined);
    setTargetField("done");
    if (!editing && next !== view) {
      returnTo.current = 0;
      search("");
    }
    setView(next);
  }

  const canSave = !busy && !!(draft.done.trim() || draft.next.trim()) && (!editing || dirty);
  function save() {
    if (!canSave) return;
    const id = manager.saveNote(draft.done.trim(), draft.next.trim(), editing);
    if (!id) return;
    if (!editing) setDrafts((all) => ({ ...all, [hive.id]: empty }));
    else if (query.trim()) setEditedResult(id);
    setSaved(id);
    navigate("notes");
  }

  function appendTranscript(field: keyof Draft, text: string) {
    change(field, (current) => [current, text].filter(Boolean).join(" "));
  }

  async function transcribeAudio(audio: Blob) {
    const formData = new FormData();
    formData.append("language", speech);
    formData.append("audio", audio, `recording.${audio.type.includes("mp4") ? "mp4" : "webm"}`);

    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 30000);
    const response = await fetch("/api/transcribe", {
      method: "POST", signal: controller.signal, body: formData
    }).finally(() => clearTimeout(timer));

    if (response.status === 429) throw new Error("rate_limit");
    const result = (await response.json()) as { text?: string; error?: string };
    if (!response.ok || !result.text) {
      throw new Error(result.error ?? t("Распознавание не удалось.", "Spracherkennung fehlgeschlagen."));
    }

    return result.text;
  }

  async function startRecording(field: keyof Draft) {
    if (busy || mediaRecorderRef.current || live.current) return;
    setTargetField(field);
    setRecordError("");

    if (!navigator.onLine) {
      setRecordError(t("Для диктовки нужен интернет. Можно ввести текст.", "Zum Diktieren brauchst du Internet. Du kannst weiterhin tippen."));
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setRecordError(
        t(
          "Запись голоса не поддерживается в этом браузере. Используйте текстовое поле.",
          "Dieser Browser unterstützt keine Aufnahme. Bitte den Text eintippen."
        )
      );
      return;
    }

    const capture = ++pendingRequest.current;
    setPending(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (capture !== pendingRequest.current || document.hidden) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      recordStream.current = stream;
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };

      mediaRecorderRef.current = recorder;
      setConnection("connecting");
      const session = liveScribe(stream, { onText: setPreview, onStatus: setConnection }, speech);
      live.current = session;
      recorder.onstop = async () => {
        if (live.current !== session) return;
        setRecording(false);
        setTranscribing(true);
        const final = session.stop();
        mediaRecorderRef.current = null;
        stream?.getTracks().forEach((track) => track.stop());
        recordStream.current = undefined;
        try {
          const text = await final;
          if (live.current !== session) return;
          const transcript =
            text || (await transcribeAudio(new Blob(chunks, { type: recorder.mimeType || "audio/webm" })));
          if (live.current === session) appendTranscript(field, transcript);
        } catch (issue) {
          if (live.current !== session) return;
          const partial = session.preview();
          if (partial) appendTranscript(field, partial);
          setRecordError(
            partial
              ? t(
                  "Проверьте текст. Запись распознана не полностью.",
                  "Bitte den Text prüfen. Die Aufnahme wurde nur teilweise erkannt."
                )
              : issue instanceof Error && issue.message === "rate_limit"
              ? t("Слишком много записей. Попробуйте через минуту.", "Zu viele Aufnahmen. Versuche es in einer Minute erneut.")
              : t(
                  "Не удалось распознать речь. Проверьте соединение или введите текст.",
                  "Sprache nicht erkannt. Bitte die Verbindung prüfen oder den Text eintippen."
                )
          );
        } finally {
          if (live.current === session) {
            live.current = null;
            setPreview("");
            setTranscribing(false);
          }
        }
      };
      recorder.onerror = () => {
        if (live.current !== session) return;
        session.cancel();
        live.current = null;
        recorder.onstop = null;
        mediaRecorderRef.current = null;
        stream?.getTracks().forEach(track => track.stop());
        recordStream.current = undefined;
        if (session.preview()) appendTranscript(field, session.preview());
        setPreview("");
        setRecording(false);
        setTranscribing(false);
        setRecordError(t("Запись прервалась. Проверьте текст.", "Aufnahme unterbrochen. Bitte prüfe den Text."));
      };
      recorder.start();
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (capture !== pendingRequest.current) return;
      live.current?.cancel();
      live.current = null;
      recordStream.current = undefined;
      mediaRecorderRef.current = null;
      setRecordError(t("Не удалось получить доступ к микрофону. Разрешите доступ в настройках браузера или введите текст.", "Kein Zugriff auf das Mikrofon. Erlaube den Zugriff im Browser oder tippe deinen Text ein."));
    } finally {
      if (capture === pendingRequest.current) setPending(false);
    }
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    setTranscribing(true);
    live.current?.stop();
    recorder.stop();
    setRecording(false);
  }

  function cancelWait() {
    pendingRequest.current++;
    request.current?.abort();
    const partial = live.current?.preview();
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.onstop = mediaRecorderRef.current.onerror = null;
      mediaRecorderRef.current = null;
    }
    recordStream.current?.getTracks().forEach(track => track.stop());
    recordStream.current = undefined;
    live.current?.cancel();
    live.current = null;
    if (partial) appendTranscript(targetField, partial);
    setPreview("");
    setRecording(false);
    setPending(false);
    setTranscribing(false);
  }

  function showAccount() {
    if (view !== "hives") navigate("hives");
    requestAnimationFrame(() => {
      const panel = document.querySelector<HTMLElement>(".cloud-panel");
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: "start" });
    });
  }

  if (!manager.ready || manager.phase === "access") return <JournalStatus manager={manager} />;

  const time = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return (
    <main className={editing ? "shell journal-shell editing" : "shell journal-shell"}>
      {editing ? (
        <>
          <header>
            <button disabled={busy} onClick={() => (dirty ? setDiscard(true) : navigate("notes"))}>
              {t("Отмена", "Abbrechen")}
            </button>
            <strong className="hive-name">
              <Icon name="hive" size={19} />
              {t("Улей", "Volk")} {manager.displayName(hive)}
            </strong>
          </header>
          <h1 tabIndex={-1}>{t("Изменить запись", "Eintrag bearbeiten")}</h1>
          <p className="date">{formatDate(editing.createdAt)}</p>
        </>
      ) : (
        view !== "hives" && (
          <header className="apiary-header">
            <h1>{view === "record" ? t("Осмотр", "Durchsicht") : t("Журнал", "Journal")}</h1>
            <div className="journal-context">
            <label className="picker">
              <Icon name="hive" size={19} />
              <span>
                {t("Улей", "Volk")} {manager.displayName(hive)}
              </span>
              <Icon name="down" size={16} />
              <select
                aria-label={t("Выбранный улей", "Ausgewähltes Volk")}
                disabled={busy}
                value={hive.id}
                onChange={(e) => {
                  manager.select(e.target.value);
                  search("");
                  setError("");
                  setRecordError("");
                }}
              >
                {manager.visible.map((h) => (
                  <option key={h.id} value={h.id}>
                    {t("Улей", "Volk")} {manager.displayName(h)}
                  </option>
                ))}
              </select>
            </label>
            <AccountStatus manager={manager} disabled={busy} open={showAccount} />
            </div>
            <div className="apiary-art" aria-hidden="true">
              <img src="/apiary.svg" width="145" height="116" alt="" />
              <MedovaIntro />
            </div>
          </header>
        )
      )}

      {account && <GuestImport manager={manager} />}
      {view === "hives" && <HiveSelector manager={manager} />}
      {entry && !editing && manager.hiveNotes[0]?.next && (
        <details className="last-plan" key={hive.id}>
          <summary>
            <strong>{t("План с прошлого осмотра", "Beim letzten Mal geplant")}</strong>
            <span>{manager.hiveNotes[0].next}</span>
            <Icon name="down" size={18} />
          </summary>
        </details>
      )}
      {entry ? (
        <section className="recorder">
          {(["done", "next"] as const).map((field) => {
            const label =
              field === "done" ? t("Сделано", "Erledigt") : t("Следующий осмотр", "Nächste Durchsicht");
            return (
              <div key={field} className={targetField === field ? "entry-field active" : "entry-field"}>
                <label htmlFor={field}>
                  <span className={field}><Icon name={field === "done" ? "check" : "next"} size={18} /></span>
                  {label}
                </label>
                <button
                  type="button"
                  className="field-mic"
                  disabled={busy && !(recording && targetField === field)}
                  aria-label={recording && targetField === field
                    ? t("Завершить запись", "Aufnahme beenden")
                    : field === "done"
                      ? t("Записать выполненную работу голосом", "Arbeit per Sprache erfassen")
                      : t("Записать план голосом", "Plan per Sprache erfassen")}
                  onClick={() => recording ? stopRecording() : startRecording(field)}
                >
                  <i>{recording && targetField === field ? <b /> : <Icon name="mic" size={18} />}</i>
                </button>
                <textarea
                  id={field}
                  aria-label={label}
                  ref={targetField === field ? fieldRef : undefined}
                  value={
                    targetField === field && preview
                      ? [draft[field], preview].filter(Boolean).join(" ")
                      : draft[field]
                  }
                  readOnly={busy}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      save();
                    }
                  }}
                  onFocus={() => {
                    if (!busy) setTargetField(field);
                  }}
                  onClick={() => {
                    if (!busy) setTargetField(field);
                  }}
                  onChange={(event) => {
                    const value = event.target.value;
                    change(field, () => value);
                  }}
                  placeholder={
                    field === "done"
                      ? t("Что сделали сегодня?", "Was hast du heute gemacht?")
                      : t("Что нужно проверить?", "Was möchtest du prüfen?")
                  }
                />
                {/[а-яё]/i.test(draft[field]) && <Translation disabled={busy} key={draft[field]} text={draft[field]} t={t} />}
              </div>
            );
          })}
          <div className="voice">
            <button
              className={recording ? "record-button recording" : "record-button"}
              disabled={pending || transcribing}
              aria-label={!busy && targetField === "next"
                ? t("Диктовать план осмотра", "Nächste Durchsicht diktieren")
                : undefined}
              onClick={recording ? stopRecording : () => startRecording(targetField)}
            >
              <i>
                {recording ? (
                  <b />
                ) : transcribing || pending ? (
                  <Icon name="dots" />
                ) : (
                  <Icon name="mic" size={36} />
                )}
              </i>
              <span className="record-caption" data-width={t("Остановить", "Diktieren")}>
                <span>{recording ? t("Остановить", "Stoppen") : t("Диктовать", "Diktieren")}</span>
              </span>
            </button>
            {recording && (
              <span className="live-status">
                {time} · <span role="status">{connection === "live"
                  ? t("Текст в реальном времени", "Live-Mitschrift")
                  : connection === "fallback"
                    ? t("Текст появится после остановки", "Text folgt nach dem Stopp")
                    : t("Подключение…", "Spracherkennung startet …")}</span>
              </span>
            )}
            {(pending || transcribing) && (
              <>
                <span className="live-status" role="status">
                  {transcribing ? t("Распознаю речь…", "Sprache wird erkannt …") : t("Подключение…", "Verbinde …")}
                </span>
                <button type="button" className="cancel-recording" onClick={cancelWait}
                  aria-label={t("Отмена", "Abbrechen")} title={t("Отмена", "Abbrechen")}>
                  <Icon name="close" size={20} />
                </button>
              </>
            )}
            {(recordError || error) && <p role="alert">{error || recordError}</p>}
            {unavailable && !editing && <p role="status">{t("Сохраните запись перед выходом.", "Speichere den Eintrag, bevor du die Seite verlässt.")}</p>}
          </div>
          <button
            className="primary honey"
            disabled={!canSave}
            onClick={save}
          >
            {editing
              ? t("Сохранить изменения", "Änderungen speichern")
              : t("Сохранить запись", "Eintrag speichern")}
          </button>
        </section>
      ) : (
        view === "notes" && (
          <NoteHistory
            key={hive.id}
            manager={manager}
            t={t}
            notes={manager.hiveNotes}
            query={query}
            search={search}
            editedResult={editedResult}
            limit={limit}
            more={() => setLimit((n) => n + 30)}
            saved={saved}
            create={() => navigate("record")}
            edit={(note) => {
              editTrigger.current = "edit-" + note.id;
              returnTo.current = window.scrollY;
              setSaved("");
              setEditing(note);
              setEditDraft({ done: note.done, next: note.next });
            }}
          />
        )
      )}
      {discard && (
        <Sheet
          t={t}
          title={t("Отменить изменения?", "Änderungen verwerfen?")}
          close={() => setDiscard(false)}
        >
          <p>{t("В журнале останется прежняя запись.", "Der bisherige Eintrag bleibt im Journal.")}</p>
          <button className="primary" onClick={() => setDiscard(false)}>
            {t("Продолжить редактирование", "Weiter bearbeiten")}
          </button>
          <button className="danger" onClick={() => navigate("notes")}>
            {t("Не сохранять", "Verwerfen")}
          </button>
        </Sheet>
      )}
      {!editing && (
        <nav className="bottom-nav" aria-label={t("Основные разделы", "Hauptnavigation")}>
          {tabs.map(([id, label, icon]) => (
            <button
              key={id}
              disabled={busy}
              aria-current={view === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <i>
                <Icon name={icon} />
              </i>
              {label}
            </button>
          ))}
        </nav>
      )}
    </main>
  );
}
