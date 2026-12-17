# Imker Logbuch · Designkonzept für die Webapp

17. Dezember 2026 · Erster Entwurf zur gemeinsamen Besprechung

**Öffnen. Sprechen. Fertig.** Am Stand ist das Volk meist schon bekannt. Der Imker soll gleich lossprechen können, auch wenn er nur eine kurze Beobachtung festhalten will. Beim nächsten Besuch muss er das richtige Volk erkennen und die letzte Notiz wiederfinden. Am Schreibtisch stehen Lesen, Suchen und Korrigieren im Vordergrund.

[Zusammenhängender Handy-Prototyp](entwuerfe/mobil.html) · [Ansichten zum Durchklicken](DESIGNKONZEPT.html) · [Bestandsaufnahme](WEBAPP-ANALYSE.md) · [Design- und UX-Analyse](DESIGN-UX-ANALYSE.md) · [Plattformentscheidung](DECISIONS.md)

## 1. Was wir aus der Feedbackrunde mitnehmen

„Voll und leer gleichzeitig“ zieht sich durch die App. Große leere Felder und Karten verbrauchen Platz. Gleichzeitig konkurrieren kleine Symbole, wiederholte Überschriften und Hinweise mit dem eigenen Text. Für jede Ansicht klären wir deshalb zuerst, was der Imker hier erledigen will.

| Bereich | Dein Feedback und gemeinsame Richtung | Mein Vorschlag für den ersten Entwurf |
| --- | --- | --- |
| Durchsicht | Ein großes Textfeld, Mikrofontaste beibehalten, weniger Statuswörter. Abstand zwischen Speichern und Tabbar prüfen. Tutorial grundsätzlich behalten. | Ein Schreibbereich mit Foto und Mikrofon. Speichern direkt darüber, wo die Navigation beginnt. |
| Journal | Bisheriges Journal mit offenen Karten behalten. Das Datum soll optisch mit den Symbolen mithalten. Suche genauer prüfen. | Pro Eintrag eine Karte. Einklappen bleibt eine frühere Idee. |
| Völker | Eigener Tab bleibt vorerst. Die lokal überarbeitete Variante B ist ein Zwischenstand. Funktionen sollen leicht auffindbar sein. | Eine kompakte Liste mit Standortgruppen gegen das bestehende Raster testen. |
| Einstellungen | Zahnrad oben rechts. Die bisherige Sammlung großer Blöcke wirkt unübersichtlich. | Eigene Seite ohne Tabbar mit Konto oben, kompakten Zeilen und Unterseiten. |
| Anmeldung | Öffentliche Registrierung. Installation und Demo lenken hier ab. | Gemeinsamer Einstieg für neue und bestehende Nutzer mit Google und E-Mail-Code. |
| Startseite | Gestaltung gefällt. Zwei Wege zum selben Ziel und die bisherige Produktdemo überzeugen nicht. | Eine Hauptaktion im ersten Bildschirm und ein kurzer Durchlauf mit der echten Oberfläche. |
| Desktop | Die heutige Desktop-Fassung überzeugt nicht. | Übersicht links, Journal rechts. Die Desktop-Aufgaben noch mit Nutzern überprüfen. |

**Stand der Umsetzung.** Die lokale Webapp verwendet im Journal Allo, die weiche Karte, das Dock und die gruppierten Einstellungen. Neue Durchsichten haben ein Feld. Bei bestehenden Entwürfen mit Plan und beim Bearbeiten bleiben die bisherigen Felder zugänglich. Die Suche im aktiven Volk unterstützt deutsche und russische Datumsangaben und mehrere Suchwörter. Die Völkerverwaltung behält ihr Raster und die Sortierung.

**Weitere lokale Umsetzung.** „Vorführung“ zeigt die Durchsicht im proportional skalierten Handy. „Wiese“ bietet die in der jeweiligen Clerk-Instanz aktivierten Anmeldeverfahren an. Das freiwillige Tutorial verwendet einen separaten Beispieltext. Die Journalsuche kann alle aktiven Völker einbeziehen und zeigt bei jedem Treffer das zugehörige Volk. Gelöschte Einträge und archivierte Völker bleiben aus der Suche heraus.

Ab 1024 CSS-Pixeln öffnet „Kombi“ das Journal mit Standortliste. Bearbeiten öffnet rechts eine zweite Spalte. Eine laufende mobile Aufnahme bleibt während eines Größenwechsels bedienbar. Die Entscheidung zur manuellen Erinnerung und der Praxistest an echten Geräten bleiben offen.

### Was die Einträge belegen

Die Sichtung umfasste 79 Datensätze. Zwei Testeinträge lagen im Papierkorb. Die 77 aktiven Notizen stammen aus einem russischsprachigen Journal mit zehn Völkern. Die Eingabeart und die Identität des Verfassers lassen sich daraus nicht sicher ableiten.

- **63 von 77** hatten kein separat ausgefülltes Feld für den nächsten Besuch. Einige enthielten trotzdem Pläne im normalen Text. Nur zwei Einträge bestanden allein aus einem Plan.
- **29 von 77** enthielten mehr als 200 Zeichen. Der längste hatte 886. Die Leseansicht braucht ausreichend Platz für längere Gedanken.
- **Viermal** gab es für ein Volk zwei Einträge am selben Kalendertag. Zweimal waren Beobachtung und Plan auf zwei Notizen verteilt. Ein Zeitstempel allein beweist keinen gemeinsamen Besuch.
- **46 von 77** berührten bei manueller Zuordnung mindestens zwei der fünf untersuchten Themen. Das spricht für einen Versuch mit mehreren Suchbegriffen pro Notiz. Die automatische Erkennung ist noch ungeprüft.
- Keine der aktiven Notizen enthielt ein Foto. Die bisherigen Fotoversuche beruhen auf Testdaten.

Diese Stichprobe gibt Hinweise für den Entwurf. Ob er am Stand wirklich Zeit spart, muss der Praxistest zeigen. Alle Beispiele im Entwurf sind erfunden.

## 2. Der Ablauf am Handy

### Durchsicht · Sofort anfangen

**Aktueller Favorit ist die [weiche Karte](entwuerfe/karte-blatt.html).** Sie verbindet die runde Form der bisherigen Journalkarten mit feinen Schreiblinien und Allo auf Rundung 50. Die Biene bleibt neben dem Datum. Randlinie und Lesezeichen entfallen. [Rand mit Biene](entwuerfe/notizbuch.html) bleibt als frühere Variante zugänglich.

**Navigation.** Gewählt ist das [schwebende Dock](entwuerfe/tabbar.html). Der aktive Bereich zeigt Symbol und Namen auf Honiggelb. Bei einem Fingertipp bewegen sich die Symbole und die Markierung zusammen in 205 ms zum Nachbarn oder in 245 ms über zwei Positionen. Die bisherige Beschriftung blendet aus, die neue ein. Erneutes Tippen lenkt die Bewegung direkt um. Bei Tastaturbedienung oder reduzierter Bewegung erfolgt der Wechsel sofort. Die bisherige Tabbar bleibt im Prototyp zum Vergleich verfügbar.


1. Mit aktiver Sitzung öffnet sich die Durchsicht beim zuletzt gewählten Volk. Der volle Name steht oben mit einem Pfeil für die Auswahl. Der Standort darunter hilft bei gleichen Namen. Bei langen Namen darf der Titel umbrechen. Auch die letzte Ziffer muss sichtbar sein. Rechts bleibt das Zahnrad.
2. Wenn eine Erinnerung vorhanden ist, erscheint sie als kurze Zeile mit Bezug zum letzten Besuch. Sie lässt sich vollständig öffnen. Fehlt sie, führt „Letzter Besuch“ direkt zur letzten Notiz. Beim ersten Besuch entfällt diese Zeile.
3. Ein gemeinsames Feld nimmt Diktat und getippten Text auf. Ein Antippen startet, ein weiteres stoppt. Die Taste bleibt an derselben Stelle. Während der Aufnahme genügen Wellenform, Zeit und Stopp. Der zugängliche Status bleibt erhalten. Nur Abweichungen wie „Text folgt nach dem Stopp“ brauchen eine sichtbare Erklärung.
4. Eine Fototaste öffnet Kamera oder Mediathek. Bis zu drei Bilder erscheinen als kleine Vorschauen im Entwurf. Beim Wechsel zwischen Völkern bleiben Text und Bilder getrennt. Auch nach einem Neuladen müssen beide zusammen wieder erscheinen. Das ist ein Ziel, derzeit übersteht nur der Text das Neuladen zuverlässig.
5. „Eintrag speichern“ bleibt direkt über der Navigation erreichbar. Bei offener Tastatur weicht die Tabbar und Speichern bleibt oberhalb der Tastatur. Lange Texte scrollen mit der Seite. Das aktive Wort bleibt sichtbar. Ein leerer Entwurf bietet keine aktive Speicheraktion.
6. Nach dem Speichern zeigt das Journal den neuen Eintrag beim gewählten Volk. Ein freiwilliger Wechsel zum nächsten Volk darf die Auswahl nie automatisch verändern. Für den Praxistest vergleichen wir diesen Abschluss mit dem Verbleib in der Durchsicht.

**Offene Frage zum Plan.** Als ersten Versuch bieten wir im Menü einer gespeicherten Notiz „Für nächstes Mal merken“ an. Der Nutzer kann einen Satz aus dem Original auswählen. Die Markierung verweist auf die Notiz und bleibt bis zum Abhaken sichtbar. Ein Nachtrag ohne Plan überschreibt sie nicht. Die normale Aufnahme braucht dafür keinen zusätzlichen Schritt. Als einfachere Vergleichsvariante reicht zunächst die letzte vollständige Notiz mit einem direkten Weg ins Journal. Alte Planfelder bleiben lesbar, einschließlich reiner Planeinträge. Historische Pläne werden nicht pauschal als offene Aufgaben behandelt.

**Einführung.** Beim ersten Start ist „Beispiel ansehen“ freiwillig. Dieselbe Durchsicht wird mit Beispieldaten gefüllt und als Beispiel gekennzeichnet. Die eigene Auswahl, Entwürfe und das Mikrofon bleiben unberührt. „Loslegen“ führt zurück. Später ist das Beispiel unter Hilfe erreichbar.

### Journal · Was war beim letzten Mal?

[Journalentwürfe ausprobieren](entwuerfe/journal.html) · „Seiten“ öffnet einzelne Notizblätter, „Chronik“ ordnet die Einträge an einer Zeitlinie an und „Blättern“ zeigt einen Tag auf einmal. Die drei Varianten verwenden dieselben erfundenen Daten. Nach dem Vergleich bleibt das bisherige Journal die Grundlage.

- Das aktive Volk bleibt im Kopf erkennbar. Der jüngste Besuch steht offen mit Datum, Uhrzeit, Originaltext, Bildern und gegebenenfalls gemerktem Satz. Frühere Einträge behalten die Bedeutung ihrer beiden Felder.
- Ältere Einträge bleiben vollständig sichtbar. Die bisherigen Aktionen zum Bearbeiten und Löschen bleiben an der Karte. Vor dem Löschen helfen Volk, Datum, Uhrzeit und Textanfang. Papierkorb und Wiederherstellung bleiben erreichbar.
- **Reihenfolge.** Der jüngste Eintrag steht oben. Mehrere Einträge desselben Tages behalten getrennte Uhrzeiten und Texte. Die Anzeige nennt das Datum, ohne einen gemeinsamen Besuch zu behaupten. Sicher unterscheiden lassen sich zwei Besuche erst durch Rückmeldung. Keine Daten werden zusammengeführt.
- **Suche.** Eine Lupe ist unabhängig von der Anzahl verfügbar. Die Suchansicht zeigt „Dieses Volk“ und optional „Alle Völker“. Sie durchsucht alle Einträge im gewählten Bereich, zeigt Fundstellen mit Volk und Datum und öffnet direkt die passende Stelle. Zurück erhält Anfrage und Position. Papierkorb bleibt getrennt.
- **Prüffälle.** „13 Dezember“, „13. Dezember“ und „13.12“ sollen denselben Tag finden. „Futter prüfen“ soll auch „Futtervorrat prüfen“ finden. Russische Wortformen und verschiedene Schreibweisen eines Produkts separat prüfen. Bei null Treffern Suchbereich sichtbar lassen und „Alle Völker durchsuchen“ anbieten. Änderungen dürfen einen gerade bearbeiteten Treffer nicht unter dem Cursor verschwinden lassen.
- **Leer.** „Noch kein Eintrag für dieses Volk“ und „Erste Durchsicht“. Bei langer Ladezeit erscheint der bisherige Stand, sofern der Zugriff sicher möglich ist. Ein fehlgeschlagener Abruf darf kein leeres Journal vortäuschen.

### Völker · Variante B zuerst

[Drei Entwürfe für die Völkerverwaltung](entwuerfe/voelker.html) · Raster mit Filtern, Liste mit aufklappbaren Standorten und Einzelansicht je Standort. Die Vorschau verwendet erfundene Daten für 1, 10 oder 25 Völker. Ein Wechsel des Testbestands setzt die Beispiele zurück.

**Gewählt ist das [Raster mit dezentem Standortfilter](entwuerfe/voelker.html?dock).** Oben gleitet eine weiße Auswahl auf einem beige-grauen Hintergrund ohne Schatten zwischen „Alle“ und den Standorten. „Neues Volk“ hat eine dezente Kontur. Unten wechselt das Dock den Hauptbereich. Der Standortfilter ändert das aktive Volk nicht. „Neues Volk“ bleibt oben. Die Karten zeigen den Namen und das Alter der letzten Notiz. Tippen auf den Namen öffnet die Details mit Wegen zu Durchsicht und Journal. Bei nur einem Volk stehen die Details direkt bereit. Sortieren bleibt zunächst lokal. Im Konto wird archiviert. Endgültiges lokales Löschen braucht einen eindeutigen Hinweis.

Prüfen, ob ein Raster mit zehn nummerierten Völkern schneller ist als eine Liste bei ähnlichen Namen und mehreren Standorten. Erst später Variante A mit integrierter Verwaltung in der Auswahl betrachten. Keine automatische Zustandsbewertung und kein Statistik-Dashboard.

### Einstellungen · Zahnrad rechts oben

[Drei Einstellungsentwürfe ausprobieren](entwuerfe/einstellungen.html) · „Gruppen“ bündelt Zeilen, „Direkt“ bietet beide Sprachschalter auf der Startseite und „Kompakt“ führt über vier Kategorien in die Details. Konto, Synchronisierung und Sicherungen sind simuliert. Aktueller Favorit ist „Gruppen“.

Von jeder Hauptansicht erreichbar. Zurück bringt den Nutzer zum vorherigen Volk, Entwurf und zur Leseposition. Die Seite hat keine untere Navigation.

1. **Mein Konto** mit Adresse und Abgleichstatus. Synchronisieren und Abmelden im Detail. Lokal stattdessen „Auf diesem Gerät“ mit Anmeldeoption und Erklärung der Übernahme.
2. **Allgemein** mit „Sprache“ und „Diktiersprache“. Beide zeigen die aktuelle Wahl und bleiben unabhängig. Deutsch ist Standard. Eine explizite russische Auswahl bleibt erhalten. Das Erscheinungsbild folgt zunächst dem System.
3. **Daten und Sicherungen** mit Export, Import, früheren Ständen und Übernahme vom alten Weblink, soweit verfügbar. Vor dem Export sichtbar machen, dass die JSON-Datei keine Bilder enthält. Vor dem Import Änderungen und Konflikte zeigen.
4. **Hilfe** mit Beispiel, Installation im Browser, Kontakt und Datenschutz. Eine bereits installierte App braucht keine Installationsanleitung im Hauptablauf.

## 3. Einstieg und Desktop

### Landingpage und Anmeldung

[Die drei Landingpage-Entwürfe](entwuerfe/landingpage.html) zeigen dieselbe Durchsicht aus drei Blickwinkeln. „Vorführung“ spielt das Beispieldiktat im Handy ab, „Mitmachen“ bietet eine bearbeitbare Notiz, „Zwei Besuche“ verbindet die Durchsicht mit dem Wiederfinden eine Woche später. Die Demo läuft lokal ohne Mikrofon. „App öffnen“ führt zur öffentlichen Webapp. Gewählt ist „Vorführung“ mit proportional skaliertem Handy und Inhalt im Format 393 × 852. [Animationsvergleich](entwuerfe/landingpage.html?film) mit simulierten Berührungen, zeitlich abgestimmter Wellenform, Text und Übergang ins Journal. Die 6,4 Sekunden lange Vorschau ist stumm und lässt sich anhalten oder wiederholen.

**Gewählt ist [Wiese](entwuerfe/anmeldung.html)** mit kleiner Biene über der Überschrift und der Landschaft am unteren Bildschirmrand. „Direkt“ und „Logbuch“ bleiben zum Vergleich verfügbar. Alle drei Varianten simulieren Google und den E-Mail-Code. Testcode 123456. Es werden keine E-Mails verschickt und keine Konten angelegt.

„Was war noch mal bei Volk 3?“, handgezeichnete Schrift, Biene und Landschaft bleiben. Im Kopf stehen Marke und Sprache. Im ersten Bildschirm führt „App öffnen“ zum Journal oder zur Anmeldung. Die zweite gleichartige Aktion „Anmelden“ entfällt. „Beispiel ansehen“ springt zur Produktvorführung. Installation bleibt nach dem Einstieg in der Hilfe erreichbar.

Die Vorführung folgt einem erfundenen Beispiel vom Antippen des Mikrofons über den Text bis zum gespeicherten Eintrag. Der nächste Besuch zeigt, wie man die Information wiederfindet. Für die Veröffentlichung die tatsächlich verfügbare Oberfläche aufnehmen. Kein echtes Mikrofon, kein eigener Account, kein automatischer Ton. Mit reduzierter Bewegung lassen sich die Schritte einzeln lesen. Der öffentliche Auftritt zeigt keine unfertige KI-Funktion.

Auf der Anmeldung stehen Logo, Sprache, „Anmelden“, Google und E-Mail. Das E-Mail-Feld öffnet sich erst nach „Mit E-Mail fortfahren“. Ein kurzer Hinweis erklärt die Kontoanlage beim ersten Anmelden. Nur tatsächlich aktivierte Anbieter anzeigen. Apple ist im zuletzt geprüften Live-Stand nicht aktiv. Nach Versand folgen Zieladresse, sechsstelliger Code, „Adresse ändern“ und erneuter Versand. Fehler bleiben beim Feld. Keine Einladung, Installation oder Demo auf dieser Seite. Eine laufende Sitzung führt direkt ins Journal.

### Desktop · Lesen und Bearbeiten mit Kontext

[Interaktive Desktop-Entwürfe](entwuerfe/desktop.html) mit gemeinsamen Beispieldaten. Am Desktop werden bestehende Einträge gelesen, gesucht und bearbeitet. Neue Einträge entstehen mobil. In „Kombi“ bleibt die Schreibfläche geschlossen, bis jemand bei einem Eintrag auf den Stift klickt.

Die linke Spalte zeigt zunächst nur die Völker des aktiven Standorts. Weitere Standorte lassen sich aufklappen. Beim Wechsel aktualisiert sich das Journal sofort. Die Biene startet 145 ms später und fliegt je nach Entfernung in 400 bis 640 ms in einem kleinen Bogen zum ausgewählten Volk. Bei reduzierter Bewegung und Tastaturbedienung wechselt sie sofort.

Tastaturwege für Suche, Speichern und Zurück vorsehen. Nach dem Schließen kommt der Fokus zum Auslöser zurück. Am Tablet entscheidet die verfügbare Breite, ob Auswahl und Journal nebeneinander passen. Die Nutzung am Schreibtisch ist bislang eine Hypothese.

## 4. Gestaltung und Zustände

| Element | Erste Vorgabe |
| --- | --- |
| Farbe | Warmes Papier `#FAF7EF`, Tinte `#392616`, Honig `#FFC044`. Honig hebt die nächste Aktion hervor. Rot bleibt Stopp, Fehlern und destruktiven Aktionen vorbehalten. |
| Typografie | [Allo von Josh Puckett](https://allo.joshpuckett.me/) in Version 1.2.5 ist lokal in den Skizzen eingebunden ([SIL OFL 1.1](../app/fonts/allo-license.txt)). Die variable Webschrift enthält Deutsch und Russisch. Erste Variante mit Rundung 50 für Titel und Text. Vollkorn und Onest bleiben zum Vergleich wählbar. |
| Hierarchie | Volkstitel 28–32 px, Notizen 18 px, Datum zunächst 20 px, Zusatzinfos 14–15 px. Datum und Symbole optisch aufeinander abstimmen. |
| Abstände | Handy außen 16–20 px, zusammengehörige Elemente 8 px, Abschnitte 20–24 px. Feine Trennlinien zwischen Einträgen. Eine eigene Fläche nur für Dinge, die zusammen bearbeitet werden. |
| Bedienung | Mikrofontaste 56 × 56 px mit 26-px-Symbolfeld. Weitere Tippziele mindestens 44 × 44 px. Sichtbarer Tastaturfokus. Status nie allein über Farbe vermitteln. |
| Bewegung | Kurze Rückmeldung beim Tippen, ruhiges Aufklappen, stabiler Platz für die laufende Aufnahme. Bei reduzierter Bewegung keine Verschiebung. Dunkelmodus folgt dem System. |

### Wenn etwas schiefgeht

- **Kein Mikrofon.** „Kein Zugriff auf das Mikrofon. Du kannst hier tippen.“ Text und Fotos bleiben erhalten.
- **Kein Netz im geöffneten Journal.** „Auf diesem Gerät gespeichert“ erst nach erfolgreichem lokalem Schreiben. Ausstehende Fotos gesondert kenntlich machen. „Synchronisiert“ erst nach vollständigem Abgleich.
- **Neustart ohne Netz.** Die Kontoseite ist derzeit dann nicht zugänglich. Ein älteres lokales Journal deutlich als separaten Bestand kennzeichnen. Keine stillen Wechsel, keine privaten Kontoseiten im öffentlichen Cache.
- **Speicher voll oder Konflikt.** Entwurf stehen lassen, Fehler benennen und Wiederholen oder Sicherung ermöglichen. Beim Wechsel des Kontos keine fremden Entwürfe anzeigen.
- **Navigation.** Browser-Zurück schließt zuerst die offene Unteransicht. Bei ungespeicherten Bearbeitungen Abbruch bestätigen. Während einer Anfrage bleiben Abbrechen und erkennbare Rückmeldung erreichbar.

## 5. Was wir zuerst testen

1. **Ein Besuch und der nächste.** Mit zwei ähnlich benannten Völkern eine kurze und eine lange Notiz erfassen. Unterbrechen, fortsetzen und das richtige Volk vor dem Speichern benennen lassen. Prüfen, ob eine manuelle Markierung gebraucht wird.
2. **Wiederfinden.** Zwei Notizen am selben Tag, eine davon nur mit einem Plan. Einen älteren Satz über Suche finden, ändern, löschen und wiederherstellen. Mit dem heutigen Ablauf vergleichen.
3. **Verwalten.** In einem Bestand mit 1, 10 und 25 Völkern ein Volk hinzufügen, den Standort wechseln und ausschließlich die Diktiersprache ändern. Liste und Raster vergleichen.
4. **Einstieg und Desktop.** Eine neue Person ohne Erklärung bis zum ersten eigenen Eintrag beobachten. Am Rechner zwei Völker nacheinander nachschlagen und eine Notiz korrigieren.
5. **Praxistest.** Auf echtem iPhone und Android, im Browser und installiert, mit Tastatur, großer Schrift, Deutsch und Russisch, draußen und bei Netzverlust testen. Für riskante Versuche Testdaten nutzen. Zeit, Hilfebedarf, Fehlzuordnung und fehlende Inhalte gegenüber der bisherigen Methode festhalten.

**Später prüfen.** Automatische Strukturierung und Aufgabenextraktion, Suche über verwandte Begriffe, mehrere Völker pro Tätigkeit, Volkauswahl per Sprache und Variante A. Originaltexte bleiben erhalten. „Königin nicht gesehen“ darf nie als „keine Königin“ erscheinen. Eine freiwillige Korrektur muss möglich sein. Die Webapp hat Vorrang. Eigenständige Android- und iOS-Apps folgen nach erfolgreichem Praxistest, Uhren später.


### Später untersuchen · Stockkarten und Klassifizierung

Vor dem Entwurf von Kategorien echte, freigegebene Stockkarten aus der Praxis und leere Vorlagen vergleichen. Die Recherche steht noch aus. Festhalten, welche Angaben einmal pro Volk, je Besuch oder als Verlauf erfasst werden. Auch Kürzel, Mengen, Einheiten, freie Notizen und Felder beachten, die in der Praxis leer bleiben.

Die Muster mit deutsch- und russischsprachigen Beispielen aus dem Journal abgleichen. Pro möglicher Kategorie prüfen, ob sie beim Wiederfinden oder Vergleichen hilft und ob sie sich sicher aus einem Satz ableiten lässt. Beobachtung, Vermutung, geplante und ausgeführte Maßnahme unterscheiden. Fehlende Angaben bleiben offen. Erst danach über Suchfilter und Darstellung entscheiden. Zusätzliche Pflichtfelder sind nicht vorgesehen.
