import { useBetaAccount } from "./Account";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Modal,
  Pressable,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { File } from "expo-file-system";
import { useApiary } from "./store";
import { Button, FieldLabel, Icon, ink, s } from "./ui";
import { transcribe } from "./transcribe";

type Phase =
  | "starting"
  | "permission"
  | "recording"
  | "stopping"
  | "ready"
  | "sending"
  | "failed"
  | "silent"
  | "error";
const limit = 120;
function remove(uri: string | null) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    /* The OS may have evicted the cache file. */
  }
}
const resetMode = () =>
  setAudioModeAsync({ allowsRecording: false }).catch(() => {});

export function Dictation({
  name,
  next,
  onClose,
  onText,
}: {
  name: string;
  next: boolean;
  onClose: () => void;
  onText: (text: string) => void;
}) {
  const account = useBetaAccount();
  const { data, t } = useApiary();
  const [language, setLanguage] = useState<"de" | "ru">(
    data.german ? "de" : "ru",
  );
  const [phase, setPhase] = useState<Phase>("starting");
  const [seconds, setSeconds] = useState(0);
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    numberOfChannels: 1,
    bitRate: 64000,
  });
  const uri = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const started = useRef(false);
  const active = useRef(false);
  const closed = useRef(false);
  const startTime = useRef(0);

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      request.current?.abort();
      remove(uri.current);
      void resetMode();
    };
  }, []);

  async function start() {
    if (started.current) return;
    started.current = true;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (closed.current) return;
      if (!permission.granted) {
        setPhase("permission");
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      if (closed.current) {
        await resetMode();
        return;
      }
      await recorder.prepareToRecordAsync();
      if (closed.current || AppState.currentState === "background") {
        await recorder.stop();
        remove(recorder.uri);
        throw new Error("Interrupted");
      }
      recorder.record({ forDuration: limit + 1 });
      startTime.current = Date.now();
      active.current = true;
      setPhase("recording");
    } catch {
      await resetMode();
      if (!closed.current) setPhase("error");
    }
  }

  async function send() {
    if (!uri.current || request.current || closed.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPhase("sending");
    const timeout = setTimeout(() => controller.abort(), 75000);
    try {
      const token = await account?.getToken();
      if (account && !token) throw new Error("Session required");
      const text = await transcribe(
        uri.current,
        language,
        controller.signal,
        token ?? undefined,
      );
      if (closed.current) return;
      if (!text) {
        setPhase("silent");
        return;
      }
      closed.current = true;
      onText(text);
    } catch {
      if (!closed.current) setPhase("failed");
    } finally {
      clearTimeout(timeout);
      request.current = null;
    }
  }

  const keepRecording = useEffectEvent(() => {
    void stop("keep");
  });
  async function stop(action: "discard" | "send" | "keep") {
    if (!active.current) return;
    active.current = false;
    setPhase("stopping");
    try {
      await recorder.stop();
      uri.current = recorder.uri;
    } catch {
      remove(recorder.uri);
      uri.current = null;
    } finally {
      await resetMode();
    }
    if (closed.current) {
      remove(uri.current);
      return;
    }
    if (action === "discard") {
      onClose();
      return;
    }
    if (!uri.current) {
      setPhase("error");
      return;
    }
    if (action === "send") await send();
    else setPhase("ready");
  }

  useEffect(() => {
    if (phase !== "recording") return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") keepRecording();
    });
    const timer = setInterval(() => {
      if (!active.current) return;
      const elapsed = Math.floor((Date.now() - startTime.current) / 1000);
      setSeconds(Math.min(limit, elapsed));
      if (elapsed >= limit || !recorder.isRecording) keepRecording();
    }, 250);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [phase, recorder]);

  function cancel() {
    if (phase === "stopping") return;
    if (active.current) {
      void stop("discard");
      return;
    }
    closed.current = true;
    request.current?.abort();
    onClose();
  }
  const recording = phase === "recording";
  const waiting =
    phase === "sending" || phase === "starting" || phase === "stopping";
  const canSend =
    recording || phase === "failed" || phase === "ready" || phase === "silent";
  const status = {
    starting: t("Подготовка…", "Mikrofon wird vorbereitet…"),
    recording: t("Идёт запись", "Aufnahme läuft"),
    stopping: t("Завершение…", "Aufnahme wird beendet…"),
    ready: t("Запись остановлена", "Aufnahme beendet"),
    permission: t(
      "Разрешите доступ к микрофону в настройках.",
      "Bitte erlaube den Mikrofonzugriff in den Einstellungen.",
    ),
    sending: t("Распознаём речь…", "Sprache wird erkannt…"),
    error: t(
      "Не удалось записать звук. Попробуйте ещё раз.",
      "Aufnahme fehlgeschlagen. Bitte erneut versuchen.",
    ),
    failed: t(
      "Не удалось распознать речь. Проверьте интернет.",
      "Übertragung fehlgeschlagen. Bitte prüfe deine Verbindung.",
    ),
    silent: t(
      "Речь не распознана. Проверьте язык.",
      "Keine Sprache erkannt. Bitte prüfe die Sprache.",
    ),
  }[phase];
  return (
    <Modal
      transparent
      animationType={Platform.OS === "android" ? "none" : "fade"}
      onShow={start}
      onRequestClose={cancel}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#231b1166",
          justifyContent: "center",
          padding: 18,
        }}
      >
        <View
          style={[
            s.card,
            {
              maxHeight: "90%",
              width: "100%",
              maxWidth: 420,
              alignSelf: "center",
              padding: 0,
              borderRadius: 26,
            },
          ]}
        >
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
            <View style={{ alignItems: "center", gap: 8 }}>
              <Text style={s.hint}>
                {t("Улей", "Volk")} {name}
              </Text>
              <FieldLabel next={next} />
              <View
                style={{
                  backgroundColor: recording ? "#fbe6df" : "#fff0c8",
                  borderRadius: 32,
                  padding: 15,
                  marginTop: 8,
                }}
              >
                {waiting ? (
                  <ActivityIndicator size="large" color={ink} />
                ) : (
                  <Icon
                    name="mic"
                    color={recording ? "#b13522" : ink}
                    size={32}
                  />
                )}
              </View>
              <Text
                accessibilityLiveRegion="polite"
                style={[s.label, { textAlign: "center" }]}
              >
                {status}
              </Text>
              {canSend && (
                <Text style={[s.body, { fontVariant: ["tabular-nums"] }]}>
                  {Math.floor(seconds / 60)}:
                  {String(seconds % 60).padStart(2, "0")} / 2:00
                </Text>
              )}
            </View>
            {canSend && (
              <>
                <View style={[s.row, { justifyContent: "center" }]}>
                  {(["ru", "de"] as const).map((lang) => (
                    <Pressable
                      key={lang}
                      accessibilityRole="button"
                      accessibilityState={{ selected: language === lang }}
                      onPress={() => setLanguage(lang)}
                      style={[
                        s.row,
                        s.pill,
                        language === lang && {
                          backgroundColor: "#fff0c8",
                          borderColor: "#ffbe38",
                        },
                      ]}
                    >
                      <Text style={s.label}>
                        {lang === "de" ? "Deutsch" : "Русский"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={[s.hint, { textAlign: "center" }]}>
                  {t(
                    "Для распознавания запись отправляется в ElevenLabs через интернет.",
                    "Zur Texterkennung wird die Aufnahme über das Internet an ElevenLabs gesendet.",
                  )}
                </Text>
                <Button
                  icon={recording ? "stop" : "next"}
                  label={
                    recording
                      ? t("Стоп и отправить", "Stopp und übertragen")
                      : t("Отправить", "Übertragen")
                  }
                  onPress={() => (recording ? stop("send") : send())}
                />
              </>
            )}
            {phase === "permission" && (
              <Button
                icon="next"
                label={t("Открыть настройки", "Einstellungen öffnen")}
                onPress={() => {
                  cancel();
                  void Linking.openSettings();
                }}
              />
            )}
            <Pressable
              accessibilityRole="button"
              disabled={phase === "stopping"}
              onPress={cancel}
              style={{
                minHeight: 44,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Text style={s.label}>
                {canSend
                  ? t("Удалить запись", "Aufnahme verwerfen")
                  : t("Закрыть", "Schließen")}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
