"use client";
import {
  ClerkProvider,
  ClerkLoaded,
  ClerkLoading,
  ClerkFailed,
  SignIn,
  useAuth,
  useUser,
  useClerk,
} from "@clerk/react";
import { Team } from "./team";
import { Notifications } from "./notifications";
import { ruRU } from "@clerk/localizations/ru-RU";
import { deDE } from "@clerk/localizations/de-DE";
import { Transfer } from "./transfer";
import { useState } from "react";
import { loadState, saveState } from "../../../public/zucht/storage.js";
import { validate, type Bestand } from "../../../public/zucht/model.js";
import { direction } from "../../lib/zucht-direction";
import styles from "./account.module.css";

const locale = {
  ...deDE,
  signIn: {
    ...deDE.signIn,
    start: {
      ...deDE.signIn?.start,
      title: "Bei Imker Zucht anmelden",
      titleCombined: "Weiter zu Imker Zucht",
      subtitle: "Mit dem gemeinsamen Konto von Imker Logbuch",
    },
  },
  signUp: {
    ...deDE.signUp,
    start: {
      ...deDE.signUp?.start,
      title: "Konto für Imker Zucht erstellen",
      subtitle: "Auch für Imker Logbuch nutzbar",
    },
  },
};
const HOME = "/zucht/index.html";
const KEY = "imker-zucht:abgleich:v1";
type State = {
  revision: number;
  data: Bestand | null;
  updatedAt?: string | null;
};
type Preview = {
  device: State;
  cloud: State;
  mode: ReturnType<typeof direction>;
};
const staleDE = "Der Stand hat sich geändert. Bitte erneut vergleichen.";
const offlineDE =
  "Abgleich nicht verfügbar. Deine lokalen Daten bleiben erhalten.";

function summary(data: Bestand | null, ru: boolean) {
  if (ru && data)
    return (
      "Серии · " +
      data.series.length +
      " / Дочерние матки · " +
      data.series.reduce((n, s) => n + s.count, 0) +
      " / Нуклеусы · " +
      data.boxes.length
    );
  return data
    ? [
        data.series.length + (ru ? " Серии" : " Serien"),
        data.series.reduce((n, s) => n + s.count, 0) +
          (ru ? " Дочерние матки" : " Töchter"),
        data.boxes.length + (ru ? " нуклеусов" : " Kästchen"),
      ].join(" · ")
    : ru
      ? "Нет данных"
      : "Noch keine Daten";
}
function deviceState(): State {
  const local = loadState();
  if (!local) return { revision: 0, data: null };
  const data = local.data;
  validate(data);
  return { revision: local.revision, data };
}

type Settings = { ru: boolean; publicKey?: string };
function unavailable(ru: boolean) {
  return ru
    ? "Синхронизация недоступна. Локальные данные сохранены."
    : offlineDE;
}
function Compare({
  owner,
  email,
  ru,
  publicKey,
}: Settings & { owner: string; email: string }) {
  const offline = unavailable(ru);
  const stale = ru ? "Данные изменились. Сравните ещё раз." : staleDE;
  const queen = new URLSearchParams(location.search).get("queen");
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [backup, setBackup] = useState<string[]>([]);

  function base(): Bestand | null {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const marker = JSON.parse(raw);
    if (marker.owner !== owner)
      throw new Error(
        ru
          ? "Этот браузер связан с другим аккаунтом. Войдите в него."
          : "Dieser Browser ist mit einem anderen Zuchtkonto verbunden. Bitte melde dich mit diesem Konto an.",
      );
    validate(marker.data);
    return marker.data;
  }
  async function request(body: object): Promise<State> {
    const token = await getToken();
    if (!token)
      throw new Error(ru ? "Войдите снова." : "Bitte melde dich erneut an.");
    const res = await fetch("/api/web/zucht", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
        "x-medova-user": owner,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok)
      throw new Error(
        res.status === 409
          ? stale
          : res.status === 413
            ? ru
              ? "Размер данных превышает 2 МБ. Сохраните их в файл."
              : "Der Stand ist größer als 2 MB. Bitte sichere ihn als Datei."
            : offline,
      );
    const remote = await res.json();
    if (remote.data !== null) validate(remote.data);
    return remote;
  }
  async function run(action: "compare" | "upload" | "download") {
    setBusy(true);
    setMessage("");
    setBackup([]);
    try {
      const previous = base(),
        device = deviceState();
      if (action === "compare") {
        const cloud = await request({ action: "read" });
        const mode = direction(device.data, cloud.data, previous);
        if (mode === "same" && device.data)
          localStorage.setItem(
            KEY,
            JSON.stringify({
              owner,
              at: new Date().toISOString(),
              data: device.data,
            }),
          );
        setPreview({ device, cloud, mode });
        return;
      }
      if (!preview || preview.device.revision !== device.revision)
        throw new Error(stale);
      const { cloud } = preview;
      const source = action === "upload" ? device.data : cloud.data;
      if (!source) throw new Error(stale);
      if (action === "upload") {
        await request({
          action: "write",
          revision: cloud.revision,
          data: source,
        });
      } else {
        const latest = await request({ action: "read" });
        if (latest.revision !== cloud.revision) throw new Error(stale);
        base();
        saveState(source, device.revision);
      }
      localStorage.setItem(
        KEY,
        JSON.stringify({ owner, at: new Date().toISOString(), data: source }),
      );
      setPreview(null);
      setMessage(
        action === "upload"
          ? ru
            ? "Данные сохранены в аккаунте."
            : "Stand im Konto gespeichert."
          : ru
            ? "Данные загружены на устройство."
            : "Stand auf diesem Gerät übernommen.",
      );
    } catch (error) {
      setPreview(null);
      setMessage(
        error instanceof Error &&
          !(error instanceof DOMException) &&
          !(error instanceof TypeError)
          ? error.message
          : offline,
      );
    } finally {
      setBusy(false);
    }
  }
  function download(name: string, data: Bestand) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify({
            format: "imker-zucht/1",
            savedAt: new Date().toISOString(),
            data,
          }),
        ],
        { type: "application/json" },
      ),
    );
    link.download = "zucht-" + name + "-" + Date.now() + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    setBackup((old) => [...old, name]);
  }
  const conflict = preview?.mode === "conflict";
  return (
    <>
      <p>{email}</p>
      {queen && /^\d+-\d+$/.test(queen) && (
        <Transfer ru={ru} owner={owner} queen={queen} />
      )}
      <p>
        {ru
          ? "Передача только после подтверждения. Данные на устройстве останутся видны после выхода."
          : "Du bestätigst jede Übertragung. Auch nach der Abmeldung bleiben die Daten auf diesem Gerät sichtbar."}
      </p>
      {preview && (
        <article>
          <h2>{ru ? "Это устройство" : "Dieses Gerät"}</h2>
          <p>{summary(preview.device.data, ru)}</p>
          <h2>{ru ? "В аккаунте" : "Im Konto"}</h2>
          <p>{summary(preview.cloud.data, ru)}</p>
          {preview.cloud.updatedAt && (
            <small>
              {ru ? "Сохранено" : "Gespeichert am"}{" "}
              {new Date(preview.cloud.updatedAt).toLocaleString(
                ru ? "ru-RU" : "de-DE",
              )}
            </small>
          )}
          {preview.mode === "same" && (
            <p>{ru ? "Данные совпадают." : "Beide Stände stimmen überein."}</p>
          )}
          {conflict && (
            <>
              <p>
                {ru
                  ? "Данные различаются. Сохраните обе копии и проверьте их, прежде чем полностью заменить данные."
                  : "Die Stände unterscheiden sich. Sichere beide Dateien und prüfe sie, bevor du einen Stand vollständig ersetzt."}
              </p>
              {preview.device.data && (
                <button
                  className="secondary"
                  onClick={() => download("geraet", preview.device.data!)}
                >
                  {ru ? "Сохранить с устройства" : "Gerät sichern"}
                  {backup.includes("geraet") ? "✓" : ""}
                </button>
              )}
              {preview.cloud.data && (
                <button
                  className="secondary"
                  onClick={() => download("konto", preview.cloud.data!)}
                >
                  {ru ? "Сохранить из аккаунта" : "Konto sichern"}
                  {backup.includes("konto") ? "✓" : ""}
                </button>
              )}
            </>
          )}
          {(!conflict ||
            ((!preview.device.data || backup.includes("geraet")) &&
              (!preview.cloud.data || backup.includes("konto")))) && (
            <>
              {(preview.mode === "upload" || conflict) &&
                preview.device.data && (
                  <button
                    disabled={busy}
                    className="primary honey"
                    onClick={() => run("upload")}
                  >
                    {conflict
                      ? ru
                        ? "Заменить данные аккаунта"
                        : "Kontostand vollständig ersetzen"
                      : ru
                        ? "Сохранить в аккаунте"
                        : "Im Konto speichern"}
                  </button>
                )}
              {(preview.mode === "download" || conflict) &&
                preview.cloud.data && (
                  <button
                    disabled={busy}
                    className="primary honey"
                    onClick={() => run("download")}
                  >
                    {conflict
                      ? ru
                        ? "Заменить локальные данные"
                        : "Lokalen Stand vollständig ersetzen"
                      : ru
                        ? "Загрузить на устройство"
                        : "Auf diesem Gerät übernehmen"}
                  </button>
                )}
            </>
          )}
        </article>
      )}
      <p role="status">{message}</p>
      <button
        className={preview ? "secondary" : "primary honey"}
        disabled={busy}
        onClick={() => run("compare")}
      >
        {busy
          ? ru
            ? "Синхронизация …"
            : "Abgleich läuft …"
          : preview
            ? ru
              ? "Сравнить снова"
              : "Erneut vergleichen"
            : ru
              ? "Сравнить данные"
              : "Stände vergleichen"}
      </button>
      <Team ru={ru} owner={owner} />
      <details>
        <summary>{ru ? "Уведомления" : "Push-Erinnerungen"}</summary>
        <Notifications ru={ru} publicKey={publicKey} />
      </details>
      <button
        className="secondary"
        disabled={busy}
        onClick={() => signOut({ redirectUrl: HOME })}
      >
        {ru ? "Выйти из общего аккаунта" : "Vom gemeinsamen Konto abmelden"}
      </button>
    </>
  );
}
function Session({ ru, publicKey }: Settings) {
  const { user, isLoaded } = useUser();
  if (!isLoaded) return <p>{ru ? "Загрузка …" : "Wird geladen …"}</p>;
  if (!user)
    return (
      <SignIn
        routing="hash"
        forceRedirectUrl={"/zucht/konto" + location.search}
        signUpForceRedirectUrl={"/zucht/konto" + location.search}
      />
    );
  return (
    <Compare
      ru={ru}
      publicKey={publicKey}
      key={user.id}
      owner={user.id}
      email={user.primaryEmailAddress?.emailAddress ?? ""}
    />
  );
}
export default function Account({
  publishableKey,
  ru,
  publicKey,
}: Settings & {
  publishableKey?: string;
}) {
  const offline = unavailable(ru);
  return (
    <main lang={ru ? "ru" : "de"} className={styles.page}>
      <a href={HOME}>
        {ru ? "‹ Назад к выводу маток" : "‹ Zurück zu Imker Zucht"}
      </a>
      <h1>{ru ? "Синхронизация" : "Geräte abgleichen"}</h1>
      {publishableKey ? (
        <ClerkProvider
          publishableKey={publishableKey}
          localization={
            ru
              ? {
                  ...ruRU,
                  signIn: {
                    ...ruRU.signIn,
                    start: {
                      ...ruRU.signIn?.start,
                      title: "Войти в приложение «Вывод маток»",
                      subtitle: "Общий аккаунт с дневником пчеловода",
                    },
                  },
                }
              : locale
          }
          appearance={{
            variables: { colorPrimary: "#80520c", borderRadius: "16px" },
            elements: { logoBox: { display: "none" } },
          }}
        >
          <ClerkLoading>
            <p>{ru ? "Загрузка входа …" : "Anmeldung wird geladen …"}</p>
          </ClerkLoading>
          <ClerkFailed>
            <p>{offline}</p>
          </ClerkFailed>
          <ClerkLoaded>
            <Session ru={ru} publicKey={publicKey} />
          </ClerkLoaded>
        </ClerkProvider>
      ) : (
        <p>{offline}</p>
      )}
    </main>
  );
}
