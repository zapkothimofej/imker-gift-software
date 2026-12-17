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
const stale = "Der Stand hat sich geändert. Bitte erneut vergleichen.";
const offline =
  "Abgleich nicht verfügbar. Deine lokalen Daten bleiben erhalten.";

function summary(data: Bestand | null) {
  return data
    ? [
        data.series.length + " Serien",
        data.series.reduce((n, s) => n + s.count, 0) + " Töchter",
        data.boxes.length + " Kästchen",
      ].join(" · ")
    : "Noch keine Daten";
}
function deviceState(): State {
  const local = loadState();
  if (!local) return { revision: 0, data: null };
  const data = local.data;
  validate(data);
  return { revision: local.revision, data };
}

function Compare({ owner, email }: { owner: string; email: string }) {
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
        "Dieser Browser ist mit einem anderen Zuchtkonto verbunden. Bitte melde dich mit diesem Konto an.",
      );
    validate(marker.data);
    return marker.data;
  }
  async function request(body: object): Promise<State> {
    const token = await getToken();
    if (!token) throw new Error("Bitte melde dich erneut an.");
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
            ? "Der Stand ist größer als 2 MB. Bitte sichere ihn als Datei."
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
          ? "Stand im Konto gespeichert."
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
        <Transfer owner={owner} queen={queen} />
      )}
      <p>
        Vergleiche den lokalen Bestand mit deinem Konto. Änderungen werden erst
        nach deiner Bestätigung übertragen. Der lokale Bestand bleibt nach der
        Abmeldung auf diesem Gerät sichtbar.
      </p>
      {preview && (
        <article>
          <h2>Dieses Gerät</h2>
          <p>{summary(preview.device.data)}</p>
          <h2>Im Konto</h2>
          <p>{summary(preview.cloud.data)}</p>
          {preview.cloud.updatedAt && (
            <small>
              Gespeichert am{" "}
              {new Date(preview.cloud.updatedAt).toLocaleString("de-DE")}
            </small>
          )}
          {preview.mode === "same" && <p>Beide Stände stimmen überein.</p>}
          {conflict && (
            <>
              <p>
                Die Stände unterscheiden sich. Sichere beide Dateien und prüfe
                sie, bevor du einen Stand vollständig ersetzt.
              </p>
              {preview.device.data && (
                <button
                  className="secondary"
                  onClick={() => download("geraet", preview.device.data!)}
                >
                  Gerät sichern {backup.includes("geraet") ? "✓" : ""}
                </button>
              )}
              {preview.cloud.data && (
                <button
                  className="secondary"
                  onClick={() => download("konto", preview.cloud.data!)}
                >
                  Konto sichern {backup.includes("konto") ? "✓" : ""}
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
                      ? "Kontostand vollständig ersetzen"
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
                      ? "Lokalen Stand vollständig ersetzen"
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
          ? "Abgleich läuft …"
          : preview
            ? "Erneut vergleichen"
            : "Stände vergleichen"}
      </button>
      <button
        className="secondary"
        disabled={busy}
        onClick={() => signOut({ redirectUrl: HOME })}
      >
        Vom gemeinsamen Konto abmelden
      </button>
    </>
  );
}
function Session() {
  const { user, isLoaded } = useUser();
  if (!isLoaded) return <p>Wird geladen …</p>;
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
      key={user.id}
      owner={user.id}
      email={user.primaryEmailAddress?.emailAddress ?? ""}
    />
  );
}
export default function Account({
  publishableKey,
}: {
  publishableKey?: string;
}) {
  return (
    <main className={styles.page}>
      <a href={HOME}>‹ Zurück zu Imker Zucht</a>
      <h1>Geräte abgleichen</h1>
      {publishableKey ? (
        <ClerkProvider
          publishableKey={publishableKey}
          localization={locale}
          appearance={{
            variables: { colorPrimary: "#80520c", borderRadius: "16px" },
            elements: { logoBox: { display: "none" } },
          }}
        >
          <ClerkLoading>
            <p>Anmeldung wird geladen …</p>
          </ClerkLoading>
          <ClerkFailed>
            <p>{offline}</p>
          </ClerkFailed>
          <ClerkLoaded>
            <Session />
          </ClerkLoaded>
        </ClerkProvider>
      ) : (
        <p>{offline}</p>
      )}
    </main>
  );
}
