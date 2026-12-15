import { iconPaths as paths, palette } from "../../app/lib/appearance";
import { isDeleted } from "../../app/lib/journal-sync";
import { IntroTarget } from "./MedovaIntro";
import { HiveSheet } from "./HiveSheet";
import {
  useContext,
  useCallback,
  useState,
  type Ref,
  type ReactNode,
} from "react";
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
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { ApiaryArt } from "./ApiaryArt";
import { useApiary } from "./store";

export const { ink, paper, muted, honey, line, rust: danger } = palette;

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
    paddingHorizontal: 22,
    paddingVertical: 18,
    gap: 14,
    flexGrow: 1,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  divider: { height: 1, flex: 1, backgroundColor: palette.field },
  iconTarget: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  iconFace: {
    width: 35,
    height: 35,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: paper,
  },
  title: {
    fontFamily: "Vollkorn",
    fontSize: 34,
    letterSpacing: -1.45,
    color: ink,
  },
  card: {
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: line,
    backgroundColor: "white",
    gap: 10,
  },
  label: {
    fontFamily: "Onest",
    fontSize: 17,
    letterSpacing: -0.35,
    fontWeight: "600",
    color: ink,
    flexShrink: 1,
  },
  body: {
    fontFamily: "Onest",
    fontSize: 17,
    color: ink,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  hint: {
    fontFamily: "Onest",
    fontSize: 15,
    color: muted,
    lineHeight: 21,
    letterSpacing: -0.18,
  },
  focusedCard: { borderWidth: 2, borderColor: honey, padding: 17 },
  noteInput: {
    minHeight: 76,
    textAlignVertical: "top",
    paddingHorizontal: 0,
    paddingVertical: 2,
  },
  field: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.field,
    backgroundColor: palette.surface,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  quietButton: {
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 14,
    paddingHorizontal: 10,
  },
  pressed: { backgroundColor: "#f4eddd" },
  button: {
    backgroundColor: honey,
    minHeight: 56,
    borderRadius: 17,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  pill: {
    minHeight: 44,
    minWidth: 44,
    alignSelf: "flex-start",
    maxWidth: "100%",
    borderRadius: 24,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: line,
    backgroundColor: "white",
  },
});
export function FieldInput({
  invalid,
  style,
  ...props
}: TextInputProps & { invalid?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      placeholderTextColor={muted}
      cursorColor="#95610a"
      selectionColor="#c4860a"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        s.body,
        s.field,
        style,
        (focused || invalid) && {
          borderWidth: 2,
          paddingHorizontal: 15,
          paddingVertical: 10,
          borderColor: invalid ? danger : "#935618",
        },
      ]}
    />
  );
}

export function Button({
  label,
  disabled,
  onPress,
  icon,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
  icon?: keyof typeof paths;
}) {
  const color = disabled ? muted : ink;
  const glyph = icon && <Icon name={icon} color={color} size={20} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        s.row,
        disabled && { backgroundColor: palette.disabled },
        pressed && { backgroundColor: "#f4ad21" },
      ]}
    >
      {icon !== "next" && glyph}
      <Text style={[s.label, { color, fontSize: 16, textAlign: "center" }]}>
        {label}
      </Text>
      {icon === "next" && glyph}
    </Pressable>
  );
}
export function FieldLabel({
  t,
  next = false,
  compact = false,
}: {
  t: ReturnType<typeof useApiary>["t"];
  next?: boolean;
  compact?: boolean;
}) {
  const color = next ? "#875a13" : "#427054";
  return (
    <View style={[s.row, compact && { gap: 6 }]}>
      <View
        style={
          !compact && {
            backgroundColor: next ? palette.cream : "#e6f0df",
            padding: 6,
            borderRadius: 16,
          }
        }
      >
        <Icon
          name={next ? "next" : "check"}
          size={compact ? 16 : 19}
          color={color}
        />
      </View>
      <Text style={[s.label, compact && { fontSize: 15, color }]}>
        {next
          ? t("Следующий осмотр", "Nächste Durchsicht")
          : t("Сделано", "Erledigt")}
      </Text>
    </View>
  );
}
export function HiveList({ onSelect }: { onSelect: () => void }) {
  const { data, hive, save, t, displayName } = useApiary();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 360;
  const last = new Map<string, string>();
  for (const note of data.notes.filter((n) => !isDeleted(n)))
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
                backgroundColor: active ? palette.cream : "white",
              },
              pressed && s.pressed,
            ]}
            onPress={() => {
              if (save({ selected: h.id })) onSelect();
            }}
          >
            <Icon name="hive" color={active ? "#8e5500" : muted} />
            <View style={[!stacked && s.row, { flex: 1 }]}>
              <Text style={[s.label, !stacked && { flex: 1 }]}>
                {t("Улей", "Volk")} {displayName(h)}
              </Text>
              <Text style={[s.hint, { fontSize: 14 }]}>
                {visit
                  ? date.format(new Date(visit))
                  : t("Нет записей", "Keine Einträge")}
              </Text>
            </View>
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
  subtitle,
  children,
  picker = true,
  refreshable = false,
  scrollRef,
  action,
}: {
  title: string;
  subtitle?: string;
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
  const introHive = useContext(IntroTarget);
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
            <View style={{ flex: 1, gap: subtitle ? 4 : 12 }}>
              <Text accessibilityRole="header" style={s.title}>
                {title}
              </Text>
              {subtitle && <Text style={s.hint}>{subtitle}</Text>}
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
                    { paddingVertical: 6 },
                    pressed && s.pressed,
                  ]}
                >
                  <Icon name="hive" size={20} />
                  <Text numberOfLines={3} style={[s.label, { fontSize: 16 }]}>
                    {t("Улей", "Volk")} {displayName(hive)}
                  </Text>
                  <Icon name="down" size={17} />
                </Pressable>
              )}
            </View>
            {showArt && (
              <View collapsable={false} ref={introHive}>
                <ApiaryArt width={artWidth} />
              </View>
            )}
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
                <Text
                  accessibilityRole="header"
                  style={[s.title, { fontSize: 27, flexShrink: 1 }]}
                >
                  {t("Выбрать улей", "Volk auswählen")}
                </Text>
                <Pressable
                  accessibilityLabel={t("Закрыть", "Schließen")}
                  accessibilityRole="button"
                  onPress={() => setOpen(false)}
                  style={({ pressed }) => [
                    s.pill,
                    s.row,
                    { alignSelf: "center" },
                    pressed && s.pressed,
                  ]}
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
