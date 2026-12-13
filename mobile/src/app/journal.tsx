import { Text, View } from "react-native";
import { router } from "expo-router";
import { useApiary } from "../store";
import { Button, FieldLabel, Icon, line, Page, s } from "../ui";

export default function Journal() {
  const { notes, t } = useApiary();
  const date = new Intl.DateTimeFormat(t("ru-RU", "de-DE"), {
    dateStyle: "long",
  });
  const time = new Intl.DateTimeFormat(t("ru-RU", "de-DE"), {
    timeStyle: "short",
  });
  return (
    <Page refreshable title={t("Журнал", "Journal")}>
      {!notes.length && (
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
          <Text style={[s.label, { fontSize: 21, textAlign: "center" }]}>
            {t("Записей пока нет", "Noch keine Einträge")}
          </Text>
          <Text style={[s.hint, { textAlign: "center" }]}>
            {t(
              "Здесь появятся записи осмотров этого улья.",
              "Hier findest du alle Durchsichten für dieses Volk.",
            )}
          </Text>
          <Button
            icon="edit"
            label={t("Начать осмотр", "Durchsicht starten")}
            onPress={() => router.navigate("/")}
          />
        </View>
      )}
      {notes.map((note) => {
        const when = new Date(note.createdAt);
        return (
          <View key={note.id} style={[s.card, { gap: 14 }]}>
            <View
              style={[
                s.row,
                {
                  justifyContent: "space-between",
                  paddingBottom: 14,
                  borderBottomWidth: 1,
                  borderColor: line,
                },
              ]}
            >
              <Text style={[s.label, { fontSize: 19 }]}>
                {date.format(when)}
              </Text>
              <Text style={s.hint}>{time.format(when)}</Text>
            </View>
            {(["done", "next"] as const).map((field) =>
              note[field] ? (
                <View key={field} style={{ gap: 4 }}>
                  <FieldLabel next={field === "next"} />
                  <Text selectable style={[s.body, { marginLeft: 41 }]}>
                    {note[field]}
                  </Text>
                </View>
              ) : null,
            )}
          </View>
        );
      })}
    </Page>
  );
}
