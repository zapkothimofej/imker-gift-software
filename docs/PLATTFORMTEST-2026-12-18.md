# Imker Logbuch · Plattformtest vom 18. Dezember 2026

Lokaler Entwicklungsstand, einschließlich der bereits offenen Änderungen. Getestet wurden ein iPhone 18 Pro im Simulator mit iOS 27, ein Android-Emulator mit API 34 und die lokale Webversion in Chromium, WebKit und Ardia. Die Webtests verwenden je nach Fall unterschiedliche Browser und Fenstergrößen. Für den Kontotest kamen Clerk-Testkonten und eine temporäre PostgreSQL-Datenbank zum Einsatz.

**Bedient** bedeutet direkt in der jeweiligen App geprüft. **Logik** bedeutet automatisch geprüfte Datenverarbeitung ohne Bedienung der betreffenden Oberfläche. **Simulation** bedeutet mit Testantworten oder nachgebildeter Gerätefunktion. **Offen** bedeutet in diesem Lauf nicht belegt. Der vorangegangene gemeinsame Abgleich aller drei Apps verwendete eine Testkennung anstelle der nativen Anmeldung.

| Funktion | iOS | Android | Web |
| --- | --- | --- | --- |
| Start, lokale Völker, Navigation | Bedient | Bedient | Bedient |
| Durchsicht schreiben und speichern | Bedient | Bedient | Bedient |
| Entwurf nach Neustart bzw. Neuladen | Bedient | Bedient | Bedient |
| Entwürfe je Volk trennen | Logik | Logik | Bedient |
| Plan erkennen und Zuordnung rückgängig machen | Bedient | Bedient | Bedient |
| Vorherigen Plan bei nächster Durchsicht anzeigen | Offen | Bedient | Bedient |
| Eintrag bearbeiten, frühere Version wiederherstellen | Bedient | Bedient | Bedient |
| Textsuche und Wechsel auf alle Völker | Bedient | Bedient | Bedient |
| Datumssuche | Logik | Bedient und Logik | Bedient und Logik |
| Eintrag löschen, Papierkorb und Wiederherstellung | Bedient | Bedient | Bedient |
| Volk anlegen, umbenennen und lokal löschen | Logik | Bedient | Bedient |
| Reihenfolge ändern, Neustart | Offen | Bedient | Sortieren bedient |
| Standort speichern | Logik | Bedient | Bedient |
| Standortfilter | Offen | Bedient | Bedient |
| GPS, Kartenanbieter und externe Navigation | Offen | Offen | Offen |
| Archivieren und Wiederherstellen eines Volks | Logik | Logik | Kontotest |
| Beispiel-Durchsicht | Offen | Bedient | Bedient |
| Deutsch und Russisch, separate Diktiersprache | Offen | Bedient | Bedient |
| Sprachaufteilung, 206 Vergleichsfälle | Logik | Logik | Logik |
| Mikrofon und Live-Erkennung | Offen | Einwilligung abgebrochen | Simulation einschließlich Verbindungsabbruch |
| Übersetzung | Offen | Dialog und Abbruch | Simulation |
| Kamera | Offen | Emulatorkamera | Offen |
| Foto auswählen, entfernen und Entwurf wieder öffnen | Logik | Bedient, einschließlich Kamera | Bedient |
| Foto aus gemeinsamem Journal öffnen | Vorlauf | Vorlauf | Vorlauf |
| Mehrere Fotos durchblättern | Offen | Vorlauf | Bedient |
| Foto vergrößern | Offen | Offen | Bedient |
| JSON sichern und wieder importieren | Logik | Systemdialog und Datei | Bedient |
| Vorheriger lokaler Stand | Logik | Vorlauf und Logik | Bedient |
| Beschädigte Daten schützen | Logik | Validierung | Bedient |
| Anmeldung, Abmeldung und Kontotrennung | Teilweise Logik | Teilweise Logik | Clerk-Testkonto |
| Lokales Journal übernehmen | Importlogik | Logik | Testdaten |
| Altdaten aus früherer Installation | Offen | Frühere Expo-Daten offen | Alter Weblink mit Testdaten |
| Cloud-Versionen und Sicherungsdownload | Offen | Offen | Kontotest und Datenbank |
| Offline speichern, erneuter Abgleich, Konflikte | Simulation und Vorlauf | Logik und Vorlauf | Kontotest und Datenbank |
| Installation und Offline-Start | Testbuild | Testbuild | PWA-Test, Installationsdialog simuliert |

## Befunde

- Nach der Anpassung stimmen alle 180 Suchfälle in Swift, Kotlin und Web überein. Die vier früheren Abweichungen bei „сегодня“, „марта“, „heute“ und „März“ sind behoben. In Ardia wurden alle vier Begriffe bei deutscher und russischer Oberfläche geprüft. Auf Android fand „сегодня“ ebenso wie „декабря“ den heutigen Dezember-Eintrag, „марта“ lieferte dafür keinen Treffer. Die Datumsanzeige bleibt in der gewählten Sprache.
- Die iOS-Fernsteuerung konnte im Dialog für ein neues Volk auch nach erneutem Versuch keinen Namen zuverlässig eingeben. Der zweite Versuch verlor die Verbindung zum Eingabedienst. Das belegt keinen App-Fehler. Der ergänzte Swift-Test prüft Anlegen, Namenskonflikte, Umbenennen, Standort, Archiv, Wiederherstellung, getrennte Entwürfe, Fotos, lokales Löschen und wiederholten Import.
- Der erste Weblauf bestand 48 von 51 Tests. Zwei Mikrofontests erwarteten, dass eine eindeutig erledigte Beobachtung im Planfeld bleibt, und wählten die Taste anhand der DOM-Reihenfolge. Der korrigierte Test verwendet ein neutrales Wort und die zum Feld gehörende Taste. Ein weiterer Test erwartet „Rähmchen prüfen“ jetzt im Planfeld und prüft das leere Erledigt-Feld. Der vollständige zweite Lauf bestand 51 von 51 Tests. Die App-Logik blieb unverändert.
- Die lokale Android-Sicherung enthielt nach dem Import weiterhin acht Völker und einen Eintrag. Reihenfolge und Fotoentwurf überstanden einen Neustart. Die Kamera lieferte ein Emulatorbild.

## Testläufe

Web 51 Oberflächentests, 109 Logiktests, 8 Basistests, ein Clerk-Kontotest. Backend 7 Journal- und Kontotests sowie ein Test zum Abo-Lebenszyklus in der Sandbox. Android 19 JVM-Tests und Debug-Lint. Swift-Journalprüfungen und gemeinsamer Abgleich mit parallelen Änderungen erfolgreich. Zusätzlich bestanden 83 Tests des separaten Web-Zuchtmoduls. Keine Produktionstests, echten Käufe, externen Sprachanfragen oder physischen Geräte.

## Nachprüfung der acht Funktionsunterschiede

- Android und Web öffnen über die Biene ein separates Planfeld. Das Verwerfen erfordert eine Bestätigung. Im Android-Emulator war der Entwurf danach leer und Speichern deaktiviert.
- Im Web blieben Text, Plan und Foto nach dem Schließen des Tabs erhalten. Die Prüfung umfasst Abbrechen, Verwerfen, sofortiges Neuladen und die Kontrolle, dass kein Bild zurückkommt. Der Zoomregler erreichte Faktor 5. Die Galerie wurde in Ardia auch auf 320 Pixel Breite geprüft.
- Der Kontotest öffnete das Journal über den Service Worker ohne Netz, speicherte eine Durchsicht und prüfte den Abgleich nach der Rückkehr ins Netz. Simulierte Touch-Ereignisse lösten durch Herunterziehen eine neue Journalanfrage aus. Nach einer Offline-Abmeldung war der lokale Zugang sofort gesperrt. Beim nächsten Online-Aufruf erschien wieder die Anmeldung.
- Ein separater Android-Testbuild zeigte bei einem lokalen HTTP-200-Testserver das Journal. Nach HTTP 403 war es gesperrt. Beim Neustart ohne Verbindung blieb es gesperrt. Nach HTTP 200 ließ es sich wieder öffnen. Die echte Anmeldung wurde dabei nicht durchlaufen.
- Die iOS-Übernahme wurde in Swift mit simulierten Serverantworten geprüft. Einträge und Fotos gingen nur an das erste eindeutig zugeordnete Konto. Der Entwurf blieb lokal. Das zweite Konto erhielt vor Bestätigung keine Daten. Beim nächsten Start erfolgte keine erneute Übernahme. Im Simulator wurde der Hinweis im Kontobereich geprüft.
