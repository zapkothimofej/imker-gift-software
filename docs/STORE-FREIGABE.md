# Imker Logbuch für iOS und Android

Stand 18. Dezember 2026. Lokale Prüfung, keine Freigabe zur Veröffentlichung. Für den aktuellen Android-Build 0.2.6 (10) gelten die [Google-Play-Checkliste](GOOGLE-PLAY.md) und der [Testplan](GOOGLE-PLAY-TEST.md).

## Vorbereitet

- [x] [Store-Texte](store/STORE-TEXTE.md) für Deutsch und Russisch, Hinweise für die Prüfer, [Datenarten und offene Vertragsfragen](store/DATENSCHUTZ-STORE.md).
- [x] Pro Sprache drei iOS-Bilder mit 1320 × 2868 Pixeln und drei Android-Bilder mit 1440 × 2560 Pixeln. Zwei Play-Grafiken mit 1024 × 500 Pixeln und ein Symbol mit 512 × 512 Pixeln. Quelle sind separate Simulator- und Emulator-Builds mit frei erfundenen Daten. Erzeugung und Maßprüfung mit `node scripts/store-assets.mjs`. [Apple-Bildvorgaben](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) und [Play-Grafikvorgaben](https://support.google.com/googleplay/android-developer/answer/9866151?hl=de).
- [x] Zweisprachige Supportseite unter /support sowie Impressum und Datenschutzhinweise lokal im Produktionsbuild geprüft. Nutzbare URLs erst nach Veröffentlichung.
- [x] Entwicklungstest mit zwei echten Clerk-Sitzungen und lokaler Datenbank. Nach dem Build mit Entwicklungsschlüsseln und lokalem PostgreSQL über `npm run test:native-deletion` wiederholbar.

## Vor dem Upload

- [x] Google und E-Mail-Code beibehalten. Die iOS-App verwendet Clerk AuthView und enthält die Berechtigungen für „Mit Apple anmelden“ und die Clerk-Domain in Debug und Release.
- [ ] In [Apple Developer](https://developer.apple.com/account/resources/identifiers/list) die App-ID `de.zapkothimofej.imkerjournal` im richtigen Team bestätigen, „Sign in with Apple“ und „Associated Domains“ aktivieren, App-ID-Präfix ablesen und Provisioning erneuern. Die lokale Zertifikatskennung ist kein Nachweis des App-ID-Präfixes.
- [ ] In [Clerk Production](https://dashboard.clerk.com/apps/app_3NQMiGkz2jed5qbtqYFESbSrqFN/instances/ins_3NQVegS44yYTExpxEs9Mz6ky9wM/native-applications) iOS mit Präfix und Bundle-ID registrieren, Native API prüfen und [Apple als Anmeldeoption](https://dashboard.clerk.com/apps/app_3NQMiGkz2jed5qbtqYFESbSrqFN/instances/ins_3NQVegS44yYTExpxEs9Mz6ky9wM/user-authentication/sso-connections/builtin/apple) aktivieren. Am 18.12. war keine iOS-App registriert und nur Google aktiv. [Clerk für iOS](https://clerk.com/docs/ios/guides/configure/auth-strategies/sign-in-with-apple)
- [ ] Auf einem signierten iPhone Apple-Anmeldung mit geteilter und verborgener E-Mail, erneute Anmeldung, Kontozuordnung, Abbruch, Löschung und Tokenwiderruf prüfen. Auf Web und Android prüfen, dass kein Apple-Web-Login ohne konfigurierte Web-Zugangsdaten angeboten wird. [Apple, Abschnitt 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services)
- [x] Gregor Zapko mit Anschrift und E-Mail in Impressum und Datenschutzerklärung eingetragen.
- [ ] Rechtsgrundlagen pro Zweck, Aufbewahrung einschließlich Backups, Empfänger, Drittlandtransfers und Garantien anhand der tatsächlichen Verträge ergänzen. Impressum und Anbieterstatus prüfen. Für ElevenLabs, Vercel AI Gateway und OpenAI insbesondere Protokollierung, Aufbewahrung und Nutzung der Inhalte bestätigen. [DSGVO, Art. 13](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A32016R0679)
- [ ] Backend und Datenschutzseite gemeinsam vor den Clients bereitstellen. Datenschutz unter https://imker.thimofej.de/daten und externe Löschanfrage unter https://imker.thimofej.de/daten#konto-loeschen ohne Anmeldung prüfen. Postfach und Bearbeitung der Anfragen sicherstellen. [Apple](https://developer.apple.com/support/offering-account-deletion-in-your-app/) und [Google](https://support.google.com/googleplay/android-developer/answer/13327111?hl=de)
- [ ] Nach Bereitstellung die vollständige Löschung über die nativen Dialoge mit einem eigens dafür angelegten Testkonto und zwei Geräten prüfen. In Clerk und Supabase die Entfernung prüfen. Auf einem zweiten Gerät darf die alte Sitzung keine Daten erneut anlegen. Fehler zwischen erfolgreicher Clerk-Löschung und fehlgeschlagenem Datenbank-Commit erfordern eine Nachkontrolle. Lokale Kopien und Exporte bleiben erhalten.
- [ ] Auf echten Geräten Offline-Start, verweigerte Berechtigungen, Kamera, GPS, Mikrofon, Widerruf der Diktierzustimmung, Übersetzung, Rückkehr aus OAuth und Update einer bisherigen Installation prüfen. Android auch mit 16-KB-Seitengröße testen.
- [ ] iOS mit dem richtigen Team archivieren und in Xcode validieren. Lokal war nur Apple Development vorhanden. Bundle-ID, Provisioning, Entitlements, Exportkontrolle und freie Buildnummer in App Store Connect prüfen.
- [ ] Android-Uploadzertifikat mit Play Console vergleichen. Lokales Release nutzt den bestehenden Beta-Schlüssel. Freien versionCode, App-Signatur, OAuth-Fingerabdrücke und Pre-Launch Report prüfen. Bei betroffenen neuen persönlichen Entwicklerkonten geschlossenen Test mit mindestens 12 Testern durchgehend 14 Tage abschließen und Produktionszugang beantragen. [Google](https://support.google.com/googleplay/android-developer/answer/14151465?hl=de)

## Angaben in beiden Stores

- [ ] Entwicklerverifizierung, EU-Händlerstatus, Kontakt, Support, Altersfreigabe, Zielgruppe, Werbung, Rechte an Bildern, Karten, Schriften und Screenshots sowie erforderliche Länderangaben prüfen.
- [ ] App-Datenschutz und Google Data Safety mit tatsächlichen SDKs und den Verträgen abgleichen. Das Manifest ist eine technische Ausgangsbasis. Es ersetzt keine Store-Angaben. [Google-Nutzerdaten](https://support.google.com/googleplay/android-developer/answer/10144311?hl=de)
- [ ] Reviewern dauerhaft nutzbaren Zugang ohne Zugriff auf ein privates E-Mail-Postfach bereitstellen. Keine Zugangsdaten ins Repo schreiben. Gastbetrieb, Kontofunktionen und Löschpfad erläutern. Keine echten Nutzerdaten für Screenshots verwenden.
- [ ] Die geprüften Clients bieten keinen Kauf an. Vor späterer Freischaltung von Premium die jeweiligen Zahlungsregeln erneut prüfen.

| Funktion | Daten und Empfänger |
| --- | --- |
| Konto | E-Mail-Adresse, Nutzer-ID und Sitzung bei Clerk, je nach Anmeldung weitere Profildaten und Identitätsanbieter |
| Abgleich | Journaltexte, Fotos, Standorte und bis zu 20 Journalstände über Vercel und Supabase, kontobezogen |
| Karten | Adresssuche, Kartenausschnitt und Routenziel je nach Plattform an Apple Karten, Photon, OpenStreetMap oder die ausgewählte Karten-App |
| Diktat | Audio an ElevenLabs, bei Wiederholung auch über Vercel. Die App sendet keine Konto-ID im Audioauftrag. Anbieterprotokolle prüfen |
| Übersetzung | Nach Bestätigung russische Textfelder über Vercel AI Gateway an OpenAI |
| Gerätebetrieb | Lokale Entwürfe, Journal und Exporte. Netzwerkdienste können IP-Adressen und technische Verbindungsdaten erhalten |

## Lokal geprüft

iOS mit Xcode 27.3 für Simulator und unsigniert für Geräte gebaut. Das App-Manifest ist im Release enthalten. Android mit Ziel-API 36 als Debug-APK und signiertes Release-AAB gebaut. Release-Lint ohne Fehler mit 20 Warnungen. Alle sechs 64-Bit-Bibliotheken haben mindestens 16 KB ELF-Ausrichtung. Kein Nachweis einer Installation über Google Play.

19 Android-Tests, Swift-Journalprüfungen, 206 Diktatvergleiche, 24 Sprachzusammenfassungen und acht Backend-Tests mit lokalem PostgreSQL bestanden. Ergänzend bestanden 162 Logiktests, acht Basistests, der Web-Kontotest mit E-Mail-Verifizierung und Offline-Abgleich sowie der Test der nativen API mit Clerk Development. Die simulierten Löschtests prüfen auch Rollback, Teamfreigaben, Push-Abonnements und eine verspätete Sitzung.

Der Integrationstest verwendet einen eigens erzeugten Clerk-Entwicklungsnutzer, zwei Sitzungen und eine kurzlebige lokale PostgreSQL-Datenbank. Er prüft Abgleich, Fototransfer, Ablehnung ohne Bestätigung, Entfernung des Nutzers bei Clerk, Löschung aller fünf befüllten Tabellen und Zurückweisung der zweiten Sitzung mit HTTP 401. Die nativen Löschdialoge wurden nicht mit einer echten Anmeldung bedient. Kein Produktivkonto wurde gelöscht.

Der lokale Übersetzungstest prüfte die an das Gateway übergebenen Einstellungen mit einer simulierten Antwort. Kein Sprachinhalt wurde an einen externen Anbieter geschickt. Die Vorgaben für die Übersetzung können im Fehlerfall die Verfügbarkeit einschränken, da kein anderer Anbieter einspringen darf.

## Kontostand am 18. Dezember

Ardia zeigte bei Apple Developer und App Store Connect jeweils die Anmeldung. Die erneute Prüfung im offenen Play-Console-Tab zeigte das persönliche Konto Imker Software. Google prüft die Identität. Die Telefonnummernprüfung steht aus und das Anlegen der App ist gesperrt. Keine Registrierung, Zahlung, Einreichung oder Live-Änderung durchgeführt.

Das lokale Android-Bundle verwendet das vorhandene Zertifikat Medova Android Beta. SHA-256 für den Vergleich mit dem Uploadzertifikat in Play Console lautet `8C:D6:DC:68:0C:63:EF:2B:3F:7C:21:C5:D4:92:2D:DB:B4:CD:34:3D:E6:48:20:DC:43:1E:E8:29:55:38:C0:DC`. Für OAuth zusätzlich das tatsächliche Play-App-Signaturzertifikat prüfen.
