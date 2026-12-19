# Premium in der kostenlosen Beta

Im [RevenueCat-Projekt](https://app.revenuecat.com/projects/e3ea3c4c/overview) enthält das Angebot `default` die Pakete `$rc_monthly` und `$rc_annual`. Beide sind mit `premium` verknüpft. Nur `premium_monthly` und `premium_annual` werden von den Clients und dem Server akzeptiert. Die zuerst von RevenueCat erzeugten Produkte mit dem Präfix `imker_` sind nicht Teil des Angebots.

## Zwei getrennte Tests

* Der RevenueCat Test Store unterstützt nur USD. 2,99 USD und 19,99 USD sind simulierte Beträge. Die Clients zeigen die vom SDK gelieferten Preise. Die Sandbox schaltet keine kostenpflichtige Funktion frei. Dodo bleibt getrennt.
* Der lokale StoreKit-Test verwendet die deutsche Storefront mit 2,99 € und 19,99 €. Das eigene Testprojekt verwendet weder Clerk noch RevenueCat. Es prüft die angezeigten Preise, Transaktionsbeträge, Kündigung mit verbleibender Laufzeit und Erstattung. In einer temporären Kopie von `ios/Tests/Premium` erst `xcodegen generate`, dann `xcodebuild test -scheme PremiumChecks -destination 'platform=iOS Simulator,id=SIMULATOR_UUID' -parallel-testing-enabled NO` ausführen.

## Gemeinsamer Testzugang

1. Auf einem Testsystem mit vorhandenem Journal-Schema `db/premium-test.sql` anwenden. Für die automatisierten Tests eine eigene, vollständig leere Datenbank mit `BETA_TEST_DATABASE_URL` angeben und `node --test tests/premium-test.test.mjs` starten.
2. Im Backend den öffentlichen Test-Store-Schlüssel als `REVENUECAT_TEST_KEY` setzen. Der Server akzeptiert ausschließlich den Präfix `test_`. Für automatische Aktualisierungen einen separaten zufälligen `REVENUECAT_TEST_WEBHOOK_TOKEN` setzen. In RevenueCat für Sandbox-Ereignisse die HTTPS-Adresse mit Pfad `/api/premium/webhook` und Authorization-Header `Bearer <Token>` eintragen. Der Server liest bei jeder Meldung den aktuellen Stand erneut. Ohne Webhook wird beim Öffnen, Aktualisieren, Kaufen oder Wiederherstellen abgefragt.
3. Beide Debug-Apps müssen das Testsystem erreichen. Der Standardserver ist im Android-Objekt Network und im iOS-Typ API festgelegt. Lokale Umgebungsvariablen ändern den veröffentlichten Server nicht. Nur zur Umgebung passende Clerk-Konten verwenden.
4. Unter Einstellungen, Konto mit demselben Konto anmelden. „Premium testen“ wählen. Abbruch, Fehler und Erfolg getrennt testen. Auf dem zweiten Gerät aktualisieren und die Wiederherstellung prüfen. Bei aktivem Testabo werden beide Kaufbuttons ausgeblendet. Ein zweites Konto darf den Status nicht erben. Der Test Store simuliert Verlängerung und Ablauf beschleunigt.

## Geprüfter Stand am 18. Dezember 2026

Nach einem lokalen Next-Build führt `TEST_PREMIUM=1 npm run test:native-deletion` den Integrationstest mit temporärem PostgreSQL, zwei Clerk-Entwicklungssitzungen und der RevenueCat-Test-API aus. Er prüft die gemeinsame Kunden-ID, falsche Kontoangaben, Webhook-Authentifizierung, getrennte Sandbox- und Produktionsmeldungen, das Löschen des lokalen Premium-Datensatzes und die Ablehnung der widerrufenen Sitzung. Dazu werden Clerk-Entwicklungsschlüssel und der öffentliche Test-Store-Schlüssel benötigt. Der Test erzeugt einen pseudonymen Kunden im Test Store.

Separat wurde mit temporären Test-Apps im Android-Emulator und iPhone-Simulator ein Jahresabo im RevenueCat Test Store gekauft und auf iOS erkannt. Beide verwendeten über einen lokalen Testserver unterschiedliche Clerk-Sitzungen desselben Testkontos. Nach dem Wiederherstellen auf iOS blieb das Abo aktiv. Das prüft weder die reguläre Anmeldeoberfläche noch einen geräteübergreifenden Kauf in den echten Stores.

In RevenueCat ist die Android-App mit der Paketkennung `de.zapkothimofej.imkerjournal` angelegt. Google-Servicekonto und Play-Produkte fehlen. Die Apple-Konfiguration benötigt den In-App-Kaufschlüssel, die Key ID und die Issuer ID aus App Store Connect. Keine privaten Schlüssel ins Repository legen.

## Vor echten Store-Tests

Die Store-Produkte und deutschen Preise in App Store Connect und Play Console separat einrichten, beide Apps mit RevenueCat verbinden und für Apple und Google eigene Sandbox-Konfigurationen ergänzen. Die jetzige Test-Store-Sperre verhindert die Verwendung echter Store-Schlüssel. In Deutschland die Kaufdialoge und Preise auf beiden Plattformen prüfen. Noch offen sind die Verwaltung im jeweiligen Store, eine verifizierte Kontowiederherstellung nach Gerätewechsel, der Umgang mit parallelen Käufen, Löschung beim Anbieter, Datenschutz, produktive Webhooks und die Freigabe der zahlungspflichtigen Funktionen. Die Testtabelle darf niemals für produktive Berechtigungen genutzt werden.
