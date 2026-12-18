"use client";
import { useState } from "react";
import { useAuth } from "@clerk/react";
import { loadState, saveState } from "../../../public/zucht/storage.js";
import { validate } from "../../../public/zucht/model.js";
import { hiveName, isArchived, journal } from "../../lib/journal-sync";
import { transferQueen } from "../../lib/zucht-transfer";
import type { StoredState } from "../../lib/hive-state";

export function Transfer({
  owner,
  queen,
  ru,
}: {
  ru: boolean;
  owner: string;
  queen: string;
}) {
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [list, setList] = useState<StoredState["hives"]>([]);
  const [target, setTarget] = useState("");
  const [when, setWhen] = useState(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  const [seriesId, num] = queen.split("-").map(Number);
  const queenId =
    "K" +
    String(seriesId).padStart(2, "0") +
    "–" +
    String(num).padStart(2, "0");
  async function run(write: boolean) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      const marker = localStorage.getItem("imker-zucht:abgleich:v1");
      if (marker && JSON.parse(marker).owner !== owner)
        throw Error(
          ru
            ? "Локальный аккаунт не совпадает."
            : "Das lokale Zuchtkonto stimmt nicht überein.",
        );
      const local = loadState();
      if (!local)
        throw Error(
          ru ? "Локальные данные отсутствуют." : "Lokaler Bestand fehlt.",
        );
      const data = local.data;
      validate(data);
      const s = data.series.find((r) => r.id === seriesId);
      if (!s || !Number.isInteger(num) || num < 1 || num > s.count)
        throw Error(ru ? "Матка не найдена." : "Königin nicht gefunden.");
      const extra = (data.extra ??= { status: {}, events: [] });
      extra.status ??= {};
      extra.events ??= [];
      if (
        ["sold", "lost"].includes(extra.status[queen]) ||
        extra.orders?.orders.some(
          (o) => !o.cancelled && o.reserved.includes(queen),
        )
      )
        throw Error(
          ru
            ? "Матка зарезервирована, передана или потеряна."
            : "Diese Königin ist reserviert, abgegeben oder verloren.",
        );
      async function sync(body: object) {
        const token = await getToken();
        if (!token)
          throw Error(ru ? "Войдите снова." : "Bitte erneut anmelden.");
        const res = await fetch("/api/web/journal", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "x-medova-user": owner,
            "x-journal-sites": "1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "sync", ...body }),
          cache: "no-store",
        });
        if (!res.ok)
          throw Error(
            ru
              ? "Дневник недоступен. Повторите попытку."
              : "Logbuch nicht verfügbar. Bitte erneut versuchen.",
          );
        return res.json();
      }
      const result = await sync({ revision: 0 });
      if (!result.journal)
        throw Error(
          ru
            ? "Сначала создайте семью в дневнике."
            : "Lege zuerst im Logbuch ein Volk an.",
        );
      const current = journal(result.journal);
      const visible = current.hives.filter((h) => !isArchived(h));
      if (!visible.length)
        throw Error(
          ru ? "Нет активной семьи." : "Kein aktives Volk vorhanden.",
        );
      if (!write) {
        setList(visible);
        return;
      }
      const hive = visible.find((h) => h.id === target);
      if (
        !hive ||
        hiveName(hive) !== hiveName(list.find((h) => h.id === target)!)
      )
        throw Error(
          ru
            ? "Семья изменилась. Обновите страницу."
            : "Volk geändert. Bitte neu laden.",
        );
      const seed = JSON.stringify([
        owner,
        queen,
        s.uid ?? s.start,
        target,
        when,
      ]);
      const hash = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed)),
        ),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      const transferId = [
        hash.slice(0, 8),
        hash.slice(8, 12),
        "5" + hash.slice(13, 16),
        "a" + hash.slice(17, 20),
        hash.slice(20, 32),
      ].join("-");
      const next = transferQueen(current, {
        seriesId,
        queenId,
        mother: s.m,
        hiveId: target,
        date: when,
        transferId,
      });
      if (loadState()?.revision !== local.revision)
        throw Error(
          ru
            ? "Локальные данные изменились. Проверьте ещё раз."
            : "Lokaler Bestand wurde geändert. Bitte erneut prüfen.",
        );
      if (next !== current)
        await sync({ revision: result.revision, journal: next });
      if (extra.transfers?.[queen] !== transferId) {
        extra.status[queen] = "hive";
        extra.transfers = { ...extra.transfers, [queen]: transferId };
        extra.events.push({
          at: new Date().toISOString(),
          id: seriesId,
          text:
            queenId +
            (ru ? " от " : " am ") +
            when +
            (ru ? " подсажена · " : " eingesetzt · ") +
            hiveName(hive),
        });
        data.boxes = data.boxes.map((b) =>
          b?.id === seriesId && b.num === num ? null : b,
        );
        try {
          validate(data);
          saveState(data, local.revision);
        } catch {
          throw Error(
            ru
              ? "Запись сохранена. Проверьте локальные данные и повторите перенос."
              : "Notiz gespeichert. Bitte lokalen Bestand prüfen und Übernahme wiederholen.",
          );
        }
      }
      setList([]);
      setStatus(
        ru
          ? "Сохранено в дневнике и на устройстве. Для переноса данных синхронизируйте устройства."
          : "Im Logbuch und lokal erfasst. Zum Übertragen des Zuchtstands bitte Geräte abgleichen.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : ru
            ? "Не удалось перенести."
            : "Übergabe fehlgeschlagen.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article>
      <h2>
        {queenId} {ru ? "подсадить" : "einsetzen"}
      </h2>
      <p>
        {ru
          ? "В выбранную семью будет добавлена запись, а матка будет отмечена как подсаженная и отвязана от нуклеуса. Убедитесь, что в семье ещё нет матки."
          : "Die Übernahme ergänzt eine Notiz im gewählten Volk, markiert die Königin lokal als eingesetzt und löst ihr Kästchen. Prüfe vorab, ob das Volk bereits eine Königin hat."}
      </p>
      {list.length ? (
        <>
          <label>
            {ru ? "Семья" : "Volk"}
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">{ru ? "Выбрать" : "Bitte wählen"}</option>
              {list.map((h) => (
                <option key={h.id} value={h.id}>
                  {hiveName(h)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {ru ? "Дата подсадки" : "Tag des Einsetzens"}
            <input
              type="date"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </label>
          <button
            className="primary honey"
            disabled={busy || !target || !when}
            onClick={() => run(true)}
          >
            {ru ? "Подтвердить подсадку" : "Einsetzen bestätigen"}
          </button>
        </>
      ) : (
        <button
          className="primary honey"
          disabled={busy}
          onClick={() => run(false)}
        >
          {ru ? "Загрузить семьи из дневника" : "Völker aus dem Logbuch laden"}
        </button>
      )}
      <p role="status">{status}</p>
    </article>
  );
}
