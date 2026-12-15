import { AnnualPlan } from "./AnnualPlan";
import { palette } from "../../app/lib/appearance";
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
  Image,
  ActivityIndicator,
  AppState,
  Platform,
  Text,
  Pressable,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import storage from "expo-sqlite/kv-store";
import { STORAGE_KEY } from "../../app/lib/hive-state";
import { Provider, useApiary } from "./store";
import { Button, FieldInput, Icon, danger, ink, line, muted, s } from "./ui";
import { AccessPage } from "./AccessPage";

import Constants from "expo-constants";
import { useSSO } from "@clerk/expo/experimental";
import {
  callback,
  loginResult,
  signInProviders,
  type Strategy,
} from "./social-login";
import { ClerkProvider, useAuth, useClerk, useSignIn } from "@clerk/expo";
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
        <View style={[s.content, { justifyContent: "center" }]}>
          <Text style={s.body} accessibilityRole="alert">
            Anmeldung nicht eingerichtet. / Вход не настроен.
          </Text>
        </View>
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
  const [german, setGerman] = useState(
    () => !/^ru\b/i.test(Intl.DateTimeFormat().resolvedOptions().locale),
  );
  if (!isLoaded)
    return (
      <View style={[s.page, { justifyContent: "center" }]}>
        <ActivityIndicator
          color={ink}
          accessibilityLabel={
            german ? "Anmeldung wird geladen" : "Загрузка формы входа"
          }
        />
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
              icon="exit"
              label={t("Abmelden", "Выйти")}
              onPress={() => leave(false)}
            />
          )}
        </View>
      </SafeAreaView>
    );
  if (failed)
    return (
      <AccessPage german={german}>
        <Text
          style={[s.title, { textAlign: "center" }]}
          accessibilityRole="header"
        >
          {t("Zugang prüfen", "Проверка доступа")}
        </Text>
        <Text
          style={[s.body, { textAlign: "center" }]}
          accessibilityRole="alert"
        >
          {t(
            "Beta-Zugang nicht bestätigt. Prüfe deine Einladung, Plattform und Verbindung.",
            "Доступ не подтверждён. Проверьте приглашение, платформу и подключение.",
          )}
        </Text>
        <Button
          icon="repeat"
          label={t("Erneut versuchen", "Повторить")}
          onPress={() => {
            setFailed(false);
            setRetry((v) => v + 1);
          }}
        />
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [s.quietButton, s.row, pressed && s.pressed]}
          onPress={() => leave(false)}
        >
          <Icon name="exit" size={20} />
          <Text style={s.label}>{t("Abmelden", "Выйти")}</Text>
        </Pressable>
      </AccessPage>
    );
  if (!seat)
    return (
      <View style={[s.page, { justifyContent: "center" }]}>
        <ActivityIndicator
          color={ink}
          accessibilityLabel={t("Zugang wird geprüft", "Проверка доступа")}
        />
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
  const clerk = useClerk();
  const { frontendApi } = clerk;
  // Prefer Clerk's already loaded instance settings. Older SDKs may omit them.
  const factors = (
    clerk as typeof clerk & {
      __internal_environment?: {
        userSettings?: { authenticatableSocialStrategies?: string[] };
      };
    }
  ).__internal_environment?.userSettings?.authenticatableSocialStrategies;
  const { startSSOFlow } = useSSO();
  const [remoteProviders, setRemoteProviders] = useState<Strategy[] | null>(
    null,
  );
  const expoGo = Constants.executionEnvironment === "storeClient";
  const knownProviders = signInProviders(factors);
  const providers = expoGo
    ? []
    : knownProviders.length
      ? knownProviders
      : (remoteProviders ?? []);
  const [pending, setPending] = useState<Strategy | null>(null);
  const hasProviders = knownProviders.length > 0;
  useEffect(() => {
    // Expo Go cannot receive the app's custom URL scheme. An offline Clerk
    // startup may initially supply an empty list even on a native build.
    if (!frontendApi || expoGo || hasProviders) return;
    let active = true;
    let request: AbortController | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    async function refresh(retryOnce: boolean) {
      if (!active || request) return;
      clearTimeout(retry);
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(
          "https://" + frontendApi + "/v1/environment",
          {
            signal: controller.signal,
            credentials: "omit",
          },
        );
        if (!response.ok) throw new Error("Clerk settings unavailable");
        const enabled = signInProviders(
          (await response.json())?.auth_config?.first_factors,
        );
        if (active) setRemoteProviders(enabled);
      } catch {
        if (active && retryOnce)
          retry = setTimeout(() => void refresh(false), 3000);
      } finally {
        clearTimeout(timeout);
        request = undefined;
      }
    }
    void refresh(true);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh(false);
    });
    return () => {
      active = false;
      clearTimeout(retry);
      request?.abort();
      subscription.remove();
    };
  }, [frontendApi, expoGo, hasProviders]);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"provider" | "code" | "login">();
  const t = (de: string, ru: string) => (german ? de : ru);
  const fieldLabel = sent
    ? t("E-Mail-Code", "Код из письма")
    : t("E-Mail-Adresse", "Электронная почта");
  const valid = sent
    ? /^\d{6}$/.test(code)
    : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  async function social(strategy: Strategy) {
    if (busy || sent || !providers.includes(strategy)) return;
    setBusy(true);
    setPending(strategy);
    setError(undefined);
    try {
      const result = await startSSOFlow({ strategy, redirectUrl: callback });
      if (loginResult(result) === "incomplete")
        throw new Error("Incomplete login");
    } catch {
      setError("provider");
    } finally {
      setPending(null);
      setBusy(false);
    }
  }
  async function submit() {
    if (busy || !valid) return;
    setBusy(true);
    setError(undefined);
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
        setError("code");
        return;
      }
      const result = await signIn.finalize();
      if (result.error) throw result.error;
    } catch {
      setError("login");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccessPage german={german} switchLanguage={() => setGerman(!german)}>
      <View style={{ gap: 6 }}>
        <Text
          style={[
            s.title,
            { fontSize: 40, letterSpacing: -1.9, textAlign: "center" },
          ]}
          accessibilityRole="header"
        >
          {sent
            ? t("Code eingeben", "Введите код")
            : t("Ins Logbuch", "Войти в дневник")}
        </Text>
        <Text
          style={[
            s.body,
            { fontSize: 16, color: "#70563b", textAlign: "center" },
          ]}
        >
          {sent
            ? t(
                "Wenn diese Adresse eingeladen ist, erhältst du dort einen sechsstelligen Code.",
                "Если адрес в списке участников, на него придёт шестизначный код.",
              )
            : t(
                "Melde dich mit der Adresse aus deiner Beta-Einladung an.",
                "Используйте адрес из приглашения на закрытое тестирование.",
              )}
        </Text>
        {sent && (
          <Text style={[s.label, { fontSize: 16, textAlign: "center" }]}>
            {email.trim()}
          </Text>
        )}
      </View>
      <View style={{ gap: 8 }}>
        <Text style={[s.label, { fontSize: 15 }]}>{fieldLabel}</Text>
        <FieldInput
          key={String(sent)}
          accessibilityLabel={fieldLabel}
          invalid={error === "code"}
          style={
            sent && {
              fontSize: 25,
              lineHeight: 32,
              fontWeight: "600",
              letterSpacing: 9,
              textAlign: "center",
              fontVariant: ["tabular-nums"],
            }
          }
          editable={!busy}
          keyboardType={sent ? "number-pad" : "email-address"}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={sent ? "one-time-code" : "email"}
          placeholder={
            sent ? "000000" : t("name@beispiel.de", "name@example.com")
          }
          value={sent ? code : email}
          maxLength={sent ? undefined : 254}
          returnKeyType={sent ? "go" : "send"}
          onSubmitEditing={submit}
          onChangeText={(text) => {
            setError(undefined);
            if (sent) setCode(text.replace(/\D/g, "").slice(0, 6));
            else setEmail(text);
          }}
        />
        {error && (
          <Text accessibilityRole="alert" style={[s.hint, { color: danger }]}>
            {error === "provider"
              ? t(
                  "Anmeldung nicht abgeschlossen. Nutze die eingeladene Adresse oder den E-Mail-Code.",
                  "Войти не удалось. Используйте адрес из приглашения или код из письма.",
                )
              : error === "code"
                ? t(
                    "Code ungültig oder abgelaufen.",
                    "Код неверный или устарел.",
                  )
                : t(
                    "Anmeldung fehlgeschlagen. Prüfe Einladung und Verbindung.",
                    "Не удалось войти. Проверьте приглашение и подключение.",
                  )}
          </Text>
        )}
        <View style={{ marginTop: 8 }}>
          <Button
            icon="next"
            label={
              busy && !pending
                ? sent
                  ? t("Code wird geprüft …", "Проверяем код…")
                  : t("Code wird gesendet …", "Отправляем код…")
                : sent
                  ? t("Anmelden", "Войти")
                  : t("Code anfordern", "Получить код")
            }
            disabled={busy || !valid}
            onPress={submit}
          />
        </View>
        {sent && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [s.quietButton, pressed && s.pressed]}
            disabled={busy}
            onPress={() => {
              void signIn.reset();
              setSent(false);
              setCode("");
              setError(undefined);
            }}
          >
            <Text
              style={[
                s.hint,
                { textAlign: "center", color: busy ? muted : ink },
              ]}
            >
              {t(
                "Adresse ändern oder neuen Code anfordern",
                "Изменить адрес или запросить новый код",
              )}
            </Text>
          </Pressable>
        )}
      </View>
      {!sent && providers.length > 0 && (
        <View style={{ gap: 10 }}>
          <View style={[s.row, { gap: 14, marginBottom: 4 }]}>
            <View style={s.divider} />
            <Text style={[s.hint, { fontSize: 14 }]}>{t("oder", "или")}</Text>
            <View style={s.divider} />
          </View>
          {providers.map((strategy) => {
            const apple = strategy === "oauth_apple";
            const name = apple ? "Apple" : "Google";
            const label = t(
              "Mit " + name + " fortfahren",
              "Войти через " + name,
            );
            return (
              <Pressable
                key={strategy}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{
                  busy: pending === strategy,
                  disabled: busy,
                }}
                disabled={busy}
                onPress={() => social(strategy)}
                style={({ pressed }) => [
                  s.button,
                  s.row,
                  {
                    backgroundColor: pressed ? "#fffaf0" : palette.surface,
                    borderWidth: 1,
                    borderColor: "#dfcfb4",
                    opacity:
                      pressed || (busy && pending !== strategy) ? 0.6 : 1,
                  },
                ]}
              >
                {pending === strategy ? (
                  <ActivityIndicator color={ink} />
                ) : (
                  <Image
                    source={
                      apple
                        ? require("../assets/apple.png")
                        : require("../assets/google.png")
                    }
                    style={{
                      width: 21,
                      height: 21,
                      tintColor: apple ? "black" : undefined,
                    }}
                    resizeMode="contain"
                  />
                )}
                <Text style={[s.label, { fontSize: 16, textAlign: "center" }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Text style={[s.hint, { textAlign: "center", fontSize: 14 }]}>
        {t(
          "Die App synchronisiert deine Völker und Einträge mit deinem Konto in der Cloud.",
          "Ульи и записи синхронизируются через облако.",
        )}
      </Text>
    </AccessPage>
  );
}

function AccountAction({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: "repeat" | "exit" | "trash";
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const color = icon === "trash" ? danger : disabled ? muted : ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        s.row,
        {
          minHeight: 52,
          borderTopWidth: 1,
          borderColor: line,
          paddingVertical: 8,
        },
        pressed && s.pressed,
      ]}
      onPress={onPress}
    >
      <Icon name={icon} size={20} color={color} />
      <Text style={[s.label, { color, fontSize: 16 }]}>{label}</Text>
    </Pressable>
  );
}

export function AccountSettings() {
  const current = useContext(account);
  const { t, phase, sync, data } = useApiary();
  if (!current) return null;
  return (
    <View style={[s.card, { gap: 0, paddingBottom: 6 }]}>
      <Text
        accessibilityRole="header"
        style={[s.title, { fontSize: 23, letterSpacing: -0.8 }]}
      >
        {t("Мой аккаунт", "Mein Konto")}
      </Text>
      <Text style={[s.hint, { marginTop: 4 }]}>{current.email}</Text>
      <View style={[s.row, { gap: 8, marginTop: 9, marginBottom: 14 }]}>
        <Icon
          name={
            phase === "synced"
              ? "cloud"
              : phase === "syncing"
                ? "repeat"
                : "offline"
          }
          color={phase === "synced" ? palette.leaf : muted}
          size={19}
        />
        <Text
          style={[
            s.hint,
            { flex: 1 },
            phase === "synced" && { color: palette.leaf },
          ]}
          accessibilityLiveRegion="polite"
        >
          {phase === "synced"
            ? t("Синхронизировано", "Synchronisiert")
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
      </View>
      <AccountAction
        icon="repeat"
        label={t("Синхронизировать", "Jetzt synchronisieren")}
        disabled={phase === "syncing"}
        onPress={sync}
      />
      {(__DEV__ || process.env.EXPO_PUBLIC_DODO_TEST === "1") &&
        (Platform.OS === "ios" || Platform.OS === "android") && (
          <AnnualPlan key={current.email} getToken={current.getToken} server={server} />
        )}
      <AccountAction
        icon="exit"
        label={t("Выйти", "Abmelden")}
        onPress={() => current.leave(false)}
      />
      <AccountAction
        icon="trash"
        label={t("Удалить аккаунт", "Konto löschen")}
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
      />
    </View>
  );
}
