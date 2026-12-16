# Geschlossene Beta für iOS und Android

Je 15 reservierte E-Mail-Adressen. Ein Konto gehört zu einer Plattform. Die Beta erhebt keine Gebühren. 15,99 € im Jahr sind ein Vorschlag für später. Es gibt keinen automatischen Übergang in ein Abo.

## Produktionsumgebung

Web und mobile Beta nutzen [imker.thimofej.de](https://imker.thimofej.de). Das [Kontojournal](https://imker.thimofej.de/app/cloud) synchronisiert mit der nativen App bei derselben verifizierten Benutzer-ID. Das frühere lokale Webjournal unter `/app?local=1` hat auf jeder Domain eigenen Speicher. Die [Anleitung zur Übernahme](GIFT-HANDOVER.md) beschreibt den Wechsel. Das Expo-Projekt ist [@imker-logbuch/imker-journal](https://expo.dev/accounts/imker-logbuch/projects/imker-journal). Die öffentlichen Werte sind im EAS-Environment `production` hinterlegt. Unter `mobile` mit Node 22 prüfen.

```sh
npx eas-cli@latest env:exec production 'npm run beta:check' --non-interactive
```

Beide Adressen nutzen denselben vollständigen Build inklusive aller API-Routen. Mit `--prod --skip-domain` bereitstellen, vor der Alias-Zuweisung den Beta-Probe und anonyme Ablehnungen beider Journal-APIs prüfen. Beide Aliasse anschließend erneut testen.

## Zugang einrichten

Die mobile App nutzt Clerk für die Anmeldung. Die Registrierung der Produktionsinstanz ist öffentlich. Die mobilen APIs verlangen zusätzlich einen passenden iOS- oder Android-Platz. Webkonten belegen keinen Platz. Bei einer späteren Einladung behält das Konto seine ID und seine Einträge. Für echte Tester ausschließlich die Produktionsinstanz ohne Testcodes verwenden.

Im Serverprojekt CLERK_SECRET_KEY und CLERK_PUBLISHABLE_KEY derselben Instanz setzen. BETA_DATABASE_URL zeigt auf den Supabase-Transaktionspooler mit TLS. Den Parameter `?sslmode=verify-full&sslrootcert=db/supabase-root.crt` anhängen. Das öffentliche Stammzertifikat stammt von [Supabase](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt). Die App bekommt ausschließlich EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY und optional EXPO_PUBLIC_API_URL. Datenbankzugriffe laufen serverseitig. RLS sperrt den direkten Zugriff auf die Tabelle. Die folgenden Befehle verwenden auf dem eingerichteten Mac die Datenbank aus `.env.local`. Für `provision` liest das Skript den Produktionsschlüssel aus dem macOS-Schlüsselbund. Den Entwicklungszugang aus `.env.local` nicht für die Platzvergabe verwenden.

```sh
sh scripts/beta-production.sh init
sh scripts/beta-production.sh add /privater/pfad/beta.csv
sh scripts/beta-production.sh provision
sh scripts/beta-production.sh status
```

Die Datei außerhalb des Projekts aufbewahren. Pro Zeile etwa `ios,name@example.org` oder `android,name@example.org`, ohne Kopfzeile. Wiederholungen mit derselben Plattform sind erlaubt. Bei Überbelegung wird der ganze Import zurückgenommen. Der Import reserviert Plätze. Der Befehl provision legt passende Clerk-Nutzer an oder verknüpft bestehende Nutzer mit derselben primären Mailadresse. Bei Abbruch lässt sich der Befehl erneut ausführen. Er verschickt keine Store-Einladungen. Für TestFlight und den geschlossenen Google-Play-Test separat einladen. Die Anmeldung funktioniert mit der hinterlegten Adresse. Nach Kontolöschung keine veraltete Liste erneut importieren.

Die Anmeldung erfordert eine aktive Clerk-Sitzung, die verifizierte Hauptadresse und einen zur Clerk-ID und Plattform passenden Platz. Das lokale Journal verwendet weiter die ID des Platzes. Alte eigene Sitzungstoken werden nicht mehr angenommen. Für einen Offline-Start kann eine zuvor bestätigte Clerk-Sitzung den Platz für bis zu sieben Tage aus dem sicheren Gerätespeicher laden. Ein explizit verweigerter Zugriff entfernt den gespeicherten Platz. Abmelden behält die lokalen Daten für die nächste Anmeldung desselben Kontos. Löschen entfernt Konto, Sitzungen, das Cloud-Journal und das lokale Journal auf diesem Gerät. Andere Geräte können noch lokale Kopien enthalten. Das bisherige lokale Testjournal und die Web-App bleiben getrennt.

## Journal synchronisieren

Vor dem ersten Start die aktuelle Datenbankstruktur über `init` anwenden. Für jedes Beta-Konto gibt es in Supabase einen eigenen Datensatz in `beta_journals`. Das Journal enthält Völker und gespeicherte Durchsichten. Die App speichert zuerst lokal in SQLite. Sie gleicht beim Start, nach dem Speichern, bei Rückkehr in die App und im Vordergrund einmal pro Minute ab. Unter Völker steht beim Konto der Status mit einer manuellen Wiederholung. Bei Verbindungsproblemen bleiben Änderungen auch nach einem Neustart für den nächsten Versuch vorgemerkt. Vor einem Gerätewechsel die Synchronisierung prüfen.

Die API prüft Clerk-Sitzung, Platz und Plattform. Ein zweites Gerät braucht denselben Zugang auf der freigegebenen Plattform. Ein Datenbanktrigger hält die letzten 20 Versionen pro Konto vor. Sie liegen in derselben Datenbank und werden bei Kontolöschung mitgelöscht. Die App verwendet die ID jedes Volks und Eintrags, um doppelte Übertragungen zu erkennen. Gleiche Namen mit verschiedenen IDs bleiben getrennt. Widersprüchliche Inhalte unter derselben ID stoppen den Abgleich. Bei Konflikten beide Geräte behalten und Daten vor manueller Klärung sichern. Bei synchronisierten Einträgen bleiben ID, Zeitstempel und Originaltext erhalten. Änderungen werden unter `changes` ergänzt. Textversion und Papierkorbstatus werden getrennt ausgewertet. Gleichzeitige Textänderungen bleiben unter „Frühere Versionen“ verfügbar. Eine Löschung wird nur durch eine eigene Wiederherstellung aufgehoben. Der Papierkorb gilt pro Volk und wird nicht automatisch geleert. Ältere Clients können noch den Originaltext zeigen. Deshalb wird beim ersten Abgleich nach dem Öffnen auch bei gleicher Revision der vollständige Stand angefordert. Sprache, Auswahl und offene Entwürfe werden nicht übertragen. Die API akzeptiert Anfragen bis 4 MB.

## Lokal prüfen

`sh tests/run-beta.sh` benötigt Node 22.13+ und lokales PostgreSQL mit Berechtigung für temporäre Testdatenbanken. Der Test verwendet eine simulierte Clerk-Sitzung und eine echte lokale PostgreSQL-Datenbank. Für die App in mobile mit `EXPO_PUBLIC_BETA=1 EXPO_PUBLIC_API_URL=http://127.0.0.1:3971 npx expo start` den iOS-Simulator gegen einen lokalen Server auf Port 3971 starten. Nur EXPO_PUBLIC_BETA=0 erlaubt in der Entwicklung das lokale Journal ohne Konto. Release-Bundles verlangen immer eine Anmeldung.

## Vor dem ersten externen Build

- Konto für Expo und die beiden Store-Konten zuordnen. Dauerhafte Bundle-ID, Paketname und EAS-Projekt festlegen. EAS-Profil beta verwendet Store-Verteilung. Im Ordner mobile mit `npx eas-cli@latest build --profile beta --platform all` signierte Builds erstellen. Google-Play-Track vor Upload prüfen. Kein automatischer Versand.
- Server bereitstellen, echten Mailversand und abgelaufene Codes prüfen. Versandbudget und globale Ratenbegrenzung einrichten. Für Store-Prüfer einen funktionierenden Zugang bereitstellen.
- Sprachzugriff und Kosten serverseitig absichern, Audiohinweis vor Übertragung, Datenschutzinformationen, Kontakt und externen Löschweg bereitstellen. Export und Wiederherstellung testen, bis dahin nur Beispieldaten verwenden.
- Auf iPhone und Android Anmeldung, Offline-Neustart, Kontowechsel, verweigertes Mikrofon, Speicherfehler und Löschung testen. Über TestFlight externe Prüfung und in Google Play einen geschlossenen Test starten.
- Vor Verkauf Kauf, Verlängerung, Ablauf und Wiederherstellung über die Testumgebungen beider Stores prüfen. Preis und Laufzeit vor Freigabe bestätigen.

## Freigabecheck für die erste Runde

1. Die Kennung `de.zapkothimofej.imkerjournal` für beide Plattformen vor der Registrierung mit den Store-Konten abgleichen. Im Ordner `mobile` mit Node 22 und `npx eas-cli@latest project:info` das bereits verknüpfte Projekt prüfen. Bei einem Kontowechsel bleiben `expo.extra.eas.projectId`, die Update-Adresse und die Signatur erhalten.
2. Im Serverprojekt die oben beschriebenen Produktionswerte und ELEVENLABS_API_KEY setzen, Datenbank mit `init` aktualisieren und Server bereitstellen. Für die App im EAS-Environment `production` den öffentlichen Clerk-Schlüssel als EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY setzen. Bei einer eigenen Serveradresse EXPO_PUBLIC_API_URL auf den HTTPS-Ursprung ohne abschließenden Schrägstrich setzen. Keine privaten Schlüssel in EAS oder in der App hinterlegen.
3. Im Projektstamm `npm run test:all`, `npm run test:beta` und danach `sh tests/check-beta-api.sh` ausführen. Der letzte Test verwendet den lokalen Produktionsbuild auf Port 3987 mit Testwerten und einer temporären Datenbank.
4. Unter `mobile` mit den vorgesehenen öffentlichen Produktionswerten `npm run beta:check` ausführen. Derselbe Test läuft vor der Installation der Pakete im EAS-Profil beta. Er prüft Kennungen, HTTPS, Übereinstimmung des öffentlichen Schlüssels, Vorhandensein der Serverkonfiguration, lesbares Datenbankschema und die Ablehnung anonymer Anfragen. Ein gültiger privater Schlüssel, echter Mailversand, Diktat und erfolgreicher Login müssen zusätzlich am Gerät geprüft werden.
5. Zuerst pro Plattform einen eigenen Testplatz reservieren. Jeweils mit leerer Installation anmelden, Sprache wechseln, Volk anlegen, Durchsicht speichern, offline neu starten und eine weitere Durchsicht ergänzen. Nach dem Wiederverbinden auf einem zweiten Gerät derselben Plattform beide Einträge genau einmal prüfen. Mit separatem Wegwerfkonto Abmeldung, Kontowechsel und Löschung testen. Erst nach Freigabe weitere Plätze belegen.

Die mobile Beta akzeptiert pro Platz und UTC-Tag 15 Übertragungsversuche mit jeweils bis zu 3 MB MP4-Audio. Ein Fehler beim Sprachanbieter zählt mit. Der Client beendet die Aufnahme nach zwei Minuten. Serverseitig werden Größe, MIME-Typ und Dateikennung geprüft, die tatsächliche Dauer wird nicht ermittelt. Die Web-Routen haben ein eigenes Zugriffsmodell und fallen nicht unter dieses Limit. Vor externer Öffnung ein gemeinsames Kostenlimit beim Anbieter prüfen.

## Kurzbriefing für Tester

Bitte verwende nur Beispieldaten. Lege zwei Völker an und speichere bei einem davon eine kurze Durchsicht mit einer Aufgabe für den nächsten Besuch. Wechsle das Volk und prüfe, ob die Aufgabe beim richtigen Volk erscheint. Probiere einen Eintrag ohne Netz aus. Schließe die App und prüfe nach dem Öffnen, ob der Eintrag noch da ist. Melde uns bitte Gerät, App-Version, Sprache und den letzten Schritt vor einem Fehler. Schicke keine Zugangscodes, persönlichen Journaltexte oder Tonaufnahmen.

## Google und Apple über Clerk

Die native App liest die von Clerk aktivierten Anmeldeverfahren der jeweiligen Instanz. Ein Anbieter, der nur zur Kontoverknüpfung aktiviert ist, erscheint nicht. In Expo Go bleibt die Anmeldung per E-Mail-Code verfügbar. Für OAuth einen eigenen nativen Build mit dem Schema `imkerjournal` verwenden. Die Rücksprungadresse `imkerjournal://sso-callback` ist in Clerk für Development und Production eingetragen.

Google ist in Clerk Production aktiviert. Im [Google-Projekt Imkerjournal](https://console.cloud.google.com/auth/audience?project=imkerjournal) gilt der externe Testmodus. Weitere Google-Testkonten dort bei der Zielgruppe eintragen und separat in der Beta reservieren. Als Rückgabe-URL ist `https://clerk.imker.thimofej.de/v1/oauth_callback` hinterlegt. Bei einem Schlüsselwechsel in [Clerk für Google](https://dashboard.clerk.com/apps/app_3NQMiGkz2jed5qbtqYFESbSrqFN/instances/ins_3NQVegS44yYTExpxEs9Mz6ky9wM/user-authentication/sso-connections/builtin/google) Client-ID und Client-Secret eintragen. In [Clerk für Apple](https://dashboard.clerk.com/apps/app_3NQMiGkz2jed5qbtqYFESbSrqFN/instances/ins_3NQVegS44yYTExpxEs9Mz6ky9wM/user-authentication/sso-connections/builtin/apple) Services-ID, privaten Schlüssel, Team-ID und Key-ID hinterlegen. Beim Anbieter die im jeweiligen Clerk-Formular angezeigte Rückgabe-URL registrieren. Die App bekommt keine dieser privaten Zugangsdaten. Pro Anbieter die Verbindung und „Enable for sign-up and sign-in“ aktivieren. „Invite-only“ beibehalten.

Zum Testen eine bereits eingeladene Adresse auswählen. Bei Apple die eingeladene Adresse teilen. Eine andere oder anonymisierte Adresse erhält keinen automatischen Zugriff auf den reservierten Platz. Dann mit dem E-Mail-Code der Einladung anmelden. Abbrechen, erneuten Versuch, falsche Plattform und das Öffnen des bestehenden Journals nach erneuter Anmeldung einzeln prüfen.

## Webjournal

Ohne Anmeldung bleibt das Journal unter `imker-pwa-state-v1`. Vor dem nächsten Schreiben wird der vorherige Stand separat lokal gesichert. Das schützt nicht vor dem Löschen der Browserdaten. Ein Konto verwendet einen eigenen Speicher pro Clerk-ID und gleicht gespeicherte Ergänzungen beim Öffnen, Speichern, Wiederverbinden, Fokussieren und im Vordergrund jede Minute ab. Erst der Status „Synchronisiert“ bestätigt den Abgleich.

Unter **Völker → Einstellungen → Daten und Sicherungen** eine Kopie aus dem lokalen Journal, vom bisherigen Weblink oder aus einer JSON-Datei wählen. Die Übergabe vom bisherigen Weblink benötigt beide Adressen im selben Browserprofil und ein zugelassenes Pop-up. Vor dem Import Anzahl und Zielkonto prüfen. Der Import ergänzt, überschreibt und löscht nichts. Bei abweichendem Inhalt mit gleicher ID bleibt eine weitere Version erhalten. Gesicherte Versionen können als Datei heruntergeladen oder ergänzend eingelesen werden. Beim Öffnen des Kontojournals wird nach dem ersten erfolgreichen Abgleich das lokale Journal automatisch ergänzt. Die erste Kontozuordnung bleibt pro Browser und Adresse erhalten. Bei einem anderen Konto ist die Übernahme nur nach ausdrücklicher Bestätigung möglich. Der bisherige Weblink öffnet für die Anmeldung ein zweites Fenster, wenn lokale Daten vorhanden sind. Das erste Fenster bis zur Übernahme offen lassen. Bei blockierten Pop-ups die Übernahme unter **Völker → Einstellungen** starten oder die Sicherungsdatei verwenden. Das Original bleibt lokal.

## Jahresabo im mobilen Testmodus

Unter **Völker → Konto** zeigt die angemeldete iOS- oder Android-App in der Entwicklung das Testabo für 14,99 € jährlich. Für einen internen Testbuild kann `EXPO_PUBLIC_DODO_TEST=1` gesetzt werden. Store-Builds lassen die Variable weg. Die Beta bleibt kostenlos, der Abo-Status schaltet keine Funktionen ab. Im Web gibt es keinen Checkout.

Für den lokalen Server das Schema aus `db/beta.sql` auf die Testdatenbank anwenden und `DODO_TEST_API_KEY` in der serverseitigen `.env.local` setzen. Der Dodo-Testschlüssel braucht Lesezugriff auf Produkte und Abos sowie Schreibzugriff auf Kunden und Checkout-Sitzungen. Die mobile App verwendet `EXPO_PUBLIC_API_URL` für die Serveradresse. Keine Schlüssel in Expo eintragen.

Der Server erzeugt pro Konto einen Testkunden mit einer zufälligen Adresse unter example.com. Nur Testdaten verwenden. Nach Abschluss oder Abbruch den Dodo-Browser schließen. Die App fragt Dodo über den Server erneut ab. Ein aktives Testabo lässt sich im Kundenportal verwalten. Bei ausstehender Zahlung erneut prüfen. Keine echten Abbuchungen, keine Live-Freischaltung. Das Löschen des lokalen Kontos entfernt die Datenbankzuordnung, nicht die Testdaten bei Dodo.
