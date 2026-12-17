# Vom privaten Imkerjournal zur öffentlichen App

> Historischer Vorschlag. Für die aktuelle Reihenfolge und die Abnahme der Webapp gilt der [Beschluss vom 17. Dezember 2026](DECISIONS.md).

Stand 12. Dezember 2026 · Deutschland · Vorschlag für eine erste Saison

Ich empfehle, die bestehende Web-App zunächst mit 12 Hobbyimkern zu testen. Die öffentliche Version soll zwei Fragen schnell beantworten. Was habe ich am Volk gemacht? Was will ich beim nächsten Besuch prüfen?

Der erste Nutzertest beginnt mit acht Völkern wie in der bisherigen App. Neue Nutzer legen ihre tatsächlichen Völker selbst an. Bestehende Installationen behalten ihre Daten und den gewohnten Startbildschirm.

## Markt und Preise

Die Links führen zu Anbieterangaben oder zum deutschen App Store. Die Preise sind Momentaufnahmen, keine abgeschlossenen Testkäufe. Funktionsangaben stammen von den Anbietern. Die Bediengeschwindigkeit wurde noch nicht verglichen.

| Angebot | Kostenlos | Preis für acht Völker | Was für uns wichtig ist |
| --- | --- | --- | --- |
| [Imkado](https://imkado.de/pages/imker-app) | Unbegrenzt viele Völker, Offline-Modus, Cloud-Sync und Export | 0 € für die Basis. Plus 69 €/Jahr oder 8,99 €/Monat | Plus ordnet Diktate den passenden Feldern zu. |
| [Bienenstand](https://apps.apple.com/de/app/bienenstand-imkerei/id6790821497) | Kein Gratistarif im Store angegeben | 9,99 € Kaufpreis | Diktat, offline nutzbar, iCloud, Formularausfüllung mit Apple Intelligence auf geeigneten Geräten. Keine Staffel ausgewiesen. |
| [BeePlus](https://apps.apple.com/de/app/beeplus-beekeeping-manager/id1018655661) | Kein Gratistarif im Store angegeben | 9,99 € Kaufpreis | Stockhistorie, Fotos, QR-Codes, Aufgaben, Text- und CSV-Export. Keine Staffel ausgewiesen. |
| [iBeekeeper](https://www.ibeekeeper.de/de/preise/) | Bis 5 Völker | 25,12 €/Jahr bis 10 Völker | Webpreis, 54,51 €/Jahr bis 25 Völker. Sprachnotizen sind kein Beleg für automatische Transkription. |
| [BeeReady](https://beereadyapp.de/) | Bis 3 aktive Völker, ohne Sprachdurchsicht | Pro 34,99 €/Jahr oder 3,99 €/Monat | Unbegrenzte Völker und Sprachdurchsicht in Pro. Besonders nah an unserem Anwendungsfall. |
| [BeeInTouch](https://bienen.app/) | Bis 5 Völker und 2 Stände | Hobby Plus ab 3,08 €/Monat, Jahresgutschein 36,94 € | Bis 30 Völker und 6 Stände. Breite Verwaltung, Sprache über „Frag Willi“ in unterstützten Browsern. Umfang je Tarif prüfen. |
| [HiveTracks](https://apps.apple.com/de/app/hivetracks/id1667408004) | Kostenloser Download | 69,99 € und 79,99 € als Jahreskäufe gelistet | Wetter, Aufgaben und Durchsichten. Der Store ordnet die Tarife keiner konkreten Völkerzahl zu. |

**Schlussfolgerung.** Imkado bietet selbst bei acht Völkern viel kostenlos. Bienenstand ist die günstigste hier belegte Kaufalternative mit Diktat. Wer ausschließlich auf den Preis schaut, zahlt für unser vorgeschlagenes Jahresabo schon im ersten Jahr 10 € mehr als für Bienenstand. Deshalb müssen wir zeigen, dass der Ablauf im Alltag wirklich Zeit spart.

## Was zuerst gebaut wird

### 1. Vor dem ersten externen Test · etwa 5 bis 8 Entwicklungstage

- [ ] **Bestand sichern.** JSON-Import passend zum vorhandenen Export ergänzen. Vor dem Übernehmen Anzahl der Völker und Einträge zeigen, Datei prüfen, Konflikte melden und vorherige Daten sicherbar machen. Keine stillen Ersetzungen. Einen Export auf einer frischen Installation wiederherstellen und IDs, Reihenfolge, Daten und Texte vergleichen.
- [ ] **Bestehende Installation schützen.** Die bisherige Adresse, das App-Symbol und den Speicher unter `imker-pwa-state-v1` beibehalten. Eine neue Domain bekommt keinen automatischen Zugriff auf diese Daten. Vor einem Wechsel erst Export und Import auf zwei Geräten testen. Der Vater behält alle bisherigen Funktionen kostenlos.
- [ ] **Sprachkosten begrenzen.** Die aktuelle Route `app/api/transcribe/route.ts` nimmt Audio ohne eigenen Nutzernachweis entgegen. Vor Einladungen serverseitig Aufnahmegröße, Dauer, erlaubte Formate und Anfragen je Testzugang begrenzen. Geteiltes Monatsbudget mit Warnung und Abschaltung der Transkription vorsehen. Manuelles Schreiben bleibt möglich. Keine dauerhaften Schlüssel an den Browser geben.
- [ ] **Deutsch und Russisch.** Oberfläche und Transkriptionssprache gemeinsam umschaltbar machen. Der Server verwendet bisher fest Russisch. Bestehende Installationen bleiben russisch. Beispielaufnahmen mit beiden Sprachen und realen Stocknamen testen.
- [ ] **Offline-Grundfunktion.** Nach dem ersten Online-Start App, Journal und Texteingabe auch nach vollständigem Schließen im Flugmodus verfügbar machen. Der aktuelle Service Worker sichert die nötigen JavaScript- und CSS-Dateien nicht vollständig. Ohne Netz vor der Aufnahme auf Texteingabe hinweisen. Keine unbemerkten späteren Audio-Uploads.
- [ ] **Privatsphäre und Betrieb.** Vor dem ersten Diktat erklären, wohin Audio übertragen wird. Datenflüsse, Löschfristen, Anbieterbedingungen, Datenschutzinformationen, Impressum und Eignung des Hostings für kommerzielle Nutzung prüfen. Für die Beta nur mit Einwilligung Nutzungszeiten und Fehler erfassen, keine Texte oder Audiodateien in die Analyse übernehmen.

Die **Beta beginnt erst**, wenn ein Update mit alten Daten, die Wiederherstellung auf einem zweiten Gerät, ein Offline-Neustart, eine verweigerte Mikrofonfreigabe und ein ausgeschöpftes Sprachbudget ohne Verlust gespeicherter Einträge funktionieren. Auf echtem iPhone und Android testen.

### 2. Den Ablauf am Stand testen · etwa 3 bis 5 Entwicklungstage

Die drei Bereiche Diktat, Journal und Пасека bleiben erhalten. Der dritte Bereich heißt auf Deutsch „Völker“. Keine neue Startseite.

- [ ] Beim Wechsel des Volks die letzte geplante Kontrolle als kurze, aufklappbare Zeile anzeigen. Datum und Herkunft bleiben sichtbar. Ein fehlender Folgeauftrag erzeugt keine zusätzliche Karte. Ältere Aufgaben nicht als aktuell ausgeben.
- [ ] Pro Volk einen Entwurf lokal halten und nach versehentlichem Schließen wieder anbieten. Nach erfolgreichem Speichern nur den zugehörigen Entwurf entfernen. Das Bearbeiten eines alten Eintrags darf keinen neuen Entwurf überschreiben.
- [ ] Beim Diktieren bleibt klar, welches Feld aktiv ist. Nach dem Stoppen kann der Nutzer den Text korrigieren. Er bestätigt das Speichern selbst. Datum und Volk bleiben bei einer Korrektur gleich.
- [ ] Am Stand bei Sonne, mit einer Hand, mit Handschuhen und bei Wind testen. Bei unverständlicher Aufnahme muss man weiter tippen können. Bei einer falschen Stockzuordnung pausiert die Freigabe.

### 3. Pilot mit 12 Personen · vier Wochen mit echten Durchsichten

Im Winter die Wiederherstellung und Bedienung mit Beispielen testen. Die Rückkehrquote erst während tatsächlicher Standbesuche bewerten. Vier Personen mit 1–3 Völkern, vier mit 4–10 und vier mit mehr als 10 ansprechen. Nach Möglichkeit beide mobilen Betriebssysteme und beide Sprachen abdecken. Den Vater gesondert beobachten, damit er das Ergebnis nicht verzerrt.

**Vergleichstest.** Zwei identische Testvölker in unserer App und Imkado anlegen. Auf geeigneten iPhones zusätzlich Bienenstand oder BeeReady testen. Diktat nur vergleichen, wenn es im gewählten Tarif verfügbar ist. Reihenfolge zwischen den Personen wechseln. Die erste Einrichtung getrennt messen.

1. Volk 3 auswählen, den letzten geplanten Handgriff finden und laut wiedergeben.
2. „Zwei neue Rähmchen eingesetzt“ eintragen. Für den nächsten Besuch „Futter prüfen“ vormerken.
3. Eine Eingabe nachträglich von zwei auf drei korrigieren. Dann die App schließen, erneut öffnen und das Ergebnis beim richtigen Volk überprüfen.
4. Zum zweiten Volk wechseln und ohne Netz eine Textnotiz speichern. Nach Rückkehr des Netzes auf fehlende oder doppelte Einträge prüfen.

Pro Person benötigte Sekunden, Fehlzuordnungen, Korrekturen und Hilfestellungen festhalten. Vergleichswerte für Sprache und Text getrennt auswerten. Nach dem zweiten echten Besuch fragen, welche bisherige Methode die App tatsächlich ersetzt hat.

**Vorläufige Entscheidungskriterien** für diese kleine Stichprobe, keine Marktprognose.

| Messung | Ziel | Wenn verfehlt |
| --- | --- | --- |
| Erster Eintrag ohne Hilfe | Mindestens 10 von 12 | Einstieg und Feldwahl vereinfachen |
| Zeit vom Öffnen bis zur gespeicherten Kurznotiz | Median höchstens 30 Sekunden und schneller als die bisherige Methode | Langsamsten Schritt überarbeiten und erneut testen |
| Rückkehr bei mindestens zwei weiteren Besuchen | Mindestens 8 von 12 mit ausreichend Besuchsgelegenheiten | Gründe erfragen, keine weiteren Funktionen auf Verdacht |
| Verlorene oder falsch zugeordnete Daten | 0 | Veröffentlichung stoppen und Ursache beheben |
| Zahlungsbereitschaft nach dem Test | Mindestens 4 von 12 wählen ausdrücklich das Angebot für 19,99 €/Jahr oder 2,99 €/Monat | Kein Abo einbauen, erst Gegenangebot testen |

## Preistest und Kosten

**Kostenlos bleiben** beliebig viele lokale Völker, Text, Journal und Bearbeiten. Hinzu kommen Import, Export und fünf Diktatminuten pro Monat. Sprachfunktion von Anfang an erlebbar machen. Selbst nach Ablauf eines Abos bleiben alte Einträge lesbar, bearbeitbar und exportierbar.

**Premium** würde für 19,99 € im Jahr oder 2,99 € im Monat monatlich 60 Diktatminuten enthalten. Vor dem Limit warnen. Kein automatischer Aufpreis. Eine automatische Sicherung erst bewerben, wenn sie verlässlich wiederhergestellt werden kann. Kein Kauf in der geschlossenen Beta. Bei Ablehnung separat einen Einmalkauf für lokale Zusatzfunktionen testen, ohne lebenslange Serverkosten zu versprechen.

Der zuvor im [ElevenLabs-Dashboard](https://elevenlabs.io/app/developers/analytics/usage) beobachtete Schlüssel HONIG kam vom 7. Mai bis 12. Dezember 2026 auf 126 abrechenbare Anfragen, rund 38 Minuten und 0,197 USD ausgewiesenen Verbrauch. Das war ein Schlüssel in einem Teiljahr, keine repräsentative Stichprobe und kein Nachweis einer Einzelabbuchung. Die folgenden Beträge sind Modellwerte zum [öffentlichen API-Preis](https://elevenlabs.io/pricing/api) von 0,20 USD pro Audiostunde, vor Tarifbesonderheiten.

| Szenario | Diktat pro Jahr | Rechnerischer Sprachverbrauch |
| --- | ---: | ---: |
| 5 Minuten pro Monat | 1 Stunde | 0,20 USD |
| 60 Minuten pro Monat | 12 Stunden | 2,40 USD |
| 1.000 kostenlose Nutzer am Limit | 1.000 Stunden | 200 USD |
| 100 zahlende Nutzer am Limit | 1.200 Stunden | 240 USD |

100 Jahreskäufe ergäben 1.499 € Bruttoumsatz. Vor der Preisentscheidung tatsächliche Abrechnung, Wechselkurs, Steuern, Zahlungsgebühren, Betrieb, Support und kostenlose Nutzer einrechnen. Die Sprachkosten allein belegen keine Profitabilität.

## Veröffentlichung nach dem Pilot

1. **Bei erfolgreichem Pilot** zunächst eine deutsch-russische Web-App mit kurzer Installationshilfe, Beispieljournal, Kontaktweg und verständlicher Preisübersicht öffnen. Erst nach Prüfung von Checkout, Kündigung, Datenschutz, Verbraucherinformationen und Hosting echte Zahlungen annehmen. Nach dem ersten Monat Rückerstattungen, Sprachkosten und Supportbedarf auswerten.
2. **Bei wiederholten Installationsproblemen** den App Store oder Google Play für die betroffene Plattform prüfen. Vor einem Wechsel die Übernahme der bisherigen Daten auf einem echten Gerät vorführen. Keine zweite App allein für die Store-Präsenz entwickeln.
3. **Später nur bei nachgewiesenem Bedarf** automatische Sicherung, Gerätesynchronisierung oder eine weitere Sprache entwickeln. Wetter, Warenwirtschaft, Honigverkauf und umfassende Bestandsbücher bleiben vorerst außerhalb des Projekts.

Der nächste konkrete Umsetzungsschritt ist ein Wiederherstellungstest mit einer exportierten Beispieldatei und anschließend der passende Import. Parallel kann der Vergleichstest mit den bestehenden drei Ansichten vorbereitet werden.
