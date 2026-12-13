# Geschlossene Beta für iOS und Android

Je 15 reservierte E-Mail-Adressen. Ein Konto gehört zu einer Plattform. Die Beta erhebt keine Gebühren. 15,99 € im Jahr sind ein Vorschlag für später. Es gibt keinen automatischen Übergang in ein Abo.

## Zugang einrichten

Die mobile App nutzt Clerk für E-Mail-Codes. Im Clerk-Dashboard nur Einladungen zulassen, native Anwendungen und E-Mail-Code aktivieren. Für echte Tester eine separate Produktionsinstanz ohne Testcodes verwenden. Die Web-App bleibt getrennt.

Im Serverprojekt CLERK_SECRET_KEY und CLERK_PUBLISHABLE_KEY derselben Instanz setzen. BETA_DATABASE_URL zeigt auf den Supabase-Transaktionspooler mit TLS. Den Parameter `?sslmode=verify-full&sslrootcert=db/supabase-root.crt` anhängen. Das öffentliche Stammzertifikat stammt von [Supabase](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt). Die App bekommt ausschließlich EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY und optional EXPO_PUBLIC_API_URL. Datenbankzugriffe laufen serverseitig. RLS sperrt den direkten Zugriff auf die Tabelle. Die folgenden Befehle verwenden die lokale Serverkonfiguration.

```sh
node --env-file=.env.local scripts/beta-seats.mjs init
node --env-file=.env.local scripts/beta-seats.mjs add /privater/pfad/beta.csv
node --env-file=.env.local scripts/beta-seats.mjs provision
node --env-file=.env.local scripts/beta-seats.mjs status
```

Die Datei außerhalb des Projekts aufbewahren. Pro Zeile etwa `ios,name@example.org` oder `android,name@example.org`, ohne Kopfzeile. Wiederholungen mit derselben Plattform sind erlaubt. Bei Überbelegung wird der ganze Import zurückgenommen. Der Import reserviert Plätze. Der Befehl provision legt passende Clerk-Nutzer an oder verknüpft bestehende Nutzer mit derselben primären Mailadresse. Bei Abbruch lässt sich der Befehl erneut ausführen. Er verschickt keine Store-Einladungen. Für TestFlight und den geschlossenen Google-Play-Test separat einladen. Die Anmeldung funktioniert mit der hinterlegten Adresse. Nach Kontolöschung keine veraltete Liste erneut importieren.

Die Anmeldung erfordert eine aktive Clerk-Sitzung, die verifizierte Hauptadresse und einen zur Clerk-ID und Plattform passenden Platz. Das lokale Journal verwendet weiter die ID des Platzes. Alte eigene Sitzungstoken werden nicht mehr angenommen. Für einen Offline-Start kann eine zuvor bestätigte Clerk-Sitzung den Platz für bis zu sieben Tage aus dem sicheren Gerätespeicher laden. Ein explizit verweigerter Zugriff entfernt den gespeicherten Platz. Abmelden behält die lokalen Daten für die nächste Anmeldung desselben Kontos. Löschen entfernt Konto, Sitzungen, das Cloud-Journal und das lokale Journal auf diesem Gerät. Andere Geräte können noch lokale Kopien enthalten. Das bisherige lokale Testjournal und die Web-App bleiben getrennt.

## Journal synchronisieren

Vor dem ersten Start die aktuelle Datenbankstruktur über `init` anwenden. Für jedes Beta-Konto gibt es in Supabase einen eigenen Datensatz in `beta_journals`. Das Journal enthält Völker und gespeicherte Durchsichten. Die App speichert zuerst lokal in SQLite. Sie gleicht beim Start, nach dem Speichern, bei Rückkehr in die App und im Vordergrund einmal pro Minute ab. Unter Völker steht beim Konto der Status mit einer manuellen Wiederholung. Bei Verbindungsproblemen bleiben Änderungen auch nach einem Neustart für den nächsten Versuch vorgemerkt. Vor einem Gerätewechsel die Synchronisierung prüfen.

Die API prüft Clerk-Sitzung, Platz und Plattform. Ein zweites Gerät braucht denselben Zugang auf der freigegebenen Plattform. Die Cloud speichert nur den letzten zusammengeführten Stand. Die App verwendet die ID jedes Volks und Eintrags, um doppelte Übertragungen zu erkennen. Gleiche Namen mit verschiedenen IDs bleiben getrennt. Widersprüchliche Inhalte unter derselben ID stoppen den Abgleich. Bei Konflikten beide Geräte behalten und Daten vor manueller Klärung sichern. Die mobile App fügt aktuell nur Einträge und Völker hinzu. Für künftiges Bearbeiten oder Löschen einzelner Datensätze muss die Synchronisierung erweitert werden. Sprache, Auswahl und offene Entwürfe werden nicht übertragen. Die API akzeptiert Anfragen bis 4 MB.

## Lokal prüfen

`sh tests/run-beta.sh` benötigt Node 22.13+ und lokales PostgreSQL mit Berechtigung für temporäre Testdatenbanken. Der Test verwendet eine simulierte Clerk-Sitzung und eine echte lokale PostgreSQL-Datenbank. Für die App in mobile mit `EXPO_PUBLIC_BETA=1 EXPO_PUBLIC_API_URL=http://127.0.0.1:3971 npx expo start` den iOS-Simulator gegen einen lokalen Server auf Port 3971 starten. Nur EXPO_PUBLIC_BETA=0 erlaubt in der Entwicklung das lokale Journal ohne Konto. Release-Bundles verlangen immer eine Anmeldung.

## Vor dem ersten externen Build

- Konto für Expo und die beiden Store-Konten zuordnen. Dauerhafte Bundle-ID, Paketname und EAS-Projekt festlegen. EAS-Profil beta verwendet Store-Verteilung. Im Ordner mobile mit `npx eas-cli@latest build --profile beta --platform all` signierte Builds erstellen. Google-Play-Track vor Upload prüfen. Kein automatischer Versand.
- Server bereitstellen, echten Mailversand und abgelaufene Codes prüfen. Versandbudget und globale Ratenbegrenzung einrichten. Für Store-Prüfer einen funktionierenden Zugang bereitstellen.
- Sprachzugriff und Kosten serverseitig absichern, Audiohinweis vor Übertragung, Datenschutzinformationen, Kontakt und externen Löschweg bereitstellen. Export und Wiederherstellung testen, bis dahin nur Beispieldaten verwenden.
- Auf iPhone und Android Anmeldung, Offline-Neustart, Kontowechsel, verweigertes Mikrofon, Speicherfehler und Löschung testen. Über TestFlight externe Prüfung und in Google Play einen geschlossenen Test starten.
- Vor Verkauf Kauf, Verlängerung, Ablauf und Wiederherstellung über die Testumgebungen beider Stores prüfen. Preis und Laufzeit vor Freigabe bestätigen.
