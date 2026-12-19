# Imker Logbuch für Google Play

Stand 18. Dezember 2026 · Android 0.2.6 (10) · Kandidat für den internen Test

## Was jetzt zählt

Die [Play Console](https://play.google.com/console/) zeigt das persönliche Konto **Imker Software**. Google prüft die Ausweisdokumente und benachrichtigt den Kontoinhaber per E-Mail. Die Telefonnummern lassen sich laut Konsole erst nach Freigabe bestätigen. „Create app“ bleibt bis zum Abschluss der Kontoprüfungen gesperrt. Die App selbst befindet sich noch in keiner Google-Prüfung. Das Konto wurde nicht umbenannt.

1. Jetzt 15 bis 20 freiwillige Android-Tester ansprechen. Die zusätzlichen Personen sind ein Puffer. Einladung und Testprotokoll stehen in GOOGLE-PLAY-TEST.md. Keine privaten Adressen im Repository sammeln.
2. Nach Googles E-Mail die Telefonnummern verifizieren. Falls die Gerätebestätigung noch aussteht, als Kontoinhaber in der mobilen Play Console ein echtes, nicht gerootetes Gerät ab Android 10 verwenden. Die Startseite zeigte dafür keine separate offene Aufgabe. [Gerätebestätigung](https://support.google.com/googleplay/android-developer/answer/14316361?hl=de)
3. App anlegen. Den öffentlichen Entwicklernamen vor der Veröffentlichung kontrollieren. Die App heißt „Imker Logbuch“. Das Konto zeigt „Imker Software“.
4. Signaturweg vor dem ersten Upload festlegen. Danach mit einem internen Test beginnen. Google-Anmeldung, Installationsupdate und Pre-Launch-Bericht prüfen. Für eine geänderte Datei nach dem ersten Upload einen neuen Versionscode verwenden.
5. Die offenen Punkte unten abschließen. Erst dann den geschlossenen Test starten, Länder und Testergruppe einrichten und den tatsächlichen Teilnahmelink verteilen.
6. Mindestens 12 Personen müssen zum Antragszeitpunkt seit mindestens 14 Tagen ununterbrochen am geschlossenen Test teilnehmen. Einladungen allein reichen nicht. Die bisherige APK-Verteilung, der interne Test und die Kontoprüfung zählen dafür nicht. Danach Produktionszugriff mit echten Testbelegen beantragen. Es gibt keine automatische Veröffentlichung. [Testanforderungen](https://support.google.com/googleplay/android-developer/answer/14151465?hl=de)

## Eingaben für die Konsole

| Feld | Wert oder Vorschlag |
| --- | --- |
| App, Standardsprache | Imker Logbuch · Deutsch (Deutschland) |
| Weitere Übersetzung | Дневник пчеловода · Russisch |
| Typ und Kategorie | App · Produktivität |
| Preis im Test | Kostenlos. Kein Checkout oder Premium-Angebot im Android-Build |
| Paket | `de.zapkothimofej.imkerjournal` |
| Release | 0.2.6 (10) · Android 10 oder höher · Ziel-API 36 |
| Support-E-Mail | imkerlogbuch@gmail.com · Empfang und Bearbeitung noch bestätigen |
| Website | https://imker.thimofej.de/ |
| Datenschutz | https://imker.thimofej.de/daten |
| Kontolöschung | https://imker.thimofej.de/daten#konto-loeschen |
| Support und Impressum | https://imker.thimofej.de/support und https://imker.thimofej.de/impressum |
| Werbung und Werbe-ID | Keine Werbung im geprüften Android-Ablauf. Das Bundle deklariert keine AD_ID |
| App-Zugriff | Teilweise eingeschränkt. Journal ohne Login nutzbar. Konto für Abgleich, Cloud-Versionen und Kontolöschung |
| Zielgruppe | Hobbyimker und Imkerbetriebe. Keine Ausrichtung auf Kinder. Altersgruppen anhand der tatsächlichen Zielgruppe festlegen |
| Inhaltsbewertung | Fragebogen für eine Produktivitäts-App. Private Texte und Fotos, kein öffentlicher Feed, kein Chat, kein Glücksspiel, keine Käufe. Einstufung durch IARC abwarten |
| Weitere Erklärungen | Keine Nachrichten-, Behörden-, Finanz- oder Gesundheits-App. Kein Hintergrundstandort. Länder, Rechte, EU-Händlerstatus und öffentliche Kontaktdaten durch den Anbieter bestätigen |

Die Texte stehen in STORE-TEXTE.md. Für Google jeweils Name, Kurzbeschreibung und Beschreibung übernehmen. Untertitel und Apple-Suchbegriffe entfallen. Die kurzen Texte haben 76 und 79 von 80 Zeichen. Das Symbol ist eine 512 × 512 große RGBA-PNG. Je Sprache gibt es eine Grafik mit 1024 × 500 und drei Telefonbilder mit 1440 × 2560 Pixeln. Keine Tablet-Aufnahmen vortäuschen. [Feldgrenzen](https://support.google.com/googleplay/android-developer/answer/9859152?hl=de) · [Bildvorgaben](https://support.google.com/googleplay/android-developer/answer/9866151?hl=de) · [Ziel-API](https://developer.android.com/google/play/requirements/target-sdk)

### Versionshinweise zum Kopieren

**Deutsch**

Halte deine Durchsichten mit Text und Fotos fest. Dein letzter Plan ist beim nächsten Besuch wieder da. Adressen kannst du von Hand eintragen oder gezielt suchen. Unter Einstellungen findest du Hilfe und kannst uns Feedback geben.

**Русский**

Записывайте результаты осмотров и добавляйте фотографии. При следующем осмотре вы увидите прошлый план. Адрес можно ввести вручную или найти через поиск. В настройках можно открыть справку и отправить отзыв.

## Vor dem ersten Upload

Das AAB trägt die bisherige Beta-Signatur. Google trennt Uploadschlüssel und App-Signaturschlüssel. Wer die bisherige signierte Beta ohne Neuinstallation aktualisieren soll, braucht eine kompatible **App-Signatur**. Nur den Uploadschlüssel gleich zu lassen genügt nicht. Vor der ersten Einrichtung für die bestehende Beta den bisherigen Schlüssel als App-Signaturschlüssel über Googles vorgesehenen verschlüsselten Export prüfen und einen getrennten Uploadschlüssel vorsehen. Keine Schlüssel per Mail oder im ZIP weitergeben. Bei einem separaten Uploadschlüssel das AAB damit neu signieren und den erwarteten Fingerabdruck im Prüfskript anpassen.

- Aktueller SHA-256 `8C:D6:DC:68:0C:63:EF:2B:3F:7C:21:C5:D4:92:2D:DB:B4:CD:34:3D:E6:48:20:DC:43:1E:E8:29:55:38:C0:DC`
- Aktueller SHA-1 `52:91:E7:D9:11:66:9D:6E:CC:69:45:BF:A2:7B:8B:4D:29:FC:63:88`
- Nach Einrichtung die von Play ausgelieferte Signatur in der App-Integrität ablesen. Paket und Fingerabdrücke für Clerk und gegebenenfalls Google OAuth abgleichen. Rückkehr aus dem Browser auf einer Play-Installation testen.
- Alte Debug-Installationen können abweichend signiert sein. Vor einer Deinstallation Entwürfe als Einträge speichern, Sicherung exportieren und Fotos auf einem zweiten Gerät prüfen. JSON enthält keine Bilddateien.

[Android-Signaturen](https://developer.android.com/studio/publish/app-signing) · [Updates](https://developer.android.com/google/play/app-updates)

## Offene Freigabepunkte

- **Live-Webseiten und Backend**. Am 18.12. lieferten Support und Impressum 404. Die Datenschutzseite war erreichbar und enthielt die Kontaktadresse, aber der Löschanker fehlte. Lokal funktionieren alle drei Seiten. Webstand samt Lösch-API kontrolliert bereitstellen, dann `node scripts/play-check.mjs --live` ausführen und die Links ausgeloggt öffnen. Das Skript kontrolliert die Seiten, keine Kontodaten. Den Backend-Löschweg separat mit einem entbehrlichen Konto über zwei Geräte prüfen. [Google zur Kontolöschung](https://support.google.com/googleplay/android-developer/answer/13327111?hl=de)
- **Prüferzugang**. Android zeigt Google und E-Mail-Code. Ein Code an unser privates Postfach funktioniert für Prüfer nicht. Einen separaten wiederverwendbaren Zugang ohne OTP-Abhängigkeit mit synthetischen Testdaten einrichten und von einem neuen Gerät testen. Kein fest verdrahteter Code. Zugangsdaten ausschließlich im privaten App-Zugriffsfeld hinterlegen. Gesondertes Konto für die Löschprüfung vorsehen. Englische Anleitung in STORE-TEXTE.md. [Zugangsvorgaben](https://support.google.com/googleplay/android-developer/answer/15748846)
- **Datensicherheit**. DATENSCHUTZ-STORE.md als Arbeitsblatt nutzen. Optionale Daten umfassen Konto, Journaltexte, Fotos, präzise und ungefähre Standorte, Sprachaufnahmen und Übersetzungstexte. Das Diktat geht an ElevenLabs, bei Wiederholung über Vercel. Adressen gehen in Android erst nach Antippen der Suche an Photon. Die Karte lädt OpenStreetMap. Clerk- und Hostingprotokolle, Drittanbieterrollen, Aufbewahrung, Backupfristen, Trainingsnutzung und Übermittlungen anhand der echten Verträge klären. Die App blockiert Klartextverkehr. Keine pauschale Zusage zu Weitergabe oder flüchtiger Verarbeitung. [Datensicherheit](https://support.google.com/googleplay/android-developer/answer/10787469?hl=de)
- **Geräte**. Auf einem echten Telefon und einem Gerät mit 16-KB-Speicherseiten Installation, Offline-Neustart, Anmeldeabbruch, Foto, GPS, Mikrofon, Diktat, Übersetzung, Sync und endgültige Löschung prüfen. Für den Umstieg von der alten Expo-Beta zusätzlich deren Datenübernahme testen. [16-KB-Prüfung](https://developer.android.com/guide/practices/page-sizes)

## Nachweise für diesen Build

Lokal bestanden 21 Android-Tests, 206 Diktat- und 180 Suchvergleiche, Release-Lint mit 0 Fehlern und 20 Warnungen, Web-Produktionsbuild, Backendtests und ein Löschtest mit Clerk Development, zwei Sitzungen und temporärem PostgreSQL. Bundletool 1.18.3 validierte das signierte Bundle. Das Paket nutzt 16-KB-Ausrichtung. Alle sechs 64-Bit-Bibliotheken erfüllen die ELF-Ausrichtung. Der APK-Abgleich mit zipalign bestand. Ein Lauf auf 16-KB-Hardware steht aus.

Auf einem Android-14-Emulator wurden gerätespezifische APKs aus dem AAB mit dem Beta-Schlüssel über Version 0.2.5 installiert. Ein vorhandener Eintrag und ein offener Entwurf blieben erhalten. Geprüft wurden der Abbruch beim Diktathinweis, abgelehnter und einmalig erlaubter Kamerazugriff, Foto mit Eintrag nach Neustart, Feedback bis zum Öffnen von Gmail, Adresssuche und Auswahl sowie das Login-Angebot. Keine Mail versandt. Keine echte Anmeldung oder Veröffentlichung über Play.
