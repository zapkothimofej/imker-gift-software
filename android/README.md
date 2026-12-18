# Imker Logbuch für Android

Die Android-App ist ein eigenständiges Gradle-Projekt. In Android Studio diesen Ordner öffnen. Die App nutzt Kotlin, Jetpack Compose Foundation mit eigenen Bedienelementen nach dem Webdesign, Room und Clerk. Sie läuft ab Android 10. Das Android SDK muss Plattform 37 enthalten. Für die lokale Prüfung wurden JDK 21 und der eingecheckte Gradle Wrapper verwendet.

## Bauen und prüfen

Im Ordner `android` mit gesetztem `ANDROID_HOME` ausführen.

```sh
./gradlew assembleDebug lintDebug
node check.mjs
./gradlew assembleRelease
```

Der Debug-Build hat die Endung `.debug` und einen eigenen Speicher. Die Kompatibilitätsprüfung benötigt Node mit TypeScript-Unterstützung und die Webdateien aus diesem Repository. Sie vergleicht die deutschen und russischen Diktat- und Suchbeispiele mit der Weblogik und prüft ein Journal auf dem Weg von Web zu Android und zurück. Sie benötigt kein Benutzerkonto.

Der Release-Build verwendet den vorhandenen lokalen Beta-Schlüssel, sofern eingerichtet. Die signierte APK liegt unter `build/outputs/apk/release/Imker-release.apk`. Vor der Weitergabe Paketkennung, Versionscode und Zertifikat mit der bisherigen Beta vergleichen. Niemals eine alte Installation zur Behebung eines Signaturfehlers deinstallieren, solange ungesicherte Daten darauf liegen.

## Daten und Wechsel von der Beta

- Ohne Konto bleiben Journal und Entwürfe lokal. Beim ersten Start prüft die App den lokalen Schlüssel in der früheren Expo-SQLite-Datenbank. Sie verändert diese Datenbank nicht.
- Angemeldete Nutzer greifen auf dasselbe Journal wie Web und iOS zu. Der erste Abruf braucht Internet. Bei aktiver App erfolgt der Abgleich nach Änderungen und regelmäßig im Vordergrund. Bei Fehlern bleiben lokale Änderungen erhalten. Nach Abmeldung bleibt der kontospezifische Speicher auf dem Gerät.
- Für noch nicht abgeglichene Daten der alten Android-Beta unter Einstellungen → Konto den Import der früheren Beta wählen. Die App ermittelt die passende Konto-ID über die authentifizierte Beta-Schnittstelle. Der Import der früheren Beta verlangt eine Bestätigung.
- Nach dem ersten erfolgreichen Abgleich kopiert die App lokale Einträge und Fotos in das erste eindeutig zugeordnete Konto. Bei anderen Konten oder unklarer Zuordnung fragt sie vorher. Lokale Originale und Entwürfe bleiben erhalten. Konflikte beim Kopieren erzeugen getrennte Einträge. Bei einer mehrdeutigen Fotozuordnung stoppt die Übernahme.
- Die JSON-Sicherung enthält auch Standorte und frühere Textversionen im Klartext. Bilddateien und Entwürfe sind nicht enthalten. Vor einem Gerätewechsel die Fotos über das Konto abgleichen.
- Die Diktierfunktion übermittelt Ton an ElevenLabs. Bei einem Verbindungsfehler versucht die App die Erkennung über die bestehende Transkriptionsschnittstelle. Die Aufnahmedauer ist auf drei Minuten begrenzt. Überschreitet die WAV-Datei 4 MB, wird nur für die Ersatzerkennung die Abtastrate auf 8 kHz gesenkt. Die Aufteilung auf beide Felder findet lokal statt. Übersetzung erfolgt nach Bestätigung.

## Praxistest vor Verteilung

Auf einem echten Android-Gerät mit Testkonto Anmeldung, bestehende Beta-Daten, Kamera, Mikrofon und Übersetzung prüfen. Einträge offline anlegen, die App neu starten und danach mit Web und iOS abgleichen. Auch parallele Änderungen, Bilder, Entwürfe und den Wechsel zwischen Konten prüfen. Eine erfolgreiche Update-Installation allein belegt keine vollständige Migration.

## Abgleich mit der mobilen Webapp

Neue lokale Journale beginnen wie die Webapp mit acht nummerierten Völkern. Bestehende Journale bleiben unverändert. Konto und Sicherungen liegen unter Einstellungen → Konto. Die Hilfe zeigt das Beispiel für die Durchsicht. Der Installationshinweis für den Browser entfällt auf Android.

Ein neuer Standort kann über GPS oder die Karte gewählt werden. Ab drei Zeichen lässt sich die Adresse gezielt über Photon suchen. Die Eingabe allein löst keine Adresssuche aus. Das Öffnen der Karte lädt Kartenausschnitte von OpenStreetMap. GPS wird erst auf Wunsch angefordert.

Für einen leeren Teststand ohne Löschen bestehender App-Daten kann ein separater Debug-Build mit `./gradlew assembleDebug -PdebugSuffix=.parity` erstellt werden.

## Typografie und Zustände

Die App verwendet dieselbe variable Allo-Schrift wie die geladene Webansicht. Die optische Größe folgt der jeweiligen CSS-Schriftgröße im Bereich 9 bis 32. Die Rundung ist auf 50 gesetzt. Android berücksichtigt die vom Nutzer gewählte Systemschriftgröße.

Für den visuellen Vergleich eignen sich 411 × 838 Punkte ohne Systemleisten. Bei der Webapp erst nach dem Laden von Allo vergleichen. Die Hilfe zeigt ein interaktives Beispieldiktat ohne Mikrofon und speichert keine echten Einträge. Für die Anmeldeansicht bestimmt die öffentliche Clerk-Konfiguration, welche Anmeldemethoden erscheinen.

Bei der Prüfung auch die Aufteilung eines gesprochenen Entwurfs nach Neustart, Übersetzungsbestätigung, erfolglose Suche, leeren Papierkorb nach Wiederherstellung, frühere Versionen und Abbruch der Spracherkennung einbeziehen.

## Google Play

Im Android-Ordner mit JDK 21 und gesetztem ANDROID_HOME zuerst `node check.mjs`, dann `./gradlew bundleRelease assembleRelease lintRelease` ausführen. Für die Prüfung aus dem Repository-Stamm `BUNDLETOOL_JAR` auf die [offizielle bundletool-all-JAR](https://github.com/google/bundletool/releases/tag/1.18.3) setzen oder sie als `android/build/play-tools/bundletool.jar` bereitstellen. Die Prüfung erwartet das aktuelle lokale Beta-Zertifikat. Bei einem genehmigten Schlüsselwechsel den Vergleich aktualisieren.

`node scripts/play-check.mjs` prüft das signierte Bundle, Manifest, Version, unerwünschte Berechtigungen, 16-KB-Verpackung sowie Store-Bilder und Textlängen. Mit `--live` werden zusätzlich öffentliche Support-, Impressums- und Löschseiten abgerufen. Der separate [Ablauf für die Play Console](../docs/GOOGLE-PLAY.md) hält Voraussetzungen und offene Gerätetests fest.
