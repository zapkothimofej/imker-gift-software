import { HiveSheet } from "./HiveSheet";
import { useCallback, useState, type Ref, type ReactNode } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  RefreshControl,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { ApiaryArt } from "./ApiaryArt";
import { useApiary } from "./store";

const paths = {
  stop: "M6 6H18V18H6Z",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3",
  book: "M5 5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1-2-2ZM5 19q0-2 2-2h12M9 7h6M9 11h4",
  hive: "M2 8l10-6 10 6M4 7v13h16V7M4 11h16M4 15h16M10 18h4M3 20h18",
  edit: "M4 16 16.7 3.3a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4",
  down: "M6 9l6 6 6-6",
  close: "M6 6L18 18M6 18L18 6",
  bookmark: "M6 4Q6 3 7 3H17Q18 3 18 4V21L12 17L6 21Z",
  plus: "M5 12h14M12 5v14",
  check: "M4 12l5 5L20 6",
  next: "M4 12h16M14 6l6 6-6 6",
};
export const ink = "#29251e",
  paper = "#f8f6ef",
  muted = "#65645d",
  honey = "#ffbe38",
  line = "#e7e4db";
export function Icon({
  name,
  color = ink,
  size = 22,
}: {
  name: keyof typeof paths;
  color?: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={paths[name]}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  content: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    padding: 20,
    gap: 14,
    flexGrow: 1,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: {
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -1.3,
    color: ink,
  },
  card: {
    padding: 18,
    boxShadow: "0 2px 4px rgba(65,44,7,0.035)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: line,
    backgroundColor: "white",
    gap: 10,
  },
  label: {
    fontSize: 17,
    letterSpacing: -0.35,
    fontWeight: "600",
    color: ink,
    flexShrink: 1,
  },
  body: { fontSize: 17, color: ink, lineHeight: 24 },
  hint: { fontSize: 15, color: muted, lineHeight: 21 },
  button: {
    backgroundColor: honey,
    minHeight: 56,
    borderRadius: 18,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  pill: {
    minHeight: 44,
    alignSelf: "flex-start",
    maxWidth: "100%",
    borderRadius: 24,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: line,
    backgroundColor: "white",
  },
});
export function Button({
  label,
  disabled,
  onPress,
  icon = "check",
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
  icon?: keyof typeof paths;
}) {
  const color = disabled ? "#766f60" : ink;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        s.row,
        disabled && { backgroundColor: "#eae7dd" },
        Platform.OS !== "android" && pressed && { backgroundColor: "#f4ad21" },
      ]}
    >
      <Icon name={icon} color={color} size={20} />
      <Text style={[s.label, { color }]}>{label}</Text>
    </Pressable>
  );
}
export function FieldLabel({ next = false }: { next?: boolean }) {
  const { t } = useApiary();
  return (
    <View style={s.row}>
      <View
        style={{
          backgroundColor: next ? "#fff0c8" : "#e6f0df",
          padding: 6,
          borderRadius: 16,
        }}
      >
        <Icon
          name={next ? "next" : "check"}
          size={19}
          color={next ? "#945b05" : "#3f6938"}
        />
      </View>
      <Text style={s.label}>
        {next
          ? t("Следующий осмотр", "Nächste Durchsicht")
          : t("Сделано", "Erledigt")}
      </Text>
    </View>
  );
}
export function HiveList({ onSelect }: { onSelect: () => void }) {
  const { data, hive, save, t, displayName } = useApiary();
  const last = new Map<string, string>();
  for (const note of data.notes)
    if (!last.has(note.hiveId)) last.set(note.hiveId, note.createdAt);
  const date = new Intl.DateTimeFormat(t("ru-RU", "de-DE"), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return (
    <View style={[s.card, { padding: 0, gap: 0, overflow: "hidden" }]}>
      {data.hives.map((h, i) => {
        const active = h.id === hive.id;
        const visit = last.get(h.id);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            key={h.id}
            style={({ pressed }) => [
              s.row,
              {
                minHeight: 64,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                borderColor: line,
                backgroundColor:
                  Platform.OS !== "android" && pressed
                    ? "#f4eddd"
                    : active
                      ? "#fff3d4"
                      : "white",
              },
            ]}
            onPress={() => {
              if (save({ selected: h.id })) onSelect();
            }}
          >
            <Icon name="hive" color={active ? "#8e5500" : muted} />
            <Text style={[s.label, { flex: 1 }]}>
              {t("Улей", "Volk")} {displayName(h)}
            </Text>
            <Text style={[s.hint, { fontSize: 14 }]}>
              {visit
                ? date.format(new Date(visit))
                : t("Нет записей", "Keine Einträge")}
            </Text>
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: active ? honey : "transparent",
              }}
            >
              <Icon
                name={active ? "check" : "next"}
                color={active ? ink : muted}
                size={17}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Page({
  title,
  children,
  picker = true,
  refreshable = false,
  scrollRef,
  action,
}: {
  title: string;
  children: ReactNode;
  picker?: boolean;
  refreshable?: boolean;
  scrollRef?: Ref<React.ComponentRef<typeof ScrollView>>;
  action?: ReactNode;
}) {
  const { t, hive, displayName, phase, refresh, refreshing } = useApiary();
  const [open, setOpen] = useState(false);
  const closeSheet = useCallback(() => setOpen(false), []);
  const { width, fontScale, height } = useWindowDimensions();
  const artWidth = Math.min(154, Math.round(width * 0.37));
  const showArt = picker && width >= 355 && fontScale <= 1.12 && height > 640;
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={s.page}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollRef}
          refreshControl={
            refreshable && phase !== "local" ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                colors={[ink]}
                progressBackgroundColor={honey}
                tintColor={ink}
              />
            ) : undefined
          }
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={s.content}
        >
          <View style={[s.row, { marginBottom: 4 }]}>
            <View style={{ flex: 1, gap: 12 }}>
              <Text accessibilityRole="header" style={s.title}>
                {title}
              </Text>
              {picker && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    Keyboard.dismiss();
                    setOpen(true);
                  }}
                  style={({ pressed }) => [
                    s.row,
                    s.pill,
                    Platform.OS !== "android" &&
                      pressed && { backgroundColor: "#fff1cc" },
                  ]}
                >
                  <Icon name="hive" size={20} />
                  <Text numberOfLines={1} style={s.label}>
                    {t("Улей", "Volk")} {displayName(hive)}
                  </Text>
                  <Icon name="down" size={17} />
                </Pressable>
              )}
            </View>
            {showArt && <ApiaryArt width={artWidth} />}
            {action}
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
      {open && (
        <HiveSheet onClose={closeSheet}>
          <SafeAreaView
            edges={
              Platform.OS === "android"
                ? ["bottom", "left", "right"]
                : undefined
            }
            style={s.page}
          >
            <ScrollView contentContainerStyle={s.content}>
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <Text style={[s.title, { fontSize: 27, flexShrink: 1 }]}>
                  {t("Выбрать улей", "Volk auswählen")}
                </Text>
                <Pressable
                  accessibilityLabel={t("Закрыть", "Schließen")}
                  accessibilityRole="button"
                  onPress={() => setOpen(false)}
                  style={[s.pill, s.row]}
                >
                  <Icon name="close" size={18} />
                </Pressable>
              </View>
              <HiveList onSelect={() => setOpen(false)} />
            </ScrollView>
          </SafeAreaView>
        </HiveSheet>
      )}
    </SafeAreaView>
  );
}
