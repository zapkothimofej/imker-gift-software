# Angaben für App Store Connect und Google Play

Arbeitsgrundlage für die Formulare. Die Angaben beziehen sich auf die nativen Clients. Sie sind weder eingereicht noch als vollständige Rechtsprüfung zu verstehen.

## Datenarten

| Funktion | Apple | Google Play | Zuordnung und Zweck |
| --- | --- | --- | --- |
| Konto und Synchronisierung | Email Address, User ID | E-Mail-Adresse, Nutzer-IDs | Optionales Konto, mit Nutzer verknüpft. Anmeldung und Zuordnung des Journals |
| Profil beim Anmeldedienst | Name, Photos or Videos | Name, Fotos | Abhängig vom Anbieter. Google-Freigaben und Clerk-Konfiguration prüfen |
| Durchsichten und Plan | Other User Content | Andere von Nutzern erstellte Inhalte | Bei Sync kontobezogen. Journalführung und Wiederherstellung |
| Standorte | Precise Location, Coarse Location | Genauer und ungefährer Standort | Optional. Im Journal kontobezogen bei Sync. Kartensuche kann auch ohne Konto übertragen werden |
| Fotos | Photos or Videos | Fotos | Optional. Bei Sync kontobezogen. Keine Videofunktion |
| Diktat | Audio Data | Sprach- oder Tonaufnahmen | Optional. Live direkt zu ElevenLabs, Wiederholung über Vercel. Keine explizite Konto-ID im Audioauftrag. Bis zur Klärung der Aufbewahrung als erhoben behandeln |
| Übersetzung | Other User Content | Andere von Nutzern erstellte Inhalte | Optional. Bestätigter Text an OpenAI über Vercel AI Gateway. Die App speichert die Übersetzung nicht. Texte können Personenbezug enthalten |
| Anmeldung und Betrieb | Other Diagnostic Data, Coarse Location | Diagnose, ggf. Geräte-IDs und ungefährer Standort | SDK- und Serverprotokolle prüfen, einschließlich IP-Adressen und möglicher Verknüpfung mit Konten |

Das ausgelieferte ClerkKit-Manifest deklariert außerdem Telefonnummern. Die aktuelle Oberfläche bietet keine Telefonanmeldung. Vor Einreichung feststellen, welche Daten durch die aktivierten Anbieter tatsächlich eingehen. Keine pauschale Übernahme aller SDK-Möglichkeiten. Die iOS-Manifeste von ClerkKit, ClerkKitUI, Nuke und PhoneNumberKit sowie das App-Manifest waren im lokalen Gerätebuild enthalten.

## Antworten und Nachweise

- **Zweck** App-Funktionalität und Kontoverwaltung, bei Schutzmaßnahmen auch Sicherheit. Kein eigener Werbe- oder Trackingdienst im geprüften Ablauf. Vor der finalen Antwort Drittanbieterbedingungen prüfen.
- **Übertragung** Die geprüften App-Endpunkte verwenden HTTPS oder WSS. Android blockiert Klartextverkehr. Die JSON-Datei ist ein lokaler Klartextexport ohne Bilddateien.
- **Weitergabe** Den Empfänger und seine Rolle je Dienst prüfen. Eine Übermittlung an einen Dienstleister ist nicht automatisch eine Weitergabe im Sinn des Play-Formulars. Google verlangt auch Angaben zur flüchtigen Verarbeitung. Bei Apple die Ausnahme für reine Echtzeitverarbeitung nur mit geprüftem Nachweis nutzen.
- **Löschung** Einstellungen → Konto → Konto löschen. Externer Weg über die Kontaktadresse auf der Löschseite. Lokale Daten, eigenständige Exporte und Aufbewahrung beim Infrastrukturbetreiber getrennt betrachten.
- **Konten** E-Mail-Code und Google. Apple erst nach tatsächlicher Aktivierung nennen. Android und Web nach der Umstellung auf unerwünschte OAuth-Angebote prüfen.
- **Abgrenzung** Für das separate Zuchtmodul werden weitere Daten im gleichen Konto gehalten. Die Kontolöschung entfernt diese ebenfalls. Die mobile Journal-App ruft die Zuchtfunktionen nicht selbst auf.

## Noch mit den realen Verträgen abgleichen

1. [Clerk DPA](https://clerk.com/legal/dpa) und tatsächliche Social-Login-Felder, Sitzungsprotokolle, Speicherregion, Löschfristen und Unterauftragsverarbeiter.
2. [Supabase-Sicherungen](https://supabase.com/docs/guides/platform/backups) und tatsächlicher Tarif, Projektregion, Wiederherstellungsfenster, externe Kopien. Die 20 Journalstände sind keine Frist für Datenbankbackups.
3. [ElevenLabs](https://elevenlabs.io/docs/api-reference/speech-to-text/convert) für Live und Datei separat prüfen. Aufbewahrung, Trainingsfreigaben, Regionen und AV-Vertrag sind nicht durch die lokale Löschung der Aufnahme belegt.
4. [Vercel AI Gateway](https://vercel.com/changelog/zero-data-retention-no-prompt-training-on-ai-gateway) sowie Hosting und Laufzeitlogs. Der Übersetzungsaufruf fordert ausschließlich OpenAI, Zero Data Retention und Ausschluss von Training an. Das ist keine Aussage über Hostinglogs. Vor Freigabe mit einem synthetischen Satz online prüfen.
5. Karten- und Adressdienste, Kontaktpostfach, Händlerstatus, Drittlandtransfers und anwendbare Garantien in den Datenschutzhinweisen konkretisieren. Rechtsgrundlagen für Vertrag, Einwilligung und Betriebsschutz sind als Entwurf eingetragen. Widerrufswege, Verantwortlichkeit, Impressum und mögliche weitere Pflichtangaben rechtlich bestätigen.

Maßgeblich sind [Apple App Privacy](https://developer.apple.com/app-store/app-privacy-details/), [Google Data Safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=de) und [Art. 13 DSGVO](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A32016R0679).
