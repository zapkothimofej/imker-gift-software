import { useMemo, useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { AppModal } from "../AppModal";
import {
  createId,
  formatDate,
  type Note,
  type NoteAction,
} from "../../../app/lib/hive-state";
import { changeNote, previousTexts } from "../../../app/lib/journal-sync";
import { useApiary } from "../store";
import { Button, FieldLabel, Icon, line, Page, paper, s, muted } from "../ui";

export default function Journal() {
  const { notes, trash, t, data, hive, save } = useApiary();
  const originals = useMemo(
    () => new Map(data.notes.map((note) => [note.id, note])),
    [data.notes],
  );
  const [bin, setBin] = useState("");
  const [expanded, expand] = useState("");
  const [editing, edit] = useState<Note>();
  const [focus, setFocus] = useState<"done" | "next">();
  const [draft, setDraft] = useState({ done: "", next: "" });
  const inTrash = bin === hive.id && trash.length > 0;
  const locale = t("ru-RU", "de-DE");
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" });
  const cancel = t("Отмена", "Abbrechen");
  const dirty =
    editing && (draft.done !== editing.done || draft.next !== editing.next);

  function revise(note: Note, action: NoteAction) {
    const current = originals.get(note.id);
    if (!current || current.changes?.length !== note.changes?.length) {
      Alert.alert(
        t(
          "Запись изменилась. Откройте её заново.",
          "Eintrag wurde geändert. Bitte erneut öffnen.",
        ),
      );
      return false;
    }
    const updated = changeNote(current, action, createId("change"));
    return save({
      notes: data.notes.map((n) => (n.id === note.id ? updated : n)),
    });
  }
  function close() {
    if (!dirty) return edit(undefined);
    Alert.alert(t("Отменить изменения?", "Änderungen verwerfen?"), undefined, [
      { text: cancel, style: "cancel" },
      {
        text: t("Отменить изменения", "Verwerfen"),
        style: "destructive",
        onPress: () => edit(undefined),
      },
    ]);
  }
  return (
    <Page refreshable title={t("Журнал", "Journal")}>
      {trash.length > 0 && (
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [s.row, s.pill, pressed && s.pressed]}
          onPress={() => setBin(inTrash ? "" : hive.id)}
        >
          <Icon name={inTrash ? "book" : "trash"} size={18} />
          <Text style={s.label}>
            {inTrash
              ? t("Назад к записям", "Zurück zu den Einträgen")
              : t("Корзина", "Papierkorb") + " (" + trash.length + ")"}
          </Text>
        </Pressable>
      )}
      {!notes.length && !inTrash && (
        <View style={[s.card, { padding: 24, gap: 16 }]}>
          <View
            style={{
              alignSelf: "center",
              backgroundColor: "#fff0c8",
              borderRadius: 25,
              padding: 12,
            }}
          >
            <Icon name="book" size={26} />
          </View>
          <Text
            style={[
              s.title,
              { fontSize: 24, letterSpacing: -0.8, textAlign: "center" },
            ]}
          >
            {trash.length
              ? t("Все записи в корзине", "Alle Einträge im Papierkorb")
              : t("Записей пока нет", "Noch keine Einträge")}
          </Text>
          <Text style={[s.hint, { textAlign: "center" }]}>
            {trash.length
              ? t(
                  "Откройте корзину, чтобы вернуть запись.",
                  "Im Papierkorb kannst du sie wiederherstellen.",
                )
              : t(
                  "Добавьте первый осмотр этого улья.",
                  "Halte die erste Durchsicht dieses Volkes fest.",
                )}
          </Text>
          <Button
            icon="edit"
            label={t("Начать осмотр", "Durchsicht starten")}
            onPress={() => router.navigate("/")}
          />
        </View>
      )}
      {(inTrash ? trash : notes).map((note) => {
        const timestamp = formatDate(note.createdAt);
        const history = note.changes
          ? previousTexts(originals.get(note.id)!)
          : [];
        return (
          <View
            key={note.id}
            style={[
              s.card,
              { gap: 10 },
              !inTrash &&
                history.length > 0 &&
                expanded !== note.id && { paddingBottom: 6 },
            ]}
          >
            <View
              style={[
                s.row,
                { gap: 0, marginRight: -6 },
                !inTrash && { marginVertical: -7 },
              ]}
            >
              <Text style={[s.label, { flex: 1 }]} accessibilityRole="header">
                {timestamp}
              </Text>
              {!inTrash && (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      t("Изменить запись ", "Eintrag bearbeiten vom ") +
                      timestamp
                    }
                    style={s.iconTarget}
                    onPress={() => {
                      setFocus(undefined);
                      edit(note);
                      setDraft({ done: note.done, next: note.next });
                    }}
                  >
                    {({ pressed }) => (
                      <View style={[s.iconFace, pressed && s.pressed]}>
                        <Icon name="edit" size={19} />
                      </View>
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      t("Удалить запись ", "Eintrag löschen vom ") + timestamp
                    }
                    style={s.iconTarget}
                    onPress={() =>
                      Alert.alert(
                        t("Удалить запись?", "Eintrag löschen?"),
                        t(
                          "Запись можно восстановить из корзины этого улья.",
                          "Du kannst den Eintrag im Papierkorb dieses Volkes wiederherstellen.",
                        ),
                        [
                          { text: cancel, style: "cancel" },
                          {
                            text: t("В корзину", "In den Papierkorb"),
                            style: "destructive",
                            onPress: () => revise(note, { kind: "delete" }),
                          },
                        ],
                      )
                    }
                  >
                    {({ pressed }) => (
                      <View style={[s.iconFace, pressed && s.pressed]}>
                        <Icon name="trash" size={18} />
                      </View>
                    )}
                  </Pressable>
                </>
              )}
            </View>
            {(["done", "next"] as const).map((field) =>
              note[field] ? (
                <View key={field} style={{ gap: 4 }}>
                  <FieldLabel compact t={t} next={field === "next"} />
                  <Text selectable style={s.body}>
                    {note[field]}
                  </Text>
                </View>
              ) : null,
            )}
            {inTrash ? (
              <Button
                label={t("Восстановить", "Wiederherstellen")}
                onPress={() => {
                  if (revise(note, { kind: "restore" }) && trash.length === 1)
                    setBin("");
                }}
              />
            ) : (
              history.length > 0 && (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: expanded === note.id }}
                    style={({ pressed }) => [
                      s.row,
                      {
                        minHeight: 44,
                        justifyContent: "space-between",
                        borderTopWidth: 1,
                        borderColor: line,
                      },
                      pressed && s.pressed,
                    ]}
                    onPress={() => expand(expanded === note.id ? "" : note.id)}
                  >
                    <Text style={[s.hint, { flexShrink: 1 }]}>
                      {t("Предыдущие версии", "Frühere Versionen")} (
                      {history.length})
                    </Text>
                    <Icon
                      name={expanded === note.id ? "up" : "down"}
                      size={18}
                      color={muted}
                    />
                  </Pressable>
                  {expanded === note.id &&
                    history.map((v, i) => (
                      <View
                        key={i}
                        style={[s.card, { backgroundColor: paper }]}
                      >
                        <Text style={s.hint}>
                          {new Date(v.at).toLocaleString(locale)}
                        </Text>
                        {!!v.done && (
                          <Text style={s.body}>
                            {t("Сделано", "Erledigt")} · {v.done}
                          </Text>
                        )}
                        {!!v.next && (
                          <Text style={s.body}>
                            {t("Следующий осмотр", "Nächste Durchsicht")} ·{" "}
                            {v.next}
                          </Text>
                        )}
                        <Button
                          label={t(
                            "Вернуть эту версию",
                            "Version wiederherstellen",
                          )}
                          onPress={() => {
                            if (
                              revise(note, {
                                kind: "edit",
                                done: v.done,
                                next: v.next,
                              })
                            )
                              expand("");
                          }}
                        />
                      </View>
                    ))}
                </>
              )
            )}
          </View>
        );
      })}
      {editing && (
        <AppModal animationType="slide" onRequestClose={close}>
          <Page
            picker={false}
            title={t("Изменить запись", "Eintrag bearbeiten")}
            subtitle={date.format(new Date(editing.createdAt))}
          >
            {(["done", "next"] as const).map((field) => (
              <View
                key={field}
                style={[s.card, focus === field && s.focusedCard]}
              >
                <FieldLabel t={t} next={field === "next"} />
                <TextInput
                  multiline
                  autoCorrect={false}
                  cursorColor="#95610a"
                  selectionColor="#c4860a"
                  accessibilityLabel={
                    field === "done"
                      ? t("Сделано", "Erledigt")
                      : t("Следующий осмотр", "Nächste Durchsicht")
                  }
                  style={[s.body, s.noteInput, { minHeight: 86 }]}
                  value={draft[field]}
                  onFocus={() => setFocus(field)}
                  onBlur={() => setFocus(undefined)}
                  onChangeText={(value) =>
                    setDraft((prev) => ({ ...prev, [field]: value }))
                  }
                />
              </View>
            ))}
            <Button
              label={t("Сохранить изменения", "Änderungen speichern")}
              disabled={!dirty || !(draft.done.trim() || draft.next.trim())}
              onPress={() => {
                if (
                  revise(editing, {
                    kind: "edit",
                    done: draft.done.trim(),
                    next: draft.next.trim(),
                  })
                )
                  edit(undefined);
              }}
            />
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [s.quietButton, pressed && s.pressed]}
              onPress={close}
            >
              <Text style={s.label}>{cancel}</Text>
            </Pressable>
          </Page>
        </AppModal>
      )}
    </Page>
  );
}
