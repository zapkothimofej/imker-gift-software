# Imker Logbuch für iOS und Android

Im Ordner mobile mit Node 22.13 oder neuer aus der 22er-Reihe ausführen.

```sh
npm ci
npm start
```

Für die Entwicklung wird Metro benötigt. Der native Client speichert lokal in SQLite. Web und App verwenden [dasselbe Datenmodell](../app/lib/hive-state.ts) und [dieselbe Zusammenführung](../app/lib/journal-sync.ts). Bei derselben bestätigten Clerk-ID und freigeschaltetem Mobilzugang sehen beide das gemeinsame Kontojournal. Das lokale Testjournal bleibt getrennt. Import und Export sind in der Web-App verfügbar.

Unter **Völker** oder **Пасека** die Sprache wechseln. Ein Volk auswählen, unter Durchsicht mindestens ein Feld ausfüllen und speichern. Im Journal die Zuordnung prüfen. Beim erneuten Öffnen sollte die letzte geplante Aufgabe beim selben Volk erscheinen. Ungespeicherte Entwürfe bleiben nur während der Sitzung pro Volk erhalten.

```sh
npm run typecheck
npm run lint
npx expo export --platform ios
npx expo export --platform android
```

## Diktat

Das Mikrofon neben „Erledigt“ oder „Nächste Durchsicht“ startet die Aufnahme für dieses Feld. Die Diktiersprache folgt zunächst der Oberfläche und lässt sich vor der Übertragung ändern. Nach zwei Minuten oder beim Wechsel in den Hintergrund endet die Aufnahme. Erst „Stopp und übertragen“ oder „Übertragen“ sendet die Tondatei über die bestehende HTTPS-Route der Web-App an ElevenLabs. Dafür sind Internet und der serverseitige ElevenLabs-Schlüssel nötig. Die App erhält keinen Schlüssel.

Der Text ergänzt den Entwurf. Vor dem Speichern prüfen und bei Bedarf korrigieren. Bei einem Verbindungsfehler im offenen Fenster erneut übertragen oder die Aufnahme verwerfen. Ein Abbruch während der Übertragung kann bereits gesendete Daten nicht zurückholen. Die App legt keine Audiodateien im Journal ab.

## Clerk und geschlossene Beta

[Zugänge einrichten und testen](../docs/BETA.md). Der normale Start verwendet Clerk. Für das frühere lokale Testjournal ohne Anmeldung ist nur in der Entwicklung `EXPO_PUBLIC_BETA=0 npm start` möglich.

## Projekt und App-Symbole

Web und App verwenden [dieselben Farben und Symbolpfade](../app/lib/appearance.ts) sowie [dieselbe Wiese](../public/bienenwiese.webp). Für die Vorschau in Expo Go lädt die App die Schriften direkt aus [assets/fonts](assets/fonts). Die Dateien sind auch ohne Netz verfügbar. Onest 2.001 ist variabel, Vollkorn 5.001 enthält den für Überschriften verwendeten Schnitt mit Gewicht 640. Die Lizenzen liegen bei den Schriften.

Das [Expo-Projekt](https://expo.dev/accounts/imker-logbuch/projects/imker-journal) ist in [app.json](app.json) verknüpft. Es gehört zur Organisation `imker-logbuch`. Die Projekt-ID, die Update-Adresse und beide Paketkennungen gehören zur bestehenden Installation.

`npm run icons` im Projektstamm erstellt die Symbole aus dem Bienenstock der Web-App. Android nutzt zusätzlich eine transparente Vordergrundebene für unterschiedliche Iconformen. Ein neues Symbol und Änderungen an nativen Modulen wie `expo-system-ui` benötigen jeweils einen nativen Build. Die generierten Ordner für iOS und Android werden von Expo verwaltet.

Für Expo SDK 58 sind die Abhängigkeiten von `@expo/fingerprint` und `css-select` in [package.json](package.json) gezielt auf korrigierte Fassungen von `minimatch` und `css-what` festgelegt. Beim nächsten Update dieser Pakete die Ausnahmen prüfen. Getestet werden eine saubere Installation, der Projekt-Fingerprint, die SVG-Auswahl und die Exporte für beide Plattformen.

## Expo Go im lokalen Netz

Mit `npm run start:go` läuft die Vorschau des lokalen Testjournals auf Port 8133 mit Dateiüberwachung und Fast Refresh. Dieser Start benötigt keine Anmeldung und verwendet keine Cloud-Daten. Für die Beta mit Clerk weiterhin `npm start` verwenden. Bei einem Wechsel des Startmodus den vorherigen Server beenden und die App in Expo Go neu laden.
