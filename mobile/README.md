# Пасека für iOS und Android

Im Ordner mobile mit Node 22.13 oder neuer aus der 22er-Reihe ausführen.

```sh
npm ci
npm start
```

In Expo Go öffnen. Für die Entwicklung wird Metro benötigt. Das Journal nutzt lokal SQLite und teilt das Datenmodell aus ../app/lib/hive-state.ts mit der Web-App. Die Speicher sind getrennt. Es gibt noch keinen Import oder Export. Nur Testdaten verwenden.

Unter Пасека die Sprache wechseln. Ein Volk auswählen, unter Durchsicht mindestens ein Feld ausfüllen und speichern. Im Journal die Zuordnung prüfen. Beim erneuten Öffnen sollte die letzte geplante Aufgabe beim selben Volk erscheinen. Ungespeicherte Entwürfe bleiben nur während der Sitzung pro Volk erhalten.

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

## Expo Go im lokalen Netz

Mit `npm run start:go` läuft die Vorschau des lokalen Testjournals auf Port 8133 mit Dateiüberwachung und Fast Refresh. Dieser Start benötigt keine Anmeldung und verwendet keine Cloud-Daten. Für die Beta mit Clerk weiterhin `npm start` verwenden. Bei einem Wechsel des Startmodus den vorherigen Server beenden und die App in Expo Go neu laden.
