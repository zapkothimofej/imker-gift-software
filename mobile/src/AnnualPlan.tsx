import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Text, View } from "react-native";
import { openBrowserAsync } from "expo-web-browser";
import { sessionToken } from "./session-token";
import { Button, line, s } from "./ui";
import { useApiary } from "./store";

type Action = "status" | "checkout" | "portal";
type State = "none" | "active" | "ending" | "attention" | "pending" | "unconfigured" | "error";

export function AnnualPlan({ getToken, server }: {
  getToken: () => Promise<string | null>;
  server: string;
}) {
  const { t } = useApiary();
  const [state, setState] = useState<State>();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const browser = useRef(false);
  const token = useRef(getToken);
  useEffect(() => { token.current = getToken; }, [getToken]);

  const run = useCallback(async (action: Action) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    async function request(kind: Action) {
      const auth = await sessionToken(token.current);
      if (!auth) throw new Error();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      try {
        const response = await fetch(server + "/api/beta/subscription", {
          method: "POST",
          headers: { Authorization: "Bearer " + auth, "Content-Type": "application/json" },
          body: JSON.stringify({ action: kind, platform: Platform.OS }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (response.status === 503 && data.state === "unconfigured") {
          setState("unconfigured");
          return;
        }
        if (!response.ok || !["none","active","ending","attention","pending"].includes(data.state))
          throw new Error();
        setState(data.state);
        return data.url as string | undefined;
      } finally {
        clearTimeout(timer);
      }
    }
    try {
      const url = await request(action);
      if (url && action !== "status") {
        const host = action === "checkout" ? "checkout" : "customer";
        if (!url.startsWith("https://test." + host + ".dodopayments.com/")) throw new Error();
        browser.current = true;
        await openBrowserAsync(url);
        // Android resolves when the custom tab opens, iOS when it closes.
        if (Platform.OS === "ios") {
          browser.current = false;
          await request("status");
        }
      }
    } catch {
      browser.current = false;
      setState("error");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [server]);

  useEffect(() => {
    void run("status");
    const listener = AppState.addEventListener("change", stage => {
      if (stage === "active" && browser.current && Platform.OS === "android") {
        browser.current = false;
        void run("status");
      }
    });
    return () => listener.remove();
  }, [run]);

  const messages = {
    none: t("Бета бесплатна. Используйте только тестовые данные.", "Die Beta bleibt kostenlos. Nur Testdaten verwenden."),
    active: t("Тестовая подписка активна.", "Testabo aktiv. Verlängert sich jährlich."),
    ending: t("Подписка отменена. Доступ до конца периода.", "Gekündigt. Das Testabo läuft bis zum Ende des Zeitraums."),
    attention: t("Проверьте подписку в Dodo.", "Bitte prüfe dein Testabo bei Dodo."),
    pending: t("Ожидаем подтверждения от Dodo.", "Dodo bestätigt die Testzahlung noch."),
    error: t("Не удалось проверить подписку.", "Abo konnte nicht geprüft werden."),
    unconfigured: t("Тестовая оплата ещё не настроена.", "Testzahlung noch nicht eingerichtet."),
  };
  const action = state === "none" ? "checkout"
    : state === "active" || state === "ending" || state === "attention" ? "portal" : "status";
  return (
    <View style={{ borderTopWidth: 1, borderColor: line, paddingVertical: 16, gap: 8 }}>
      <Text style={s.label}>{t("Годовая подписка · Тест", "Jahresabo · Testmodus")}</Text>
      <Text style={s.body}>{t("14,99 € в год с налогами", "14,99 € pro Jahr inkl. Steuern")}</Text>
      <Text accessibilityLiveRegion="polite" style={s.hint}>
        {state ? messages[state] : t("Проверяем подписку…", "Abo wird geprüft …")}
        {" "}{t("Деньги не списываются.", "Es wird kein Geld abgebucht.")}
      </Text>
      <Button icon={action === "status" ? "repeat" : "next"} disabled={busy || !state}
        onPress={() => void run(action)}
        label={busy ? t("Загрузка…", "Laden …") : action === "checkout"
          ? t("Тестовая оплата", "Testzahlung starten") : action === "portal"
            ? t("Управление подпиской", "Testabo verwalten") : t("Проверить снова", "Erneut prüfen")} />
    </View>
  );
}
