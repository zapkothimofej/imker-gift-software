# Imker Logbuch für iPhone

In Xcode das Projekt `Imker.xcodeproj` öffnen, das Schema Imker und einen iPhone-Simulator wählen und mit ⌘R starten. Mindestversion ist iOS 17. Für ein Gerät in Xcode das passende Signing Team auswählen. Die Bundle-ID entspricht dem früheren Expo-Client. Das eingecheckte Projekt lässt sich nach Änderungen an den Targets oder neuen Quelldateien im Ordner `ios` mit `xcodegen generate` erneuern.

## Durchsicht

Ein Volk oben auswählen, schreiben oder diktieren und bis zu drei Fotos hinzufügen. Die App speichert Entwürfe pro Volk getrennt auf dem iPhone. Die Aufteilung in erledigte Arbeiten und nächste Schritte erfolgt lokal. Eine automatische Zuordnung lässt sich nach dem Speichern im Journal rückgängig machen. In den Einstellungen können Oberfläche und Diktiersprache getrennt zwischen Deutsch und Russisch wechseln.

Die Mikrofontaste nutzt ElevenLabs für die Live-Mitschrift. Bei Verbindungsproblemen kann die App die Aufnahme nach dem Stopp erneut zur Erkennung senden. Für die Übersetzung ins Deutsche werden nur nach Bestätigung russische Textfelder gesendet. Die Übersetzung bleibt eine vorübergehende Ansicht.

## Konto und Daten

Ohne Anmeldung bleibt das Journal in einer geschützten Datei auf dem Gerät. Unter Einstellungen öffnet sich die native Clerk-Anmeldung. **Mit angemeldetem Konto werden Einträge und Fotos mit dem echten Journal auf imker.thimofej.de abgeglichen.** Nach dem ersten erfolgreichen Abgleich übernimmt das eindeutig zugeordnete erste Konto lokale Einträge und Fotos einmalig. Bei unklarer Zuordnung oder einem anderen Konto fragt die App nach. Entwürfe bleiben lokal. Unter Konto → Lokales Journal kopieren ist die manuelle Übernahme weiterhin möglich. Die App speichert pro Konto eine eigene Datei, die nach dem Abmelden auf dem Gerät bleibt.

Der erste Kontoabruf braucht Internet. Bei späteren Änderungen speichert die App zuerst lokal und sendet den Verlauf an `/api/web/journal`. Nach einem Verbindungsabbruch versucht sie den Abgleich bei Netzrückkehr und im Vordergrund regelmäßig erneut. Das Wolkensymbol öffnet den Status. Zum Aktualisieren im Journal die Liste nach unten ziehen.

JSON-Sicherungen enthalten Klartext und Standortdaten, aber keine Bilddateien oder Entwürfe. Browserdaten können über die App „Dateien“ importiert werden. Für den Umzug mit Fotos das Konto im bisherigen Browser synchronisieren. Das Programm liest weder Safari- noch alte Expo-Daten direkt aus.

## Lokale Prüfung

Im Projektstamm `sh ios/Tests/check.sh` mit Swift 6 und Node ab 22.13 ausführen. Die Prüfung verwendet ein temporäres Verzeichnis, simulierte Serverantworten und die vorhandene Weblogik. Sie braucht keine Zugangsdaten. Die Webtests laufen mit `npm run test:logic`.
