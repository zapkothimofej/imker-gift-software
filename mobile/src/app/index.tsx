import { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  Pressable,
  Platform,
  Keyboard,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { createId } from "../../../app/lib/hive-state";
import { useApiary } from "../store";
import { Button, FieldLabel, honey, Icon, muted, Page, s } from "../ui";

import { Dictation } from "../Dictation";
const empty = { done: "", next: "" };
export default function Inspection() {
  const { t, hive, notes, save, data, displayName } = useApiary();
  const [drafts, setDrafts] = useState<Record<string, typeof empty>>({});
  const [target, setTarget] = useState<{
    field: keyof typeof empty;
    id: string;
    name: string;
  } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (focus !== "next") return;
    // Keep the action and the second field together above the keyboard.
    const reveal = () => scroll.current?.scrollToEnd({ animated: true });
    if (Keyboard.isVisible()) reveal();
    const subscription = Keyboard.addListener("keyboardDidShow", reveal);
    return () => subscription.remove();
  }, [focus]);
  const draft = drafts[hive.id] ?? empty;
  const done = draft.done.trim(),
    next = draft.next.trim();
  function submit() {
    if (!done && !next) return;
    const note = {
      id: createId("note"),
      hiveId: hive.id,
      done,
      next,
      createdAt: new Date().toISOString(),
    };
    if (save({ notes: [note, ...data.notes] })) {
      Keyboard.dismiss();
      setDrafts({ ...drafts, [hive.id]: empty });
      router.navigate("/journal");
    }
  }
  return (
    <Page scrollRef={scroll} title={t("Осмотр", "Durchsicht")}>
      {notes[0]?.next ? (
        <View
          style={[
            s.row,
            {
              alignItems: "flex-start",
              backgroundColor: "#fff0c8",
              borderRadius: 18,
              padding: 16,
            },
          ]}
        >
          <Icon name="bookmark" color="#915b08" size={20} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[s.label, { color: "#80520c", fontSize: 15 }]}>
              {t("План с прошлого осмотра", "Beim letzten Mal geplant")}
            </Text>
            <Text selectable style={s.body}>
              {notes[0].next}
            </Text>
          </View>
        </View>
      ) : null}
      {(["done", "next"] as const).map((field) => {
        const label =
          field === "done"
            ? t("Сделано", "Erledigt")
            : t("Следующий осмотр", "Nächste Durchsicht");
        return (
          <View
            key={field}
            style={[
              s.card,
              focus === field && {
                borderColor: honey,
                borderWidth: 2,
                padding: 17,
              },
            ]}
          >
            <View
              style={[
                s.row,
                { justifyContent: "space-between", marginVertical: -6 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <FieldLabel next={field === "next"} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Диктовать", "Diktieren") + ", " + label}
                onPress={() => {
                  Keyboard.dismiss();
                  setTarget({ field, id: hive.id, name: displayName(hive) });
                }}
                style={({ pressed }) => ({
                  width: 46,
                  height: 46,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 23,
                  backgroundColor:
                    Platform.OS !== "android" && pressed ? "#eda727" : honey,
                })}
              >
                <Icon name="mic" size={24} />
              </Pressable>
            </View>
            <TextInput
              multiline
              autoCorrect={false}
              cursorColor="#95610a"
              selectionColor="#c4860a"
              textAlignVertical="top"
              style={[s.body, { minHeight: 76, maxHeight: 154, paddingTop: 2 }]}
              accessibilityLabel={label}
              placeholderTextColor={muted}
              placeholder={
                field === "done"
                  ? t("Что сделали сегодня?", "Was hast du heute gemacht?")
                  : t("Что нужно проверить?", "Was möchtest du prüfen?")
              }
              onFocus={() => setFocus(field)}
              onBlur={() => setFocus(null)}
              value={draft[field]}
              onChangeText={(value) =>
                setDrafts((prev) => ({
                  ...prev,
                  [hive.id]: { ...(prev[hive.id] ?? empty), [field]: value },
                }))
              }
            />
          </View>
        );
      })}
      <Button
        label={t("Сохранить запись", "Eintrag speichern")}
        disabled={!done && !next}
        onPress={submit}
      />
      {target && (
        <Dictation
          name={target.name}
          next={target.field === "next"}
          onClose={() => setTarget(null)}
          onText={(text) => {
            const { id, field } = target;
            setDrafts((prev) => {
              const current = prev[id] ?? empty;
              const before = current[field];
              return {
                ...prev,
                [id]: {
                  ...current,
                  [field]:
                    before + (before && !/\s$/.test(before) ? " " : "") + text,
                },
              };
            });
            setTarget(null);
          }}
        />
      )}
    </Page>
  );
}
