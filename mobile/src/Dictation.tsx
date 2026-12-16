import { useBetaAccount } from "./Account";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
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
import Animated, { type SharedValue, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { voiceLevel, waveFrame } from "../../app/lib/voice-level";
import { File } from "expo-file-system";
import { AppModal } from "./AppModal";
import { palette } from "../../app/lib/appearance";
import { useApiary } from "./store";
import { Button, FieldLabel, honey, Icon, ink, s } from "./ui";
import { DictationLimit, transcribe } from "./transcribe";

type Phase =
  | "starting"
  | "permission"
  | "recording"
  | "stopping"
  | "ready"
  | "sending"
  | "limit"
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

const barCount = 31;

function WaveBar({ frame, index }: { frame: SharedValue<number[]>; index: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: 0.1 + frame.value[index] * 0.9 }],
    opacity: 0.45 + frame.value[index] * 0.55,
  }));
  return (
    <Animated.View
      style={[{ width: 4, height: 40, borderRadius: 2, backgroundColor: palette.rust }, style]}
    />
  );
}

function VoiceWave({ recorder }: { recorder: ReturnType<typeof useAudioRecorder> }) {
  const frame = useSharedValue(Array<number>(barCount).fill(0));
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const history = Array<number>((barCount + 1) / 2).fill(0);
    const timer = setInterval(() => {
      if (!recorder.isRecording) return;
      const level = voiceLevel(recorder.getStatus().metering);
      frame.value = withTiming(waveFrame(history, level), {
        duration: 100,
        easing: Easing.out(Easing.cubic),
      });
    }, 60);
    return () => clearInterval(timer);
  }, [frame, recorder, reduce]);
  if (reduce) return <Icon name="mic" color={palette.rust} size={32} />;
  return (
    <View style={{ flexDirection: "row", gap: 3, alignItems: "center" }}>
      {Array.from({ length: barCount }, (_, index) => (
        <WaveBar key={index} frame={frame} index={index} />
      ))}
    </View>
  );
}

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
    isMeteringEnabled: true,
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
    } catch (error) {
      if (!closed.current)
        setPhase(error instanceof DictationLimit ? "limit" : "failed");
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
    limit: t(
      "Диктовка временно недоступна. Закройте окно и введите текст вручную.",
      "Diktatlimit erreicht. Schließe das Fenster und tippe deine Notiz ein.",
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
    <AppModal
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
              <Text style={[s.hint, { textAlign: "center" }]}>
                {t("Улей", "Volk")} {name}
              </Text>
              <FieldLabel t={t} next={next} />
              <View
                style={{
                  backgroundColor: recording ? "transparent" : palette.cream,
                  borderRadius: 32,
                  width: recording ? "100%" : 64,
                  height: 64,
                  alignItems: "center",
                  justifyContent: "center",
                  marginTop: 8,
                }}
              >
                {recording ? (
                  <VoiceWave recorder={recorder} />
                ) : waiting ? (
                  <ActivityIndicator size="large" color={ink} />
                ) : (
                  <Icon
                    name="mic"
                    color={ink}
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
                      style={({ pressed }) => [
                        s.row,
                        s.pill,
                        {
                          flexShrink: 1,
                          justifyContent: "center",
                          alignSelf: "stretch",
                        },
                        language === lang && {
                          backgroundColor: palette.cream,
                          borderColor: honey,
                        },
                        pressed && s.pressed,
                      ]}
                    >
                      <Text style={[s.label, { textAlign: "center" }]}>
                        {lang === "de" ? "Deutsch" : "Русский"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={[s.hint, { textAlign: "center" }]}>
                  {t(
                    "Запись отправляется на сервер для распознавания речи.",
                    "Deine Aufnahme wird zur Spracherkennung an einen Server gesendet.",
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
              style={({ pressed }) => [s.quietButton, pressed && s.pressed]}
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
    </AppModal>
  );
}
