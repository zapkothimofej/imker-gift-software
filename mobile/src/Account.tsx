import { sessionToken } from "./session-token";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import {
  Alert,
  ActivityIndicator,
  Platform,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import storage from "expo-sqlite/kv-store";
import { STORAGE_KEY } from "../../app/lib/hive-state";
import { Provider, useApiary } from "./store";
import { Button, s } from "./ui";
import { ApiaryArt } from "./ApiaryArt";

import { ClerkProvider, useAuth, useSignIn } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { resourceCache } from "@clerk/expo/resource-cache";

type Seat = { id: string; email: string };
const account = createContext<{
  email: string;
  leave: (remove: boolean) => Promise<void>;
  getToken: () => Promise<string | null>;
} | null>(null);
export const useBetaAccount = () => useContext(account);
const server =
  process.env.EXPO_PUBLIC_API_URL || "https://imker-gift-software.vercel.app";
async function post(action: "check" | "delete", token: string) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    action === "delete" ? 30000 : 10000,
  );
  try {
    return await fetch(server + "/api/beta", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ action, platform: Platform.OS }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}
export function AccountGate({ children }: { children: ReactNode }) {
  if (__DEV__ && process.env.EXPO_PUBLIC_BETA === "0")
    return <Provider>{children}</Provider>;
  const key = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!key)
    return (
      <SafeAreaView style={s.page}>
        <Text style={s.body}>
          Clerk ist nicht eingerichtet. / Вход не настроен.
        </Text>
      </SafeAreaView>
    );
  return (
    <ClerkProvider
      publishableKey={key}
      tokenCache={tokenCache}
      __experimental_resourceCache={resourceCache}
    >
      <View style={s.page} collapsable={false}>
        <Gate>{children}</Gate>
      </View>
    </ClerkProvider>
  );
}
function Gate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId, sessionId } = useAuth();
  const [german, setGerman] = useState(true);
  if (!isLoaded)
    return (
      <View style={[s.page, { justifyContent: "center" }]}>
        <ActivityIndicator accessibilityLabel="Clerk" />
      </View>
    );
  if (!isSignedIn)
    return (
      <View style={s.page} collapsable={false}>
        <Login german={german} setGerman={setGerman} />
      </View>
    );
  return (
    <Access
      key={sessionId}
      cacheKey={"paseka.seat." + userId + "." + sessionId}
      german={german}
    >
      {children}
    </Access>
  );
}
function Access({
  children,
  cacheKey,
  german,
}: {
  children: ReactNode;
  cacheKey: string;
  german: boolean;
}) {
  const { getToken, signOut } = useAuth();
  const removing = useRef(false);
  const leaving = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [seat, setSeat] = useState<Seat>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const t = (de: string, ru: string) => (german ? de : ru);
  useEffect(() => {
    let active = true;
    async function check() {
      let result: Response | undefined;
      try {
        const token = await sessionToken(getToken);
        if (token) result = await post("check", token);
      } catch {
        /* Local access only for a previously approved Clerk session. */
      }
      if (!active) return;
      if (result?.ok) {
        const value: Seat = await result.json();
        if (!value.id || !value.email) throw new Error();
        await SecureStore.setItemAsync(
          cacheKey,
          JSON.stringify({ ...value, until: Date.now() + 7 * 86400000 }),
        );
        if (active) setSeat(value);
        return;
      }
      if (!result || result.status >= 500) {
        const cached = JSON.parse(
          (await SecureStore.getItemAsync(cacheKey)) || "null",
        );
        if (cached?.until > Date.now() && cached.id && active) {
          setSeat(cached);
          return;
        }
      } else await SecureStore.deleteItemAsync(cacheKey);
      if (active) setFailed(true);
    }
    check().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, getToken, retry]);
  async function leave(remove: boolean) {
    if (leaving.current) return;
    leaving.current = true;
    setDeleting(remove);
    try {
      if (remove && seat) {
        const token = await getToken();
        if (!token || !(await post("delete", token)).ok) throw new Error();
        removing.current = true;
        setDeleted(true);
        setSeat(undefined);
        setFailed(true);
        storage.removeItemSync(STORAGE_KEY + "." + seat.id);
      }
      await SecureStore.deleteItemAsync(cacheKey);
      // Clerk may already have invalidated this session when removing the user.
      if (removing.current) await signOut().catch(() => {});
      else await signOut();
    } catch {
      Alert.alert(
        removing.current
          ? t(
              "Konto gelöscht. Lokale Daten konnten nicht vollständig entfernt werden.",
              "Аккаунт удалён. Не все локальные данные удалось удалить.",
            )
          : remove
            ? t(
                "Löschung nicht bestätigt. Bitte Verbindung prüfen.",
                "Удаление не подтверждено. Проверьте подключение.",
              )
            : t(
                "Abmeldung fehlgeschlagen. Bitte Verbindung prüfen.",
                "Не удалось выйти. Проверьте подключение.",
              ),
      );
    } finally {
      leaving.current = false;
      setDeleting(false);
    }
  }
  if (deleting || deleted)
    return (
      <SafeAreaView style={s.page}>
        <View style={[s.content, { justifyContent: "center" }]}>
          <Text style={s.body}>
            {deleted
              ? t("Konto gelöscht.", "Аккаунт удалён.")
              : t("Konto wird gelöscht …", "Удаляем аккаунт…")}
          </Text>
          {!deleting && (
            <Button
              label={t("Abmelden", "Выйти")}
              onPress={() => leave(false)}
            />
          )}
        </View>
      </SafeAreaView>
    );
  if (failed)
    return (
      <SafeAreaView style={s.page}>
        <View style={s.content}>
          <Text style={s.body}>
            {t(
              "Beta-Zugang nicht bestätigt. Prüfe deine Einladung, Plattform und Verbindung.",
              "Доступ не подтверждён. Проверьте приглашение, платформу и подключение.",
            )}
          </Text>
          <Button
            label={t("Erneut versuchen", "Повторить")}
            onPress={() => {
              setFailed(false);
              setRetry((v) => v + 1);
            }}
          />
          <Button label={t("Abmelden", "Выйти")} onPress={() => leave(false)} />
        </View>
      </SafeAreaView>
    );
  if (!seat)
    return (
      <View style={[s.page, { justifyContent: "center" }]}>
        <ActivityIndicator accessibilityLabel="Beta" />
      </View>
    );
  const storageKey = STORAGE_KEY + "." + seat.id;
  return (
    <account.Provider value={{ email: seat.email, leave, getToken }}>
      <Provider
        key={storageKey}
        storageKey={storageKey}
        german={german}
        cloud={{ accountId: seat.id, getToken, removing }}
      >
        {children}
      </Provider>
    </account.Provider>
  );
}
function Login({
  german,
  setGerman,
}: {
  german: boolean;
  setGerman: (v: boolean) => void;
}) {
  const { signIn } = useSignIn();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const t = (de: string, ru: string) => (german ? de : ru);
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (!sent) {
        const { error } = await signIn.emailCode.sendCode({
          emailAddress: email.trim().toLowerCase(),
        });
        if (error) throw error;
        setSent(true);
        return;
      }
      const { error } = await signIn.emailCode.verifyCode({ code });
      if (error || signIn.status !== "complete") {
        setError(
          t("Code ungültig oder abgelaufen.", "Код неверный или устарел."),
        );
        return;
      }
      const result = await signIn.finalize();
      if (result.error) throw result.error;
    } catch {
      setError(
        t(
          "Anmeldung fehlgeschlagen. Prüfe Einladung und Verbindung.",
          "Не удалось войти. Проверьте приглашение и подключение.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={s.page}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.content, { justifyContent: "center" }]}
        >
          <Pressable
            style={{ alignSelf: "flex-end", padding: 10 }}
            onPress={() => {
              setGerman(!german);
              setError("");
            }}
          >
            <Text style={s.label}>{t("Русский", "Deutsch")}</Text>
          </Pressable>
          <View style={{ alignItems: "center" }}>
            <ApiaryArt width={156} />
          </View>
          <Text style={s.title}>
            {sent
              ? t("Code eingeben", "Введите код")
              : t("Imkerjournal", "Пасека")}
          </Text>
          <Text style={s.body}>
            {sent
              ? t(
                  "Falls " +
                    email.trim() +
                    " für die Beta eingeladen ist, erhältst du einen Code.",
                  "Если " +
                    email.trim() +
                    " в списке участников, вам придёт код.",
                )
              : t(
                  "Geschlossene Beta für eingeladene Imkerinnen und Imker.",
                  "Закрытое тестирование по приглашению.",
                )}
          </Text>
          <View style={s.card}>
            <Text style={s.label}>
              {sent ? t("Anmeldecode", "Код входа") : "E-Mail"}
            </Text>
            <TextInput
              key={String(sent)}
              style={[s.body, { minHeight: 48 }]}
              editable={!busy}
              keyboardType={sent ? "number-pad" : "email-address"}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={sent ? "one-time-code" : "email"}
              placeholder={sent ? "123456" : "name@example.com"}
              value={sent ? code : email}
              maxLength={sent ? 6 : 254}
              onChangeText={sent ? setCode : setEmail}
            />
            {error && (
              <Text accessibilityRole="alert" style={{ color: "#a63621" }}>
                {error}
              </Text>
            )}
            <Button
              label={
                busy
                  ? "…"
                  : sent
                    ? t("Anmelden", "Войти")
                    : t("Code anfordern", "Получить код")
              }
              disabled={
                busy ||
                (sent
                  ? !/^\d{6}$/.test(code)
                  : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
              }
              onPress={submit}
            />
            {sent && (
              <Pressable
                disabled={busy}
                onPress={() => {
                  void signIn.reset();
                  setSent(false);
                  setCode("");
                  setError("");
                }}
              >
                <Text style={[s.hint, { padding: 8 }]}>
                  {t(
                    "Andere E-Mail oder neuer Code",
                    "Изменить адрес или запросить код",
                  )}
                </Text>
              </Pressable>
            )}
          </View>
          <Text style={s.hint}>
            {t(
              "Völker und gespeicherte Durchsichten werden mit deinem Konto in der Cloud synchronisiert.",
              "Ульи и сохранённые осмотры синхронизируются с вашим аккаунтом в облаке.",
            )}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function AccountSettings() {
  const current = useContext(account);
  const { t, phase, sync, data } = useApiary();
  if (!current) return null;
  return (
    <View style={s.card}>
      <Text style={s.label}>{current.email}</Text>
      <Text style={s.hint} accessibilityLiveRegion="polite">
        {phase === "synced"
          ? t("Журнал синхронизирован.", "Journal synchronisiert.")
          : phase === "syncing"
            ? t("Синхронизация…", "Synchronisierung läuft …")
            : phase === "conflict"
              ? t(
                  "Конфликт данных. Обе версии сохранены.",
                  "Datenkonflikt. Beide Versionen bleiben erhalten.",
                )
              : phase === "large"
                ? t(
                    "Журнал слишком большой для загрузки.",
                    "Journal zu groß für die Synchronisierung.",
                  )
                : phase === "auth"
                  ? t(
                      "Войдите снова для синхронизации.",
                      "Zur Synchronisierung bitte erneut anmelden.",
                    )
                  : data.dirty
                    ? t(
                        "Изменения на устройстве. Отправим их при подключении.",
                        "Änderungen lokal gespeichert. Die App versucht es automatisch erneut.",
                      )
                    : t(
                        "Нет связи с облаком. Повторим позже.",
                        "Cloud nicht erreichbar. Die App versucht es automatisch erneut.",
                      )}
      </Text>
      <Pressable
        accessibilityRole="button"
        disabled={phase === "syncing"}
        onPress={sync}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <Text style={[s.label, { textAlign: "center" }]}>
          {t("Синхронизировать", "Jetzt synchronisieren")}
        </Text>
      </Pressable>
      <Button
        label={t("Выйти", "Abmelden")}
        onPress={() => current.leave(false)}
      />
      <Pressable
        onPress={() =>
          Alert.alert(
            t("Удалить аккаунт?", "Konto löschen?"),
            t(
              "Доступ и журнал в облаке и на этом устройстве будут удалены навсегда.",
              "Dein Beta-Zugang und dein Journal in der Cloud und auf diesem Gerät werden endgültig gelöscht.",
            ),
            [
              { text: t("Отмена", "Abbrechen"), style: "cancel" },
              {
                text: t("Удалить", "Löschen"),
                style: "destructive",
                onPress: () => current.leave(true),
              },
            ],
          )
        }
      >
        <Text
          style={[
            s.label,
            { color: "#a63621", padding: 10, textAlign: "center" },
          ]}
        >
          {t("Удалить аккаунт", "Konto löschen")}
        </Text>
      </Pressable>
    </View>
  );
}
