import { AccountSettings } from "../Account";
import { useMemo, useState } from "react";
import {
  Alert,
  Keyboard,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router } from "expo-router";
import { palette } from "../../../app/lib/appearance";
import { hiveName, noteCounts } from "../../../app/lib/journal-sync";
import { createId, hiveCardLabel } from "../../../app/lib/hive-state";
import { useApiary } from "../store";
import {
  Button,
  FieldInput,
  Icon,
  Page,
  s,
  line,
  muted,
  honey,
  paper,
} from "../ui";

export default function Hives() {
  const { data, hive, save, t, displayName } = useApiary();
  const { width, fontScale, height } = useWindowDimensions();
  const counts = useMemo(() => noteCounts(data.notes), [data.notes]);
  const singleColumn = Math.min(width, 560) / fontScale < 316;
  const inset = width < 375 ? 12 : 15;
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const name = value.trim().replace(/\s+/g, " ");
  const fieldLabel = t("Номер или название", "Nummer oder Name");
  function add() {
    if (!name) return;
    if (
      data.hives.some((h) => hiveName(h).toLowerCase() === name.toLowerCase())
    )
      return Alert.alert(
        t("Такой улей уже есть.", "Dieses Volk gibt es bereits."),
      );
    const id = createId("hive");
    if (save({ hives: [...data.hives, { id, name }], selected: id })) {
      setAdding(false);
      setValue("");
      Keyboard.dismiss();
      router.navigate("/");
    }
  }
  return (
    <Page
      title={t("Пасека", "Völker")}
      refreshable
      picker={false}
      action={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            adding
              ? t("Отменить", "Abbrechen")
              : t("Добавить улей", "Volk hinzufügen")
          }
          style={({ pressed }) => [
            s.pill,
            s.row,
            {
              backgroundColor: adding ? "white" : honey,
              borderColor: adding ? line : honey,
              alignSelf: "center",
              opacity: pressed ? 0.7 : 1,
            },
          ]}
          onPress={() => setAdding(!adding)}
        >
          <Icon name={adding ? "close" : "plus"} size={20} />
          {!adding && <Text style={s.label}>{t("Добавить", "Neu")}</Text>}
        </Pressable>
      }
    >
      {adding && (
        <View style={s.card}>
          <FieldInput
            autoFocus
            accessibilityLabel={fieldLabel}
            returnKeyType="done"
            placeholder={fieldLabel}
            value={value}
            onChangeText={setValue}
            onSubmitEditing={add}
          />
          <Button
            icon="plus"
            label={t("Добавить улей", "Volk hinzufügen")}
            disabled={!name}
            onPress={add}
          />
        </View>
      )}
      <View
        style={[
          s.row,
          {
            backgroundColor: palette.disabled,
            padding: 4,
            borderRadius: 17,
            gap: 2,
          },
        ]}
      >
        {["Русский", "Deutsch"].map((language, i) => {
          const selected = data.german === (i === 1);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={language}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 44,
                justifyContent: "center",
                alignItems: "center",
                borderRadius: 14,
                backgroundColor: selected
                  ? "white"
                  : pressed
                    ? paper
                    : "transparent",
              })}
              onPress={() => save({ german: i === 1 })}
            >
              <Text
                style={[
                  s.label,
                  !selected && { color: muted, fontWeight: "500" },
                ]}
              >
                {language}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          rowGap: 12,
        }}
      >
        {data.hives.map((item) => {
          const active = item.id === hive.id;
          const name = displayName(item);
          const { label, title, summary } = hiveCardLabel(
            name,
            counts.get(item.id) ?? 0,
            data.german ? "de" : "ru",
          );
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={label + ", " + summary}
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                {
                  width: singleColumn ? "100%" : "48.25%",
                  minHeight: Math.min(104, Math.max(88, height * 0.12)),
                  borderRadius: 18,
                  borderWidth: active ? 2 : 1,
                  borderColor: active ? honey : line,
                  paddingHorizontal: active ? inset - 1 : inset,
                  paddingVertical: active ? 7 : 8,
                  backgroundColor: active ? palette.cream : "white",
                  justifyContent: "center",
                  gap: 7,
                },
                pressed && s.pressed,
              ]}
              onPress={() => {
                if (!save({ selected: item.id })) return;
                Keyboard.dismiss();
                router.navigate("/");
              }}
            >
              <View style={[s.row, { minHeight: 28, gap: 4 }]}>
                <Text
                  numberOfLines={singleColumn ? undefined : 3}
                  style={[
                    s.label,
                    {
                      flex: 1,
                      fontSize: name.length > 5 ? 16 : 21,
                      letterSpacing: -0.6,
                    },
                  ]}
                >
                  {title}
                </Text>
                {active && <Icon name="check" size={20} />}
              </View>
              <Text style={s.hint}>{summary}</Text>
            </Pressable>
          );
        })}
      </View>
      <AccountSettings />
    </Page>
  );
}
