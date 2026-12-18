# Imker Logbuch

Neben der Webapp für Smartphone und Desktop entsteht die [native iPhone-App in SwiftUI](ios/README.md). [Praxistest und Reihenfolge für native Apps und Uhren](docs/DECISIONS.md).

[Imker Logbuch](https://imker.thimofej.de) ist eine deutsch-russische Stockkarte für den Bienenstand. Eine Durchsicht hält fest, was erledigt wurde und was beim nächsten Besuch ansteht. Die Oberfläche und die Diktiersprache lassen sich unter **Völker → Einstellungen** getrennt einstellen. Beide starten auf Deutsch.

## Einstieg

- Die [Startseite](https://imker.thimofej.de) zeigt ein interaktives Beispieldiktat ohne Mikrofon. Die [russische Fassung](https://imker.thimofej.de/ru) merkt sich die Sprachwahl.
- **App öffnen** führt ins [Kontojournal](https://imker.thimofej.de/app/cloud). Eine aktive Sitzung öffnet das Journal direkt. Bei öffentlicher Registrierung reicht der Code aus dem Postfach auch für das Anlegen eines Kontos.
- Ein neues Webkonto beginnt mit einem Volk. Bestehende Journale behalten ihre Völker, Zeitstempel und Notizen. Neue Völker und das Archiv findest du unter **Völker**.
- Die installierte Web-App startet ebenfalls beim Konto. Das bisherige [lokale Journal](https://imker.thimofej.de/app?local=1) bleibt in seinem ursprünglichen Browser und unter seiner ursprünglichen Domain erhalten. Details zur [Übernahme vom bisherigen iPhone](docs/GIFT-HANDOVER.md).

Nach dem Diktieren ordnet die Webapp den Text lokal den beiden Feldern zu. Bei „Heute gefüttert und morgen die Waben prüfen“ landet „Heute gefüttert“ im ersten und „morgen die Waben prüfen“ im zweiten Feld. Ohne eindeutigen Hinweis bleibt der Text im gewählten Feld oder beim vorherigen Satzteil. Beide Felder lassen sich vor dem Speichern korrigieren.

## Daten und Offline-Betrieb

Melde dich auf [iOS](ios/README.md), [Android](android/README.md) und im Web mit demselben Konto an. Gespeicherte Änderungen werden bei bestehender Verbindung direkt gesendet. Im Vordergrund prüfen die Apps bei normaler Verbindung ungefähr alle 15 Sekunden auf Änderungen anderer Geräte. Fotos können etwas später erscheinen. Entwürfe bleiben auf dem jeweiligen Gerät.

Das Kontojournal vor der Fahrt mit Netz öffnen. Einträge werden zuerst im Browser gespeichert und bei erneuter Verbindung abgeglichen. Nach einem erfolgreichen Abgleich und der Einrichtung des Offline-Speichers lässt sich das zuletzt bestätigte Konto auch ohne Netz neu öffnen. Abmeldung oder verweigerter Zugriff sperren den Offline-Einstieg. Der Service Worker speichert nur die öffentlichen App-Hüllen und ihre statischen Dateien. Sitzungen, das Kontojournal und API-Antworten gehören nie in den Offline-Cache.

Entwürfe bleiben pro Volk und Konto in diesem Browser erhalten, auch nach dem Schließen des Tabs. Bei ausreichend Speicherplatz gilt das auch für Fotos. Über die Biene lässt sich das Planfeld öffnen oder der Entwurf verwerfen. Am Desktop öffnet **Neuer Eintrag** die Durchsicht. Unter **Entwurf fortsetzen** kannst du weiterarbeiten. Erst **Eintrag speichern** übernimmt ihn ins Journal. Änderungen an synchronisierten Völkern und Einträgen behalten die Originale. Im Journal lassen sich Einträge suchen, frühere Fassungen ansehen und gelöschte Einträge aus dem Papierkorb zurückholen. Pro Konto hält die Datenbank bis zu 20 Journalstände vor.

Unter **Völker → Einstellungen → Daten und Sicherungen** kannst du eine JSON-Datei herunterladen und wieder einlesen. Sie enthält Klartext. Beim Einlesen werden fehlende Daten ergänzt, abweichende Originale als Kopien erhalten und identische Einträge übersprungen.

Die [Hinweise zu deinen Daten](https://imker.thimofej.de/daten) erklären die beteiligten Dienste und den Kontakt für Löschanfragen. Diktat über ElevenLabs und Übersetzung über Vercel AI Gateway und OpenAI benötigen Internet. Nur nach Bestätigung wird das ausgewählte russische Textfeld übersetzt. Die Übersetzung bleibt eine vorübergehende Ansicht.

## Lokale Entwicklung

Für alle Prüfungen Node.js ab 22.13, npm, PostgreSQL mit lokalen Testdatenbanken und die Browser von Playwright verwenden. Das Frontend und das lokale Journal lassen sich ohne Dienstzugänge starten.

```sh
npm ci
npx playwright install chromium webkit
npm run dev
```

Eine eigene, ignorierte `.env.local` aus [.env.local.example](.env.local.example) einrichten. Eine vorhandene Datei zuerst prüfen. Entwicklungszugänge und Produktionsdatenbank strikt trennen. Die Tests mit Datenbank verwenden eigene temporäre Datenbanken.

| Variable | Verwendung |
| --- | --- |
| `CLERK_PUBLISHABLE_KEY` | Öffentliche Kennung der Clerk-Instanz für die Anmeldung |
| `CLERK_SECRET_KEY` | Serverseitige Prüfung aktiver Sitzungen derselben Instanz |
| `BETA_DATABASE_URL` | PostgreSQL mit dem [Schema für Konten und Journalversionen](db/beta.sql) |
| `ELEVENLABS_API_KEY` | Serverseitiger Schlüssel ausschließlich für Spracherkennung |
| `AI_GATEWAY_API_KEY` | Optional für Übersetzungen außerhalb der Vercel-Umgebung mit OIDC |

Für ein neues lokales Konto-Backend eine eigene Datenbank anlegen und das Schema ausschließlich dort laden. Die Clerk-Instanz für diese Umgebung muss Entwicklungszugänge verwenden.

```sh
createdb -h localhost imker_dev
psql -h localhost -d imker_dev -v ON_ERROR_STOP=1 -f db/beta.sql
BETA_DATABASE_URL=postgres://localhost/imker_dev npm run dev
```

## Verifikation und Veröffentlichung

Mit Swift 6, JDK 21 und Android SDK 37 (ANDROID_HOME) prüft `sh tests/check-sync.sh` parallele Offline-Änderungen in allen drei Journalmodellen. Der Test läuft lokal mit Beispieldaten und prüft auch den wiederholten Abgleich. Bilddateien und die Anmeldung werden dabei nicht übertragen.

```sh
npm run lint
npm run test:all
npm run test:account
```

`test:all` baut die App vor den UI-Tests. Der separate Kontotest benötigt ein eigenes Clerk-Testprojekt mit E-Mail-Codes. Er verweigert Produktionsschlüssel, erstellt zwei temporäre Testnutzer und räumt diese und seine Datenbank anschließend auf. Für Änderungen an gemeinsamen Backend-Funktionen zusätzlich `npm run test:beta` ausführen. Nach dem Build prüft `sh tests/check-beta-api.sh` den Zugriff auf die APIs mit einer temporären lokalen Datenbank.

Die produktiven Funktionen laufen in Frankfurt bei der Datenbank. Das Hosting und beide Adressen teilen das vollständige Next.js-Projekt. Vor der Umschaltung mit `vercel deploy --prod --skip-domain` bereitstellen. Auf der neuen Adresse die Datenbankprobe und die Ablehnung anonymer Anfragen an alle vier Konto-APIs prüfen. Erst dann das geprüfte Deployment mit `vercel promote` übernehmen. Anschließend beide Adressen und eine echte Anmeldung testen. Keine privaten Schlüssel in den Browser, ins Repository oder in EAS kopieren.

Diktat und Übersetzung können Kosten verursachen. Die Web-APIs begrenzen Anfragen pro laufender Instanz und Adresse. Das ist kein gemeinsames Ausgabenlimit. Vor breiter Öffnung Kostenlimits beim Anbieter prüfen. Die getrennte mobile Beta hat zusätzlich ein serverseitiges Tageskontingent pro Platz.

## Gestaltung

Das [Bienenstockmotiv](public/apiary.svg) ist die gemeinsame Vorlage für Website und App. `npm run icons` erzeugt die Web-Symbole einschließlich des Apple-Touch-Icons.

Nach Änderungen an der Titelschrift oder am Motiv zuerst `npm run build` und dann `npm run covers` ausführen. Die Linkvorschauen für Deutsch und Russisch entstehen aus den fertig gerenderten Startseiten. Sie werden beim normalen Seitenbesuch nicht mitgeladen.

Die Überschrift kombiniert Vollkorn mit [eigens gezeichneten Buchstaben](app/medova/lettering.tsx). Die übrige Oberfläche verwendet Onest. Alle Schriften werden lokal geladen. Die lateinischen und kyrillischen WOFF2-Dateien stammen aus den jeweiligen Fontsource-Paketen. Vollkorn ist mit FontTools auf die Stärke 640 festgelegt. Die [Vollkorn-Lizenz](app/fonts/vollkorn-license.txt) und [Onest-Lizenz](app/fonts/onest-license.txt) liegen bei.
