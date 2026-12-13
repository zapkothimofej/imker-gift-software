"use client";

import { Translation } from "./components/translation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HiveSelector } from "./components/hive-selector";
import { NoteHistory } from "./components/note-history";
import { Icon } from "./components/app-icon";
import { Sheet } from "./components/sheet";
import { liveScribe } from "./lib/live-scribe";
import { useKeyboardInset } from "./hooks/use-keyboard-inset";
import { useHiveManager } from "./hooks/use-hive-manager";
import { downloadBackup, formatDate, type Note } from "./lib/hive-state";

const empty = { done: "", next: "" };
type Draft = typeof empty;

export default function Home() {
  useKeyboardInset();
  const manager = useHiveManager();
  const { t, speech } = manager.locale;
  const tabs = [
    ["notes", t("Журнал", "Journal"), "book"],
    ["record", t("Диктовка", "Diktat"), "mic"],
    ["hives", t("Пасека", "Völker"), "hive"]
  ] as const;
  const [limit, setLimit] = useState(30);
  const editTrigger = useRef<string | null>(null);
  const { hive, error, setError } = manager;
  const [view, setView] = useState<(typeof tabs)[number][0]>("record");
  const [editing, setEditing] = useState<Note>();
  const [editDraft, setEditDraft] = useState(empty);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const draft = editing ? editDraft : (drafts[hive.id] ?? empty);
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

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (field && (preview || transcribing)) field.scrollTop = field.scrollHeight;
  }, [preview, transcribing]);
  const dirty = editing && (draft.done !== editing.done || draft.next !== editing.next);
  const entry = view === "record" || !!editing;
  const returnTo = useRef(0);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return () => {
      live.current?.cancel();
      live.current = null;
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        recorder.stream?.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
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
      if (mediaRecorderRef.current?.state === "recording") stopRecording();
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
    else setDrafts((all) => ({ ...all, [hive.id]: apply(all[hive.id] ?? empty) }));
  }

  function navigate(next: typeof view) {
    setError("");
    setRecordError("");
    setDiscard(false);
    setEditing(undefined);
    setTargetField("done");
    if (!editing && next !== view) {
      returnTo.current = 0;
      setLimit(30);
    }
    setView(next);
  }

  function save() {
    const id = manager.saveNote(draft.done.trim(), draft.next.trim(), editing);
    if (!id) return;
    if (!editing) setDrafts((all) => ({ ...all, [hive.id]: empty }));
    setSaved(id);
    navigate("notes");
  }

  function appendTranscript(text: string) {
    change(targetField, (current) => [current, text].filter(Boolean).join(" "));
  }

  async function transcribeAudio(audio: Blob) {
    const formData = new FormData();
    formData.append("language", speech);
    formData.append("audio", audio, `recording.${audio.type.includes("mp4") ? "mp4" : "webm"}`);

    const response = await fetch("/api/transcribe", {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      body: formData
    });

    const result = (await response.json()) as { text?: string; error?: string };
    if (!response.ok || !result.text) {
      throw new Error(result.error ?? t("Распознавание не удалось.", "Spracherkennung fehlgeschlagen."));
    }

    return result.text;
  }

  async function startRecording() {
    setRecordError("");

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setRecordError(
        t(
          "Запись голоса не поддерживается в этом браузере. Используйте текстовое поле.",
          "Dieser Browser unterstützt keine Aufnahme. Bitte den Text eintippen."
        )
      );
      return;
    }

    setPending(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setConnection("connecting");
      const session = liveScribe(stream, { onText: setPreview, onStatus: setConnection }, speech);
      live.current = session;
      recorder.onstop = async () => {
        setRecording(false);
        setTranscribing(true);
        const final = session.stop();
        mediaRecorderRef.current = null;
        stream?.getTracks().forEach((track) => track.stop());
        try {
          const text = await final;
          if (live.current !== session) return;
          const transcript =
            text || (await transcribeAudio(new Blob(chunks, { type: recorder.mimeType || "audio/webm" })));
          if (live.current === session) appendTranscript(transcript);
        } catch {
          if (live.current !== session) return;
          const partial = session.preview();
          if (partial) appendTranscript(partial);
          setRecordError(
            partial
              ? t(
                  "Проверьте текст. Запись распознана не полностью.",
                  "Bitte den Text prüfen. Die Aufnahme wurde nur teilweise erkannt."
                )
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
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setRecordError(t("Не удалось получить доступ к микрофону.", "Kein Zugriff auf das Mikrofon."));
    } finally {
      setPending(false);
    }
  }

  function stopRecording() {
    setTranscribing(true);
    live.current?.stop();
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  if (!manager.ready)
    return (
      <main className="shell">
        {error && <p role="alert">{error}</p>}
        {manager.original != null && (
          <button className="primary" onClick={() => downloadBackup(manager.original!)}>
            {t("Скачать исходные данные", "Originaldaten herunterladen")}
          </button>
        )}
      </main>
    );

  const time = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return (
    <main className={editing ? "shell editing" : "shell"}>
      {editing ? (
        <>
          <header>
            <button disabled={busy} onClick={() => (dirty ? setDiscard(true) : navigate("notes"))}>
              {t("Отмена", "Abbrechen")}
            </button>
            <strong className="hive-name">
              <Icon name="hive" size={19} />
              {t("Улей", "Volk")} {hive.name}
            </strong>
          </header>
          <h1 tabIndex={-1}>{t("Изменить запись", "Eintrag bearbeiten")}</h1>
          <p className="date">{formatDate(editing.createdAt)}</p>
        </>
      ) : (
        view !== "hives" && (
          <header>
            <h1>{view === "record" ? t("Диктовка", "Diktat") : t("Журнал", "Journal")}</h1>
            <label className="picker">
              <Icon name="hive" size={19} />
              <span>
                {t("Улей", "Volk")} {hive.name}
              </span>
              <Icon name="down" size={16} />
              <select
                aria-label={t("Выбранный улей", "Ausgewähltes Volk")}
                disabled={busy}
                value={hive.id}
                onChange={(e) => {
                  manager.select(e.target.value);
                  setLimit(30);
                  setError("");
                  setRecordError("");
                }}
              >
                {manager.data.hives.map((h) => (
                  <option key={h.id} value={h.id}>
                    {t("Улей", "Volk")} {h.name}
                  </option>
                ))}
              </select>
            </label>
          </header>
        )
      )}

      {view === "hives" && <HiveSelector manager={manager} />}
      {entry ? (
        <section className="recorder">
          {(["done", "next"] as const).map((field) => {
            const label =
              field === "done" ? t("Сделано", "Erledigt") : t("Следующий осмотр", "Nächste Durchsicht");
            return (
              <div key={field} className={targetField === field ? "entry-field active" : "entry-field"}>
                <label htmlFor={field}>
                  {label}
                  {targetField === field && (
                    <i>
                      <Icon name="mic" size={18} />
                    </i>
                  )}
                </label>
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
                      : t("Что проверить в следующий раз?", "Was willst du beim nächsten Mal prüfen?")
                  }
                />
                <Translation disabled={busy} key={draft[field]} text={draft[field]} t={t} />
              </div>
            );
          })}
          <div className="voice">
            <button
              className={recording ? "record-button recording" : "record-button"}
              disabled={pending || transcribing}
              onClick={recording ? stopRecording : startRecording}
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
              {recording
                ? t("Остановить · ", "Stoppen · ") + time
                : transcribing
                  ? t("Распознаю речь…", "Sprache wird erkannt…")
                  : pending
                    ? t("Подключение…", "Verbinde…")
                    : targetField === "next"
                      ? t("Диктовать план осмотра", "Nächste Durchsicht diktieren")
                      : t("Диктовать", "Diktieren")}
            </button>
            {recording && (
              <span className="live-status" role="status">
                {connection === "live"
                  ? t("Текст в реальном времени", "Live-Mitschrift")
                  : connection === "fallback"
                    ? t("Текст появится после остановки", "Der Text erscheint nach der Aufnahme")
                    : t("Подключение к распознаванию…", "Spracherkennung startet…")}
              </span>
            )}
            {(recordError || error) && <p role="alert">{error || recordError}</p>}
          </div>
          <button
            className="primary"
            disabled={busy || !(draft.done.trim() || draft.next.trim()) || (!!editing && !dirty)}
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
            t={t}
            notes={manager.hiveNotes}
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
