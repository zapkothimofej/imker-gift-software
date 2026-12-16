import { useState } from "react";
import {
  Alert,
  Keyboard,
  Linking,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import * as Location from "expo-location";
import { WebView } from "react-native-webview";
import { mapHtml, readPin } from "../../app/lib/site-map";
import { moves, useSite } from "../../app/lib/sites";
import { type Point, type Hive } from "../../app/lib/hive-state";
import { useApiary } from "./store";
import { SiteSelect } from "./SiteSelect";
import { palette } from "../../app/lib/appearance";
import { Button, FieldInput, Icon, s } from "./ui";

async function gps() {
  if (!(await Location.requestForegroundPermissionsAsync()).granted)
    throw Error();
  const { coords } = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });
  return { lat: coords.latitude, lng: coords.longitude };
}
function SiteMap({
  point,
  german,
  pin,
}: {
  point: Point | null;
  german: boolean;
  pin: (p: Point) => void;
}) {
  const { height } = useWindowDimensions();
  const [source] = useState(() => ({
    html: mapHtml(point, german),
    baseUrl: "https://imker.thimofej.de/",
  }));
  return (
    <View
      style={{
        height: Math.min(275, Math.max(210, height * 0.25)),
        borderRadius: 14,
        overflow: "hidden",
      }}
    >
      <WebView
        source={source}
        originWhitelist={["*"]}
        applicationNameForUserAgent="ImkerLogbuch/1.0"
        onShouldStartLoadWithRequest={(r) =>
          r.url === "about:blank" || r.url === source.baseUrl
        }
        onMessage={(e) => {
          const p = readPin(e.nativeEvent.data);
          if (p) pin(p);
        }}
      />
      <View style={{ position: "absolute", bottom: 0, right: 0 }}>
        <Attribution />
      </View>
    </View>
  );
}
function Attribution() {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() =>
        Linking.openURL("https://www.openstreetmap.org/copyright").catch(() =>
          Alert.alert("OpenStreetMap"),
        )
      }
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: 10,
        paddingVertical: 5,
        backgroundColor: palette.surface,
        borderTopLeftRadius: 10,
      }}
    >
      <Text
        style={[
          s.hint,
          { color: palette.leaf, textDecorationLine: "underline" },
        ]}
      >
        © OpenStreetMap
      </Text>
    </Pressable>
  );
}
function Option({
  label,
  press,
  destructive = false,
  compact = false,
}: {
  label: string;
  press: () => void;
  destructive?: boolean;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={({ pressed }) => [
        s.quietButton,
        {
          backgroundColor: destructive ? "transparent" : "white",
          paddingVertical: 8,
        },
        compact && { flex: 1, paddingHorizontal: 5 },
        pressed && s.pressed,
      ]}
    >
      <Text
        style={[
          s.label,
          {
            textAlign: "center",
            color: destructive ? palette.rust : palette.ink,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function SiteEditor({ hive, close }: { hive: Hive; close: () => void }) {
  const { data, t, save, displayName } = useApiary();
  const f = useSite(hive, data.hives, data.german, gps);
  function commit(hives: Hive[]) {
    if (save({ hives })) close();
  }
  const [history, setHistory] = useState(false);
  const selected = f.sites.find(
    (site) =>
      site.name === f.name &&
      site.address === f.address &&
      site.point?.lat === f.point?.lat &&
      site.point?.lng === f.point?.lng,
  );
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 350;
  return (
    <View style={{ gap: 12 }}>
      <View style={s.row}>
        <Text
          accessibilityRole="header"
          style={[s.title, { fontSize: 24, letterSpacing: -0.6, flex: 1 }]}
        >
          {t("Место · Улей ", "Standort · Volk ")}
          {displayName(hive)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Закрыть", "Schließen")}
          style={s.iconTarget}
          onPress={close}
        >
          <Icon name="close" />
        </Pressable>
      </View>
      {f.sites.length > 0 && (
        <SiteSelect
          sites={f.sites}
          label={t("Выбрать место", "Standort auswählen")}
          selected={selected?.name}
          choose={(site) => {
            f.setName(site.name);
            f.choose(site);
          }}
        />
      )}
      <View style={{ gap: 5 }}>
        <Text style={s.label}>{t("Название", "Name")}</Text>
        <FieldInput
          accessibilityLabel={t("Название", "Name")}
          placeholder={t("Например, сад", "z. B. Garten")}
          maxLength={100}
          value={f.name}
          onChangeText={f.setName}
        />
      </View>
      <View style={{ gap: 5 }}>
        <Text style={s.label}>
          {t("Адрес (необязательно)", "Adresse (optional)")}
        </Text>
        <FieldInput
          accessibilityLabel={t("Адрес", "Adresse")}

          maxLength={500}
          value={f.address}
          onChangeText={f.typeAddress}
        />
        <Text style={s.hint}>
          {t(
            "Поиск через Photon от 3 символов",
            "Adresssuche über Photon ab 3 Zeichen",
          )}
        </Text>
      </View>
      {!!f.results.length && !f.map && <Attribution />}
      {f.results.map((r, i) => (
        <Option
          key={i}
          label={r.address}
          press={() => {
            Keyboard.dismiss();
            f.choose(r);
          }}
        />
      ))}
      <View style={{ flexDirection: narrow ? "column" : "row", gap: 8 }}>
        <Option
          compact={!narrow}
          label={t("Моё место", "GPS nutzen")}
          press={() => {
            Keyboard.dismiss();
            void f.locate();
          }}
        />
        <Option
          compact={!narrow}
          label={
            f.map
              ? t("Скрыть карту", "Karte schließen")
              : t("Карта", "Karte öffnen")
          }
          press={() => {
            Keyboard.dismiss();
            f.setMap(!f.map);
          }}
        />
      </View>
      {!!f.message && <Text style={s.hint}>{f.message}</Text>}
      {f.map && (
        <>
          <Text style={s.hint}>
            {t(
              "Коснитесь карты, чтобы поставить точку.",
              "Tippe auf die Karte für den Standort.",
            )}
          </Text>
          <SiteMap point={f.point} german={data.german} pin={f.pin} />
        </>
      )}
      {f.point && (
        <View
          style={[
            s.row,
            {
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 4,
              marginVertical: -6,
            },
          ]}
        >
          <Text
            selectable
            style={[s.hint, { fontSize: 16, fontVariant: ["tabular-nums"] }]}
          >
            {f.point.lat.toFixed(5)}, {f.point.lng.toFixed(5)}
          </Text>
          <Option
            destructive
            label={t("Убрать", "Entfernen")}
            press={() => f.pin(null)}
          />
        </View>
      )}
      <Button
        label={t("Сохранить", "Speichern")}
        disabled={!f.draft.name}
        onPress={() => commit(f.assign(f.draft))}
      />
      {f.current && (
        <Option
          destructive
          label={t("Отвязать место", "Zuordnung aufheben")}
          press={() => commit(f.assign(null))}
        />
      )}
      {!!moves(hive).length && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: history }}
          onPress={() => setHistory(!history)}
          style={[
            s.row,
            {
              borderTopWidth: 1,
              borderColor: palette.line,
              minHeight: 48,
              justifyContent: "space-between",
            },
          ]}
        >
          <Text style={s.label}>{t("История", "Standortverlauf")}</Text>
          <Icon name={history ? "up" : "down"} size={18} />
        </Pressable>
      )}
      {history &&
        moves(hive)
          .reverse()
          .map((c) => (
            <View key={c.id} style={{ gap: 4 }}>
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <Text style={s.label}>
                  {c.site?.name ?? t("Без места", "Ohne Standort")}
                </Text>
                <Text style={s.hint}>
                  {new Date(c.at).toLocaleDateString(data.german ? "de" : "ru")}
                </Text>
              </View>
              {!!c.site?.address && (
                <Text style={s.hint}>{c.site.address}</Text>
              )}
              {c.site?.point && (
                <Text style={s.hint}>
                  {[c.site.point.lat, c.site.point.lng]
                    .map((v) => v.toFixed(5))
                    .join(", ")}
                </Text>
              )}
            </View>
          ))}
    </View>
  );
}
