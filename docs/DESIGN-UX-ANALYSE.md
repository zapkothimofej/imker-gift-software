# Imker Logbuch · Design- und UX-Review

17. Dezember 2026 · Lokaler Produktionsbuild · Ergänzung zur [Bestandsaufnahme](WEBAPP-ANALYSE.md)

**Urteil für den Einsatz am Stand: Freigabe zurückstellen, bis sich ähnlich benannte Völker vor dem Speichern eindeutig unterscheiden lassen.** Das Risiko betrifft die Zuordnung einer Durchsicht. Es wurde keine falsche Speicherung durch die Software festgestellt. Sämtliche Empfehlungen sind Vorschläge für den Praxistest. Es liegen noch keine neuen Nutzerstimmen vor.

## Der wichtigste Befund in zwei Bildern

| Obstwiese Nord 1 | Obstwiese Nord 2 |
| --- | --- |
| ![Erstes Volk](ux-2026-12-17/webkitone.png) | ![Zweites Volk](ux-2026-12-17/webkittwo.png) |

**So lässt es sich nachstellen.** Zwei Völker mit diesen Namen anlegen. Bei beiden die erste Durchsicht öffnen und das Volk oben rechts wechseln. In WebKit bei 375 × 667 wechselte der Wert auf `hive-2`. Beide PNGs waren bytegleich. Die Auswahl zeigt „Volk Obst…“. In der [Völkeransicht](ux-2026-12-17/many.png) sind beide Namen zu lesen. Auch im [Journal](ux-2026-12-17/deskj.png) hängt die Lesbarkeit vom verfügbaren Platz ab.

**Entwurf zum Prüfen.** Den Namen auf kleinen Geräten in einer eigenen Zeile zeigen, bei Bedarf zweizeilig. Das vorangestellte „Volk“ kann bei Eigennamen entfallen. Die Auswahl muss erkennbar bedienbar bleiben. Mit Nummern am Anfang und Ende, ähnlichen Namen, Kontosymbol, Deutsch und Russisch testen. Erfolg bedeutet, dass man auch nach einer Unterbrechung das aktive Volk ohne Öffnen des Menüs benennen kann. [Auswahl](../app/components/journal-app.tsx#L416) · [Kürzung](../app/globals.css#L168)

## Vom ersten Besuch bis zum nächsten Standbesuch

### Einstieg, Anmeldung und Installation

Die Frage „Was war noch mal bei Volk 3?“ beschreibt die Aufgabe verständlich. Illustration, handgezeichnete Schrift und Biene geben der Startseite Wiedererkennungswert. Im Journal treten die Illustrationen zurück. Das schafft Platz für die eigenen Notizen. Auf 375 × 667 sind Öffnen, Installation und Beispiel direkt sichtbar.

- **Widerspruch beim Zugang.** Die [FAQ](../app/medova/landing.tsx#L14) verspricht eine Kontoanlage beim ersten Mal. Die [lokale Anmeldung](ux-2026-12-17/login.png) verlangt eine Einladung. Die [Anmeldeseite](../app/app/cloud/sign-in.tsx#L165) reagiert auf die Konfiguration. Die FAQ sollte dieselbe Regel verwenden. Vor einer öffentlichen Änderung den tatsächlichen Produktionsmodus verifizieren.
- **Erwartung an die Demo.** „Ohne Anmeldung ausprobieren“ öffnet ein [vorgegebenes Beispiel](ux-2026-12-17/webkitdemo.png). Auf der Startseite steht präziser „Ohne Anmeldung Beispiel ansehen“. Beide Einstiege gleich benennen. Gut gelöst ist der Hinweis, dass kein Mikrofon benutzt wird.
- **Installieren.** Die [iPhone-Anleitung](ux-2026-12-17/webkitios.png) beschreibt die Schritte zur Installation. Auf der Anmeldung konkurrieren Installation, drei Anmeldewege und Demo. Im Ersttest beobachten, ob jemand Installation für eine Voraussetzung hält. Erst dann über eine spätere Platzierung entscheiden.
- **Datenseite.** Die Gliederung nach Standort, Anmeldung und weiteren Funktionen unterstützt gezieltes Nachlesen. Für die Entscheidung vor dem Export ist der direkte Hinweis bei der Sicherung wichtiger. Beides erhalten.

### Durchsicht, Diktat und Foto

Die zwei Felder trennen Beobachtung und nächsten Schritt. Die Mikrofone bleiben unmittelbar beim jeweiligen Feld. Der leere Speicherknopf ist zurückhaltend, die aktive Aktion deutlich. Bei [fehlendem Mikrofonzugriff](ux-2026-12-17/chromiummic.png) bleibt der Hinweis beim Feld und erklärt die Texteingabe. Während WebKit auf das Mikrofon wartete, waren die Tabs gesperrt. Abbrechen im Feld gab sie wieder frei.

| [Letzter Plan](ux-2026-12-17/plan.png) | [Aufgeklappt](ux-2026-12-17/expanded.png) | [Bearbeiten](ux-2026-12-17/edit.png) |
| --- | --- | --- |
| ![Kurze Vorschau](ux-2026-12-17/plan.png) | ![Vollständiger Plan](ux-2026-12-17/expanded.png) | ![Bearbeitungsfelder](ux-2026-12-17/edit.png) |

- **Lange Pläne.** Die einzeilige Vorschau endet vor dem zweiten und dritten Arbeitsschritt. Vollständig aufgeklappt reicht der Speicherknopf im 375er Test bis an die Navigation. Zwei Zeilen als Variante gegen den heutigen Zustand prüfen. Dabei den Platz mit geöffneter Tastatur mitprüfen. [Stile](../app/globals.css#L1000)
- **Lange Einträge.** Beim Bearbeiten enden beide sichtbaren Texte mitten im Satz. Der Rest liegt im scrollbaren Feld. Ein sichtbarer Hinweis auf weiteren Inhalt oder ein mitwachsendes aktives Feld könnte die Kontrolle erleichtern. Die vollständige Notiz im Journal bleibt erhalten. [Textfelder](../app/globals.css#L236)
- **Unterbrechung.** Text und Foto sehen nach einem gemeinsamen Entwurf aus. Nach bestätigtem Neuladen bleibt nur der Text. Eine Bildvorschau sollte dieselbe Wiederherstellung wie der Text bieten oder klar vermitteln, bis wann sie flüchtig ist. Gespeicherte Fotos überstanden den Vergleichstest.
- **Erinnerung.** Ein Nachtrag ohne Plan entfernt den bisherigen Hinweis aus der nächsten Durchsicht. Der frühere Text bleibt im Journal. Erst beobachten, ob Imker einen Nachtrag als neue Durchsicht oder Ergänzung verstehen. Davon hängt ab, ob der letzte Plan weiter angezeigt werden sollte.

### Journal, Suche und Wiederherstellung

Die wiederkehrenden grünen und ockerfarbenen Beschriftungen erleichtern die Zuordnung zum Eingabeformular. Die leere Ansicht bietet direkt „Neuer Eintrag“ an. Das Speichern wechselt ins Journal und bestätigt den Erfolg am Eintrag.

- **Löschdialog.** Im [Dialog](ux-2026-12-17/remove.png) steht bei älteren Einträgen nur das Datum. Bei mehreren Durchsichten am selben Tag fehlt eine letzte Unterscheidung. Volk, Uhrzeit und eine kurze Textzeile ergänzen. „In den Papierkorb“ und die Wiederherstellung beibehalten. [Dialog](../app/components/note-history.tsx#L261)
- **Suchbereich.** Die Suche erscheint ab sechs aktiven Einträgen, bei laufender Suche oder gefülltem Papierkorb. Sie gilt für das ausgewählte Volk. Beim Wechsel verschwindet die Suchanfrage. Das kann wie ein wechselnder Funktionsumfang wirken. Testfrage „Finde die letzte Futterkontrolle, wenn du das Volk vergessen hast.“ Prüfen, ob eine Suche über alle Völker gebraucht wird. [Suchlogik](../app/components/note-history.tsx#L47)
- **Lange Listen.** Bei 250 synthetischen Einträgen erschien die Suche. Der erste Eintrag ließ sich zur Bearbeitung öffnen, löschen und wiederherstellen. Anfangs werden höchstens 30 angezeigt. Wiederholte gleich benannte Bearbeiten- und Löschen-Schaltflächen sind bei einer isolierten Ausgabe der Schaltflächen schwer zuzuordnen. Datum und Uhrzeit im zugänglichen Namen ergänzen. Mit VoiceOver prüfen.

### Völker, Standorte und Einstellungen

Die [Detailansicht](ux-2026-12-17/detail.png) bündelt Plan, neuen Eintrag, Journal und Verwaltung. Die [Standorteingabe](ux-2026-12-17/chromiumsite.png) lässt eine manuelle Eingabe ohne GPS zu. Ein einzelnes Volk nutzt eine eigene Ansicht. Die folgenden Befunde beziehen sich auf mehrere Völker.

- **Größere Bestände.** Bei 24 Völkern ohne Standort lag „Neues Volk“ in beiden Browsern bei y = 1382 CSS-Pixeln auf einem 667 Pixel hohen Bildschirm. Sortieren folgt darunter. Für den Aufbau eines Bestands „Weiteres Volk anlegen“ nach dem Hinzufügen testen. Häufig genutzte Karten sollten ihren Platz behalten. [Raster](../app/components/hive-selector.tsx#L159)
- **Filtern ändert die Auswahl.** Laut [Code](../app/components/hive-selector.tsx#L143) aktiviert ein Standortfilter zugleich das erste passende Volk. Beim Wechsel auf „Alle“ bleibt die bisherige Auswahl. In Verbindung mit gekürzten Namen ist ein unbemerkter Wechsel denkbar. Im Praxistest zwischen zwei Standorten wechseln lassen und vor der Eingabe nach dem aktiven Volk fragen.
- **Einstellungen.** Sprache, Diktat, Installation und Sicherung liegen unter Völker. Die Gruppierung innerhalb der Einstellungen ist klar. Ob der Einstieg für kontoweite Funktionen auffindbar ist, bleibt offen. Aufgabe ohne Menühinweis „Stelle nur die Diktiersprache um.“
- **Zurück.** Startseite → lokales Journal → Völker → Einstellungen → Browser-Zurück führte in Chromium und WebKit zur Startseite. Der sichtbare Zurück-Knopf führt zu Völker. Die internen Ansichten haben keinen eigenen Verlauf. Für Unterseiten und Dialoge ein einheitliches Zurück-Verhalten testen. [Navigation](../app/components/journal-app.tsx#L180)

### Offline, Konto und Vertrauen

Beim Aufruf der installierten Startadresse ohne Netz ist das Kontojournal nicht zugänglich. Nur bei vorhandenem lokalem Bestand erscheint „Lokales Journal öffnen“. Der Hinweis sollte ausdrücklich erklären, dass dies eine separate Kopie mit möglicherweise anderem Stand ist. Die bisherige [Offline-Prüfung](WEBAPP-ANALYSE.md) beschreibt den Ablauf.

Unter 760 Pixeln Breite oder bis 640 Pixel Höhe entfällt der sichtbare Text zum [Kontostatus](../app/globals.css#L943). „Gespeichert“ am Eintrag bestätigt noch keinen erfolgreichen Abgleich aller Bilder. Bei ausstehendem Abgleich oder Fehlern einen kurzen Text direkt beim Eintrag testen. Dies ist ein Befund aus dem Code. Eine angemeldete Sitzung auf zwei Geräten wurde nicht durchgespielt.

## Visuelles System und Barrierefreiheit

- **Schrift und Farbe.** Die kräftige Serifenschrift gibt den Seiten eine klare Überschrift. Onest hält Einträge und Bedienelemente gut unterscheidbar. Honiggelb markiert Mikrofone, aktive Navigation und Speichern, helle Gelbtöne markieren Hinweise. Der [Dunkelmodus](ux-2026-12-17/dark.png) bewahrt diese Hierarchie. Lesbarkeit bei direkter Sonne bleibt offen.
- **Desktop und Tablet.** Die [Durchsicht](ux-2026-12-17/desk.png) nutzt zwei Spalten. Auf 1440 × 900 liegt viel freie Fläche zwischen Speichern und unterer Navigation. Das [Journal](ux-2026-12-17/deskj.png) wechselt in eine schmalere Spalte. Für Schreibtischarbeit zuerst eine Variante mit dauerhaft sichtbarer Völkerliste neben dem Journal testen, falls häufig zwischen Völkern verglichen wird. Das Eingabeformular benötigt dafür keine zusätzlichen Felder.
- **Kleine Displays.** In den geprüften Standardansichten kein horizontaler Seitenüberlauf, auch bei [Russisch auf 320 Pixeln](ux-2026-12-17/ru.png). Ein künstlicher Belastungstest mit pauschal 24 Pixel großer Schrift verursachte in WebKit 588 Pixel Inhaltsbreite bei 375 Pixeln Fensterbreite. Das ist kein Nachweis für das Verhalten von Systemschrift oder Browserzoom. Diese separat testen.
- **Tastatur.** Escape schließt das Formular „Neues Volk“ und setzt den Fokus zurück. Bearbeiten fokussiert die Überschrift, Abbrechen wieder den Auslöser. Nach Strg+Enter und beim Wechsel in die Einstellungen lag der Fokus in Chromium auf dem Dokumentkörper. Die Erfolgsmeldung hat bereits eine Statusrolle. Zielüberschrift oder gespeicherten Eintrag als Fokusziel prüfen.
- **Trefferflächen und Bewegung.** In den vermessenen Standardzuständen keine sichtbaren Schaltflächen unter dem Prüfrichtwert 44 × 44 CSS-Pixel. Die kleinen Kreise der Fotosymbole haben größere Klickflächen. Bei reduzierter Bewegung blieb beim Öffnen des Dialogs eine 120-ms-Überblendung. Diese Details beibehalten.
- **Automatischer Check.** axe meldete bei 8 bzw. 24 Völkerkarten Abweichungen zwischen sichtbarem und zugänglichem Namen. Beispiel „Volk 1“ plus „Noch kein Eintrag“ gegenüber „Volk 1, Noch kein Eintrag“. Satzzeichen und das zusätzliche „Volk“ bei Eigennamen erklären den Prüfhinweis möglicherweise. Vor Einstufung mit Sprachsteuerung prüfen. Kein weiterer automatischer Treffer in den geprüften Zuständen. Das ist keine Zertifizierung.

## Nächste Feedbackrunde

1. Zwei ähnlich benannte Völker auswählen, kurz unterbrechen, dann ein Foto hinzufügen. Vor dem Speichern fragen „Wo landet der Eintrag?“
2. Einen längeren Plan mit drei Schritten ansehen lassen. Beim nächsten Besuch beobachten, welche Schritte wiedergefunden werden.
3. Einen kurzen Nachtrag anlegen, später eine ältere Notiz korrigieren und aus dem Papierkorb zurückholen. Auf Suchbereich, Zurück-Geste und Auswahl des richtigen Eintrags achten.
4. Eine Durchsicht ohne Empfang dokumentieren. Fragen „Was kannst du jetzt auf dem anderen Gerät sehen?“ Danach tatsächlichen Stand vergleichen.

Pro Versuch Gerät, Sprache, Ausgangszustand, erste Aktion, Hilfebedarf und Ergebnis festhalten. Falsche Zuordnung oder fehlende Daten getrennt von Geschmacksurteilen notieren. Keine Punktewertung ohne Nutzerfeedback.

## Prüfumfang und Grenzen

Lokaler Build, synthetische Daten, Chromium und WebKit. Geprüfte Größen von 320 × 568 über 375 × 667, 844 × 390 und 768 × 1024 bis 1440 × 900. Deutsche und ausgewählte russische Ansichten, helle und dunkle Darstellung. Die breite Screenshotserie verwendet Touch-Emulation auch bei Desktopbreite. Tastatur und Fokus wurden zusätzlich im normalen Chromium-Desktopprofil geprüft. Nicht jede Kombination wurde getestet.

Ardias Kommandozeile war nicht erreichbar. Die Checks liefen in isolierten Playwright-Kontexten. Anmeldung bis zur Eingabe, keine Codes oder OAuth-Anmeldung. Kein Live-Diktat, keine echten Standortdaten, keine Produktivkonten, keine Geräte- oder Screenreader-Abnahme. Die Aufnahmen zeigen den lokalen Stand. Historische Testergebnisse und heutige Sichtprüfung sind getrennt dokumentiert.
