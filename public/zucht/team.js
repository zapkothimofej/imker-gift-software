import { ru } from "./language.js";
const t = (de, r) => (ru ? r : de);
export function openTeam(start) {
  const host = window.opener,
    app = document.querySelector("#app");
  app.textContent = t(
    "Über das Zuchtkonto öffnen. Kontofenster offen lassen.",
    "Откройте через аккаунт и оставьте окно открытым.",
  );
  if (!host) return;
  let port,
    dirty = false,
    saving = false,
    revision = 0;
  const panel = document.createElement("div");
  panel.className = "team";
  const status = document.createElement("span"),
    publish = document.createElement("button");
  panel.append(status, publish);
  publish.textContent = t("Team speichern", "Сохранить");
  publish.disabled = true;
  let state;
  function disconnect() {
    if (!port) return;
    publish.disabled = true;
    port.close();
    port = null;
    status.textContent = t(
      "Verbindung getrennt. Änderungen nicht übertragen.",
      "Нет связи. Изменения не переданы.",
    );
  }
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== host) return;
    if (e.data?.kind === "team-disconnect") return disconnect();
    if (e.data?.kind !== "team-state" || state || !e.ports[0]) return;
    port = e.ports[0];
    state = e.data.data;
    const name = e.data.email;
    status.textContent = name;
    port.onmessage = ({ data }) => {
      dirty = !data.ok || revision !== saving;
      saving = false;
      publish.disabled = !dirty;
      status.textContent = data.conflict
        ? t("Stand geändert. Neu öffnen.", "Данные изменились. Откройте снова.")
        : !data.ok
          ? t(
              "Nicht gespeichert. Zugriff prüfen.",
              "Не сохранено. Проверьте доступ.",
            )
          : name + (dirty ? " *" : " ✓");
    };
    publish.onclick = () => {
      if (!port || !dirty || saving) return;
      saving = revision;
      const sent = revision;
      publish.disabled = true;
      port.postMessage(state);
      setTimeout(() => {
        if (saving === sent) disconnect();
      }, 30000);
    };
    start(state, (data) => {
      state = data;
      revision++;
      dirty = true;
      if (!port) return;
      status.textContent = name + " *";
      publish.disabled = !!saving;
    });
    app.prepend(panel);
  });
  window.addEventListener("beforeunload", (event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  host.postMessage({ kind: "team-ready" }, location.origin);
}
