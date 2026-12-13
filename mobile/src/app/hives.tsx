import { AccountSettings } from "../Account";
import { useState } from "react";
import {
  Alert,
  Keyboard,
  Pressable,
  Platform,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { createId } from "../../../app/lib/hive-state";
import { useApiary } from "../store";
import { Button, Icon, HiveList, Page, s, muted, honey } from "../ui";

export default function Hives() {
  const { data, save, t } = useApiary();
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const name = value.trim().replace(/\s+/g, " ");
  function add() {
    if (!name) return;
    if (data.hives.some((h) => h.name.toLowerCase() === name.toLowerCase()))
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
              borderColor: adding ? "#e7e4db" : honey,
              opacity: Platform.OS !== "android" && pressed ? 0.7 : 1,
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
          <TextInput
            autoFocus
            style={[s.body, { minHeight: 44 }]}
            returnKeyType="done"
            placeholderTextColor={muted}
            placeholder={t("Номер или название", "Nummer oder Name")}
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
          { backgroundColor: "#eae7dd", padding: 4, borderRadius: 17, gap: 2 },
        ]}
      >
        {["Русский", "Deutsch"].map((language, i) => {
          const selected = data.german === (i === 1);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={language}
              style={{
                flex: 1,
                minHeight: 44,
                justifyContent: "center",
                alignItems: "center",
                borderRadius: 14,
                backgroundColor: selected ? "white" : "transparent",
              }}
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
      <HiveList
        onSelect={() => {
          Keyboard.dismiss();
          router.navigate("/");
        }}
      />
      <AccountSettings />
    </Page>
  );
}
