# Imker Zucht · Produkt- und Entwicklungsplan

Stand 17. Dezember 2026 · Konzept für die erste Saison · Keine Implementierung

**Entschieden ist eine eigenständige App.** „Imker Zucht“ ist der Arbeitsname. Plattform, Funktionsumfang, Kontoverknüpfung und Geschäftsmodell sind Vorschläge. Der Plan ist keine imkerliche Arbeitsanweisung. Die hier aufgeführten Fachbeispiele dienen zur Prüfung künftiger Berechnungen.

## 1. Welches Versprechen die App erfüllen soll

Am Abend plant eine Züchterin die nächsten Serien vom festen Belegstellentermin aus. Morgens sieht sie, welche Arbeiten heute kritisch sind. Am Stand trägt sie mit wenigen Handgriffen ein, wie viele Zellen angenommen wurden. Danach weiß sie, wie viele Kästchen sie braucht, ob die geplante Menge noch erreichbar ist und welche Entscheidungen offen sind. Wochen später kann sie für jede abgegebene Königin die Herkunft nachvollziehen.

Die erste Zielgruppe zieht regelmäßig mehrere Serien auf, arbeitet allein oder mit einer Hilfsperson und nutzt heute Papier, Kalender oder Tabellen. Die erste Version wird für eine verantwortliche Person pro Betrieb geplant. Mehrere Geräte derselben Person müssen funktionieren. Gemeinsame Bearbeitung durch ein Team folgt erst nach einem eigenen Praxistest.

| Wer | Was zuerst funktionieren muss | Was warten kann |
|---|---|---|
| Eigenbedarf | Eine Serie planen und die Töchter den eigenen Völkern zuordnen | Kunden und Versand |
| Regelmäßige Nachzucht | Überschneidungen, Ausfälle, Kästchen und Belegstellen koordinieren | Betriebswirtschaft |
| Verkauf | Zielmenge und Abgabetermin im Blick behalten | Rechnungen und Shop |
| Organisierte Zucht | Herkunft, Zuchtbuchnummer und Anpaarung sauber erfassen | Verbandsanbindung und formale Leistungsprüfung |

Die kritischste Annahme ist, dass Züchter während der Arbeit bereit sind, wenige strukturierte Angaben zu machen, wenn ihnen das später eine zweite Liste erspart. Das prüfen wir vor der Entwicklung.

## 2. Zwei eigenständige Produkte

- Eigener Einstieg, eigenes Icon, eigene Installation, eigene Hilfe und unabhängige Veröffentlichungen. Ein Nutzer kann ausschließlich Imker Zucht verwenden.
- Im Logbuch bleiben Navigation, Startseite und die normale Durchsicht unverändert. Ohne Verknüpfung erscheinen dort keine Zuchtfelder, Werbung oder leeren Menüs.
- Bestehendes Konto optional wiederverwenden. Niemand muss erst ein Logbuch anlegen oder ein fiktives Volk erstellen. Anmeldung und Datenfreigabe sind getrennte Entscheidungen.
- Gleiche vertraute Schrift, Bedienelemente, Spracheinstellungen und Rückmeldungen. Die Zucht übernimmt die Allo-Schrift, Papierfarben, Originalbiene und Honig-Navigation des Logbuchs. Die Inhalte und der App-Name unterscheiden die Produkte. Deutsch als Standard, Russisch separat wählbar. Fachbegriffe von zweisprachigen Imkern prüfen lassen.
- Jeder neue Hauptbereich muss eine wiederkehrende Arbeit am Stand unterstützen. Seltene Funktionen gehören an das betreffende Objekt oder in die Einstellungen.

### Was zwischen den Apps fließt

| Vorgang | Verhalten |
|---|---|
| Zuchtmutter auswählen | Eigene Kennung eingeben oder nach Freigabe ein Logbuchvolk als Herkunft auswählen. Das Volk und die Königin behalten getrennte Identitäten. |
| Königin einsetzen | Zielvolk und Datum bestätigen. Zucht speichert die Umsetzung. Das Logbuch erhält genau einen verknüpften Eintrag mit Herkunft, Kennung und Datum. |
| Bereits besetztes Volk | Bisherige Zuordnung anzeigen und nach dem tatsächlichen Wechsel fragen. Keine Königin automatisch als verstorben markieren. |
| Fehler korrigieren | Korrektur mit Bezug zum ursprünglichen Vorgang abgleichen. Text des Imkers im Logbuch bleibt erhalten. |
| Verbindung lösen | Weitere Übertragung endet. Bereits übernommene Einträge bleiben lesbar. Vor dem Löschen klar zwischen App-Daten und Gesamtkonto unterscheiden. |

Die erste Pilotserie muss ohne diese Verbindung vollständig durchführbar sein. Automatische Übernahme erst nach erfolgreichem Test mit zwei Konten, Netzverlust und wiederholter Übertragung.

## 3. Was veröffentlichte Zuchtverläufe für den Entwurf zeigen

Als erstes Verfahren für den Entwurf wählen wir die Zucht im weiselrichtigen Volk nach dem Kirchhainer Beispiel in Abschnitt 5. Der Grund ist die gute Prüfbarkeit. Zwei überlappende Serien, ein Monatswechsel und feste Zieltermine sind vollständig dokumentiert. Wie verbreitet die Methode ist, lässt sich daraus nicht ableiten. Die App muss daneben laufende Serien ohne Vorlage aufnehmen können.

### Ablauf A · Ein Arbeitsschritt hängt vom Verfahren ab

Im [Arbeitsblatt 865 aus Kirchhain, Seiten 3 und 5](https://www.carnica.ch/index.php/downloads-947.html?file=files%2Fcto_layout%2Fpdf%2FBieneninstitut_Kirchhain_Koeniginnenzucht.pdf#page=3) ist beim Anbrüter das Umhängen einen Tag nach dem Umlarven vorgesehen, beim weiselrichtigen Volk im zweiten Beispiel vier Tage danach. Bei gleichem Start am 16. wären das der 17. und der 20. Das Blatt nennt beim Anbrüter außerdem eine frühere Käfigoption in Klammern. Diese darf keine zweite Pflichtaufgabe auslösen.

**Folge für den Entwurf.** Verfahren vor dem Kalender wählen. Bei „weiß ich nicht“ einen manuellen Plan anbieten. Beim Wechsel der Methode abweichende Termine einzeln zeigen. Die Quelle von 2010 ist ein Rechenbeispiel. Vor kritischen automatischen Hinweisen braucht es eine aktuelle fachliche Prüfung.

### Ablauf B · Nur ein Teil ist geschlüpft

Das [Imkertagebuch vom 17. Mai 2024](https://imkertagebuch.blogspot.com/2024/05/?m=1) beschreibt eine Kontrolle von acht gekäfigten Zellen. Zwei Königinnen waren geschlüpft und wurden eingesetzt. Sechs waren beim Kontrollzeitpunkt noch nicht geschlüpft. Zwei dieser sechs wurden zur Untersuchung geöffnet. Ein anderer Eintrag desselben Tages beschreibt die Vorbereitung von 75 Kästchen aus zwei Gruppen mit 55 und 20 Zellen. Diese beiden Vorgänge getrennt halten.

**So muss die App den ersten Fall abbilden.**

1. Vor dem Besuch stehen acht erwartete Schlupfergebnisse und keine bestätigte Kästchenbelegung im Plan.
2. Nach der ersten Zählung sind zwei geschlüpft und sechs noch offen. Nach dem Einsetzen sind genau zwei Kästchen belegt.
3. Das Öffnen zweier Zellen wird als eigenes Ereignis erfasst. Vier ungeöffnete Zellen bleiben zur Kontrolle. Für die zwei untersuchten Zellen keinen späteren Ausgang erfinden.
4. Eine Unterbrechung darf die Eingabe nicht verlieren. Beim Fortsetzen sind bereits bearbeitete Positionen sichtbar. Bei der größeren Sammelaktion müssen beide Herkunftsgruppen trotz gemeinsamer Vorbereitung unterscheidbar bleiben.

### Ablauf C · Ausfälle treten an unterschiedlichen Stellen auf

Ein [Erfahrungsbericht im Imkerforum, Juni 2024](https://www.imkerforum.de/forum/thread/80502-k%C3%B6niginnenzucht/?pageNo=4) schildert drei Serien. In einer schlüpften nach zwölf angenommenen und fertig gepflegten Zellen nur drei Königinnen. Bei einer anderen wurden von 24 zunächst 16 angezogen, zwölf fertig gepflegt und zwölf Schlupfergebnisse gemeldet. Die Ergebnisse der Belegstelle standen noch aus.

**Folge für den Entwurf.** Eine gute Annahme allein sagt wenig über die verfügbare Zahl aus. Die Eintragsmaske unterscheidet Annahme, fertig gepflegte Zellen, Schlupf, Einsetzen und beobachtete Eilage. Fehlende Zwischenstände dürfen leer bleiben. Ursachen nur als Beobachtung oder Vermutung des Nutzers speichern. Einzelfälle aus Forum und Tagebuch dienen der Prüfung von Abläufen, nicht zur Vorgabe von Erfolgsquoten.

### Ablauf D · Eine Woche mehr an der Belegstelle

Für [Friedrichskoog, Saison 2026](https://buckfast-belegstelle-friedrichskoog.de/beschickung/) war die samstägliche Anlieferung in Elpersbüttel zwischen 10 und 12 Uhr vorgesehen. Die Aufstellung konnte später erfolgen. Die reguläre Abholung lag zwei Wochen danach, bei schlechtem Wetter eine Woche später.

**Nachgerechnetes Szenario innerhalb der veröffentlichten Saison.** Bei Anlieferung am 6. Juni wäre die reguläre Abholung am 20. Juni und die spätere am 27. Juni. Sind dieselben Kästchen am 22. Juni verplant, zeigt die App zunächst einen möglichen Konflikt. Nach bestätigter Verlängerung ist die Doppelbelegung sicher. Sie schlägt eine andere Einheit oder einen neuen Termin vor. Sie bucht nichts selbst um. Die tatsächliche Rücknahme und die erneute Einsatzbereitschaft bleiben zwei getrennte Bestätigungen.

### Ablauf E · Was eine Erfolgsquote wirklich aussagt

Die folgenden Zahlen sind veröffentlichte Saisonergebnisse. Sie beschreiben verschiedene Auswertungen und eignen sich nicht für eine Rangliste.

| Quelle | Gemeldete Zahlen | Prüfung für die App |
|---|---|---|
| [Glashütte 2025, Anpaarungszone](https://belegstelle-glashuette.de/wp-content/uploads/Belegstellenbericht-2025.pdf) | 506 angeliefert, 408 Rückmeldungen, 283 in Eilage | 98 ohne Rückmeldung. 283 von 408 ergeben 69,4 % unter den gemeldeten Fällen. Der Ausgang der übrigen 98 bleibt unbekannt. |
| [Juist 2025, Inselbelegstelle](https://www.sklenarbund.de/Dokumente/2025_Belegstellenbericht_Insel_Juist.pdf) | 1.706 angeliefert, 1.206 begattet, 454 weisellose Einwabenkästchen, 46 ausgezogene Völkchen | Die drei Kategorien ergeben zusammen 1.706. Der Bericht bezieht die 70,7 % auf alle angelieferten Königinnen. Kategorien getrennt erhalten. |

**Folge für den Entwurf.** Zu jeder Quote Anzahl, Bezugsgruppe, Zeitraum und fehlende Ergebnisse zeigen. „Kontrolle ausstehend“, „keine Rückmeldung“, „bei Kontrolle ohne Eilage“ und „Verlust bestätigt“ sind unterschiedliche Angaben. Bei späterer Rückmeldung den ursprünglichen Fall ergänzen. Keine doppelte Zählung, keine rechnerische Gleichsetzung von „begattet“ und „Eilage beobachtet“. Externe Quoten werden nicht als persönliche Prognose vorausgefüllt.

### Begriffe für die erste Bedienprobe

- **Serie** umfasst die gemeinsam geplanten Zellen eines Durchgangs. Eine Teilgruppe erhält eine eigene Herkunft oder einen abweichenden weiteren Weg.
- **Pflegevolk** zieht die Zellen auf. Die genetische Herkunft wird getrennt davon erfasst.
- **Begattungseinheit** bezeichnet hier das besetzte Kästchen oder Völkchen. Das physische Kästchen kann über die Saison mehrfach genutzt werden.
- **Durchgang der Belegstelle** ist ein Zeitraum mit eigener Kapazität. Mehrere Serien können denselben Durchgang nutzen.

Die Dokumente reichen für einen ersten Entwurf und konkrete Prüffälle aus. Sie zeigen weder, wie schnell die Bedienung am Stand gelingt, noch ob Züchter dafür zahlen. Spätere Bedienproben mit freiwilligen Züchtern prüfen diese offenen Fragen. Für die Planung sind keine privaten Saisonunterlagen erforderlich.

## 4. Bedienung und Bildschirme

Drei Hauptbereiche reichen für die erste Version.

| Bereich | Erste Ansicht | Direkte Aktion |
|---|---|---|
| Heute | Überfällige und heutige Arbeiten, nächste Vorbereitung, letzter Abgleich | Ergebnis eintragen, teilweise erledigen oder Problem melden |
| Serien | Laufende Serien mit Mutter, nächstem Termin, Stückzahl und Ziel | Serie anlegen, vergleichen, teilen oder abschließen |
| Bestand | Königinnen und Kästchen mit Suche nach Kennung, Ort oder Mutter | Besetzung prüfen, umsetzen, abgeben oder Verlust dokumentieren |

Der Kalender ist eine zweite Ansicht von „Heute“. Auf dem Handy eine chronologische Liste, am Desktop zusätzlich eine Wochenübersicht mit einer Zeile pro Serie. Belegstellen und Vorlagen werden bei Bedarf in der Planung ausgewählt. Die folgenden Beispiele sind fiktiv.

### Erste Nutzung

1. Direkt eine eigene Serie anlegen, eine laufende übernehmen oder einen getrennten Beispielfall ansehen.
2. Ziel wählen. Startdatum, fester Anlieferungstermin oder gewünschte Anzahl bis zu einem Datum.
3. Verfahren und Ausgangslage festhalten. Nur tatsächlich benötigte Angaben abfragen. Unbekannte Werte ausdrücklich erlauben und ihre Folgen anzeigen.
4. Herkunft, Anzahl, Pflegevolk und verfügbare Kästchen ergänzen. Eine eigene Serienkennung ist optional.
5. Vorschau mit kritischen Daten, Reserven, Konflikten und Herleitung prüfen. Erst nach Bestätigung Termine speichern und Erinnerungen anbieten.

Bei einer bereits laufenden Serie nach dem letzten sicher beobachteten Ereignis fragen. Frühere Schritte bleiben unbekannt. Keine rückwirkenden Erinnerungen für nie geplante Aufgaben.

### Am Stand

„Serie 04 · Mutter M12 · Latte B“ bleibt bei der Eingabe sichtbar. Große Zahlentasten, Sammelaktionen und Rückgängig. Farbe immer mit Text und Symbol kombinieren. Keine Pflicht, für 30 Zellen 30 Karten anzulegen.

Beispiel für eine Teilkontrolle von 30 Zellen. 18 angenommen, 4 abgelehnt, 8 noch ungeprüft. Die App zeigt „18 von 22 geprüften angenommen, 8 offen“. Sie lässt die Aufgabe für die übrigen acht stehen. Wird später eine angenommene Zelle beschädigt, sinkt der verfügbare Bestand, die ursprüngliche Annahme bleibt dokumentiert.

Beim Wechsel zur Einzelverfolgung fortlaufende Kennungen anbieten und Ausnahmen zulassen. Bei verschiedenen Müttern bereits ab der ersten Vermischungsgefahr getrennte Gruppen oder Positionen führen. Kann eine Zuordnung nicht mehr belegt werden, bleibt sie ungeklärt.

### Abschluss

Töchter einzeln oder gruppenweise als eingesetzt, abgegeben, weiter in Beobachtung oder verloren erfassen. Offene Fälle vor dem Archivieren auflisten. Am Ende eine druckbare Übersicht mit Herkunft, Ereignissen, Ergebnissen und offenen Fragen anbieten. Die nächste Serie übernimmt auf Wunsch dieselben Einstellungen ohne alte Beobachtungen.

## 5. Fachlicher Kern · nachvollziehbare Termine

Vier Dinge müssen getrennt bleiben.

| Art | Beispiel | Regel |
|---|---|---|
| Fester Termin | Gebuchte Anlieferung | Nur ausdrücklich ändern |
| Geplante Arbeit | Umlarven vorgesehen | Darf vor Durchführung neu geplant werden |
| Biologische Erwartung | Möglicher Schlupf | Als Zeitfenster mit Annahmen darstellen |
| Beobachtung | Schlupf von 12 Tieren bestätigt | Nur durch Eintrag oder nachvollziehbare Korrektur ändern |

**Jede Vorlage** enthält Methode, Voraussetzungen, Altersannahmen, Bezugspunkt, Zählweise, frühesten und spätesten Zeitpunkt je Schritt soweit belegt, Quelle mit Seite, fachliche Prüfer und Versionsdatum. Zeitfenster nur angeben, wo die Quelle oder eine dokumentierte fachliche Prüfung sie trägt. Keine erfundene Uhrzeit aus einem Tageswert ableiten.

- Intern mit Abständen zum Bezugstag rechnen. In der Anzeige das konkrete Datum und bei Bedarf den Zuchttag nennen. Kalendertage am Stand und echte Stundenfristen getrennt behandeln.
- Vorwärts vom tatsächlichen Ereignis rechnen. Rückwärts vom festen Ziel die möglichen Starttermine suchen und anschließend vorwärts gegenprüfen. Bei unvereinbaren Bedingungen den Konflikt mit seiner Ursache zeigen.
- Ein verspäteter Haken verschiebt keinen Schlupf. Wird das tatsächliche Umlarvdatum korrigiert, alle betroffenen Erwartungen, Aufgaben und Konflikte vor dem Speichern zeigen. Feste Termine und bestätigte Ereignisse schützen.
- Bei unbekanntem Larvenalter oder unpassendem Verfahren nur belegbare Aussagen anzeigen. Manuelle Einträge bleiben möglich. Fachlich unsichere Vorlagen erhalten keine automatischen kritischen Empfehlungen.
- Bei geändertem Regelwerk laufende Serien an ihrer bisherigen Version belassen. Betroffene Nutzer bei fachlichen Fehlern aktiv warnen und eine geprüfte Umstellung anbieten.
- KI darf später gesprochene Ergebnisse zur Bestätigung vorbereiten. Sie setzt keine Termine, verändert keine Herkunft und bestätigt keine Durchführung.

### Referenzfall für die Abnahme

Das [Kirchhainer Arbeitsblatt 865, Seite 5](https://www.carnica.ch/index.php/downloads-947.html?file=files%2Fcto_layout%2Fpdf%2FBieneninstitut_Kirchhain_Koeniginnenzucht.pdf#page=5) beschreibt zwei zeitversetzte Serien im weiselrichtigen Volk. Historisches Rechenbeispiel, vor der Nutzung als Vorlage fachlich neu prüfen.

| Schritt | Abstand | Serie A | Serie B |
|---|---:|---|---|
| Umlarven | 0 Tage | 16. Juni | 20. Juni |
| Umhängen | 4 Tage | 20. Juni | 24. Juni |
| Käfigen | 11 Tage | 27. Juni | 1. Juli |
| Erwarteter Schlupf | 12 Tage | 28. Juni | 2. Juli |
| Völkchen bilden | 13 Tage | 29. Juni | 3. Juli |
| Belegstelle | 16 Tage | 2. Juli | 6. Juli |

Prüffälle für diese Vorlage. Am 20. Juni erscheinen zwei verschiedene Arbeiten. Vom 2. Juli aus ergibt sich für Serie A der 16. Juni. Am 2. Juli ist bei B kein Schlupf bestätigt. Wird A tatsächlich einen Tag später umgelarvt, bleibt die gebuchte Anlieferung stehen und die Abweichung wird sichtbar.

[Die Fachinformation von Agriculture Victoria](https://agriculture.vic.gov.au/livestock-and-animals/honey-bees/handling-and-management/raising-queen-honey-bees) erläutert den Einfluss des Larvenalters und das Risiko eines frühen Schlupfs. Darum muss die App auch bei unvollständigen Angaben offenlegen, worauf eine Erwartung beruht.

## 6. Mengen, Reserven und Engpässe

Zuerst das Ziel präzisieren. „20 geschlüpft“, „20 in Eilage“ und „20 beim Kunden angekommen“ sind verschiedene Ergebnisse. Je Stufe die ursprüngliche Zahl, die geprüfte Zahl, den Erfolg, Verluste und noch offene Fälle zeigen.

**Beispiel mit frei gewählten Annahmen.** Das Ziel sind 20 Königinnen in Eilage. Angenommen, 80 % der eingesetzten Königinnen erreichen dieses Ziel, 90 % der angenommenen Zellen liefern einsetzbare Königinnen und 75 % der Larven werden angenommen.

| Rückwärts gerechnet | Bedarf |
|---|---:|
| Ziel in Eilage | 20 |
| Einzusetzende Königinnen bei 80 % | 25 |
| Angenommene Zellen bei 90 % | 28 |
| Umzularvende Larven bei 75 % | 38 |

Pro Stufe durch die angenommene Erfolgsquote teilen und aufrunden. Das Ergebnis ist ein Erwartungswert mit Rundungsreserve, keine garantierte Mindestmenge. Eine zusätzliche Reserve separat ausweisen. Bei unbekannten Quoten eigene Annahmen oder mehrere Szenarien anbieten. Bei null Erfolg keine endliche Bedarfszahl ausgeben.

**Wenn etwas schiefgeht.** Von 38 Larven wurden abschließend nur 22 angenommen. Mit denselben Annahmen wären rund 16 Königinnen in Eilage zu erwarten. Die App zeigt eine voraussichtliche Lücke von vier und prüft, ob eine weitere Serie vor dem Zieltermin überhaupt möglich ist. Keine neue Serie automatisch starten.

- Für eigene Quoten nur vergleichbare abgeschlossene Fälle verwenden und Zeitraum, Verfahren sowie Stichprobengröße nennen. Keine pauschale Prognose aus einer einzelnen kleinen Serie ableiten.
- Kästchen nach Typ, Standort, Belegung und geplanter Freigabe prüfen. Bei 25 geplanten Einsätzen und 18 passenden freien Kästchen fehlen sieben. Eine erwartete Rückgabe ist keine bestätigte Verfügbarkeit.
- Reservierte Königinnen nur einmal zählen. Bei geteilten Serien müssen Teilmengen und Restbestand zusammenpassen. Bei Abbruch alle dadurch frei werdenden Reservierungen zur Prüfung vorlegen.
- Den [LWG-Beispielfall zur termingerechten Produktion](https://www.lwg.bayern.de/mam/cms06/bienen/dateien/termingerechte_k%C3%B6niginnenproduktion.pdf) als zweiten Vergleich nutzen. Dort werden für 15 gelieferte Königinnen beispielhaft 75 Näpfchen eingeplant. Die dortigen Reserven und Rundungen gesondert nachvollziehen, bevor ein automatisches Verfahren daraus abgeleitet wird.

## 7. Begattung und Herkunft

Bei Standbegattung sind Ort und Beobachtungen ausreichend. Für Belegstellen kommen Durchgang, Fristen, bestätigte Plätze, Kästchentypen, Nachweise, Transport und Abholung hinzu. Anforderungen je Saison mit Quelle und Datum der letzten Prüfung speichern. Eine Checkliste darf keine amtliche Bestätigung suggerieren.

Als Testfall eignet sich [Puan Klent auf Sylt](https://www.npz-ev.de/wp_belegstellen/anlieferung_belegstelle/). Die dort genannten Einwabenkästchen und Unterlagen gelten für diesen Ablauf. Bei Wahl einer anderen Station keine Regeln ungeprüft übernehmen. Für die erste Version reicht eine manuell bestätigte Checkliste mit Link.

Jede Königin erhält eine stabile interne Kennung. Sichtbare Nummer, Zeichnung, Zuchtbuchnummer und Kästchen sind getrennte Angaben. Herkunft der Tochter und spätere eigene Anpaarung der Tochter getrennt erfassen. Eine Belegstelle allein belegt keinen bestimmten individuellen Vater. Für Zuchtbuch und Verbandsdaten die [Hinweise der LWG zur praktischen Zuchtarbeit](https://www.lwg.bayern.de/bienen/haltung/084469/index.php) berücksichtigen. Keine automatische Meldung oder behauptete Anerkennung ohne geprüfte Schnittstelle.

## 8. Technische Planung

Der aktuelle [Projektbeschluss](DECISIONS.md) sieht für das Logbuch zuerst die Webapp vor. Der [beschriebene Offline-Betrieb](../README.md) setzt beim Kontojournal nach einem Neustart Netz voraus. Für zeitkritische Zuchtarbeiten wäre diese Einschränkung problematisch.

**Vorschlag für den Pilotbetrieb.** Eigenständig installierbare Webapp mit eigener Adresse, getrenntem Startbildschirm und unabhängigem Release. Im selben Repository nur klar abgegrenzte gemeinsame Bausteine für Konto, Gestaltung, Übersetzungen und Datenabgleich nutzen. Vorher anhand des tatsächlichen Codes prüfen, welche davon sich ohne Umbau des Logbuchs teilen lassen. Kein Wiederaufbau des entfernten Expo-Clients als Voraussetzung.

| Datenbereich | Verantwortung |
|---|---|
| Konto | Identität, Sprache, Berechtigungen pro Produkt |
| Serie und Teilgruppe | Methode, Vorlagenversion, Herkunft, Positionen, Ziel und Anzahl |
| Ereignis | Beobachtungszeit, Erfassungszeit, Menge, Bezug und Korrekturhistorie |
| Aufgabe | Auslöser, Zeitraum, Priorität, Restmenge und Erledigung |
| Königin | Dauerhafte Identität, Herkunft, Anpaarung, Ergebnisse und Verbleib |
| Kästchen und Belegung | Zeitlich begrenzte Zuordnung, Standort und Verfügbarkeit |
| Termin und Reservierung | Feste Buchung, Kapazität, Quelle und bestätigter Status |

### Schutz vor Datenverlust und verpassten Terminen

1. Vor dem Standbesuch sichtbar bestätigen, welche Serien und Aufgaben auf diesem Gerät verfügbar sind. Speichern zuerst lokal. Bei fehlendem Speicher keine falsche Erfolgsmeldung.
2. Nach Flugmodus und vollständigem Schließen die zuvor verfügbaren Aufgaben wieder öffnen und bearbeiten können. Kontodaten strikt trennen. Bei Abmeldung auf ausstehende Änderungen hinweisen.
3. Wiederholte Übertragung desselben Vorgangs darf keine zweite Buchung erzeugen. Bei widersprüchlicher Kästchenbelegung beide Eingaben bewahren und die Zuordnung ausdrücklich klären lassen.
4. Überfällige Arbeiten bleiben auf „Heute“ sichtbar. Benachrichtigungen erst nach einer Testnachricht als eingerichtet zeigen. Bei fehlenden Rechten oder unklarer Zustellung deutlich warnen. Druckbare Tagesliste und Kalenderexport als Rückfallmöglichkeit anbieten. Einmalige Exporte mit Stand kennzeichnen, da Änderungen alte Kalenderkopien überholen können.
5. Sicherung und Wiederherstellung vor der ersten echten Serie testen. Lesbarer Tabellenexport und vollständige maschinenlesbare Sicherung einschließlich Vorlagenversionen, IDs und Historie. Ausgeschlossene Anhänge benennen.
6. Früher Plattformtest auf echten iPhones und Android-Geräten. Neustart ohne Netz, gesperrtes Gerät, Energiesparmodus, geänderte Termine und verweigerte Mitteilungen prüfen. Bei unzuverlässiger Erinnerung keine Zusage für Offline-Alarme geben. Falls diese für die Zielgruppe unverzichtbar sind, native Umsetzung vor dem Feldbetrieb priorisieren.

## 9. Reihenfolge und Abnahme

| Etappe | Ergebnis | Wann wir weitergehen |
|---|---|---|
| 0 · Arbeitsabläufe | Veröffentlichte Abläufe, Begriffe und erste Verfahrenswahl | Die fünf Fälle aus Abschnitt 3 sind mit Quellen und erwarteten Ergebnissen dokumentiert. |
| 1 · Bedienprobe | Papierentwurf für Heute, Planung, Kontrolle, Kästchen und Abschluss | Mindestens vier von fünf Testpersonen schaffen die Kernaufgaben ohne Hilfe. Keine kritische Verwechslung von Datum, Serie oder Herkunft. |
| 2 · Machbarkeit | Terminberechnung, Offline-Neustart und Erinnerung auf beiden Plattformen | Zwei erfahrene Züchter prüfen die erste Vorlage unabhängig. Alle freigegebenen Kalenderfälle stimmen vorwärts und rückwärts. Grenzen der Erinnerungen sind bekannt und akzeptiert. |
| 3 · Geschlossener Pilot | Ein vollständiges Verfahren, parallele Serien, Teilkontrollen, Einzelzuordnung, Belegung, Export | Zwei Serien inklusive Ausfällen, Korrektur und Wiederherstellung vollständig durchgespielt. |
| 4 · Feldtest | Kostenlose Nutzung parallel zur bisherigen Dokumentation | Mindestens ein kompletter realer Durchlauf pro Pilotbetrieb. Kritische Abweichungen sind aufgeklärt und erneut getestet. |
| 5 · Erste Veröffentlichung | Geprüfte Verfahren, Mengenplanung, optionale Logbuchübergabe und verständliche Hilfe | Keine offenen kritischen Fehler. Nutzer können ohne Logbuch starten, Daten exportieren und den Zugang wiederherstellen. |

### Pflichtfälle vor Veröffentlichung

- Monatswechsel, Schaltjahr, Sommerzeit, Reise in andere Zeitzone und zwei Aufgaben am selben Tag.
- Vorzeitiger Schlupf, unklarer Larvenstand, teilweise Annahme, Totalausfall, verspätete Erfassung und abgesagter Belegstellentermin.
- Gemischte Mutterlinien, doppelte sichtbare Nummer, vertauschtes Kästchen, Teilung und Zusammenführung ohne verlorene Herkunft.
- Geänderte Regelversion, überholte Benachrichtigung, korrigierte Startzeit sowie unvereinbare feste Termine.
- Netzabbruch während des Speicherns, App-Neustart, doppelter Abgleich, Kontoübergang und Wiederherstellung auf einem zweiten Gerät.
- Kleine Displays, helles Sonnenlicht, Handschuhe, lange russische Texte und Nutzung ohne Mikrofon. Erfassungszeit und Fehler mit der bisherigen Papierliste vergleichen.
- Logbuch ohne Zuchtkonto und Zucht ohne Logbuchkonto. Keine zusätzlichen Pflichtfelder oder geladenen Zuchtansichten im Logbuch.

Ein falscher kritischer Termin, eine fremde Kontozuordnung, verlorene Einträge oder unbemerkte Herkunftswechsel stoppen die Freigabe. Der konkrete Fehler wird als dauerhafter Testfall aufgenommen.

## 10. Was bewusst später kommt

- **Nach dem Pilotbetrieb** folgen je nach Nachfrage weitere geprüfte Verfahren, Etiketten, QR-Codes, Diktat mit Bestätigung und wiederverwendbare Belegstellenprofile.
- **Für Verkäufer** kommen Reservierungen, Abgabebelege und Versandplanung hinzu, wenn mehrere Betriebe damit tatsächlich eine separate Liste ersetzen können.
- **Für organisierte Zucht** folgen mehrgenerationale Abstammung, strukturierte Leistungsprüfung und geprüfte Exporte. Eigene genetische Zuchtwertschätzung bleibt außerhalb des ersten Produktziels.
- **Teamzugriff, Wetterprognosen, automatische Belegstellenimporte und Shop** bleiben zurückgestellt. Jede Erweiterung braucht einen beobachteten Anwendungsfall.

## 11. Kaufbereitschaft und Erfolg

Die Beta bleibt kostenlos. Ein eigenes Zuchtabo und ein gemeinsames Paket sind mögliche Angebote. Die diskutierten 29,99 € und 39,99 € pro Jahr sind ungetestete Preisideen. Am Logbuchmodell ändert dieser Plan nichts.

Im Pilotbetrieb messen wir mit Einverständnis der Teilnehmer, wie schnell die nächste kritische Aufgabe gefunden wird, wie oft eine zweite Liste nötig bleibt, wo nachträgliche Korrekturen entstehen und ob die nächste Serie freiwillig wieder in der App geplant wird. Nach einem vollständigen Durchlauf ein konkretes Jahresangebot zeigen und die Entscheidung samt Begründung festhalten. Eine kleine Pilotgruppe liefert Hinweise, keine belastbare Marktgröße.

**Nächster Planungsschritt.** Die beiden Kirchhainer Serien auf Papier durchspielen. Danach die Teilkontrolle aus dem Tagebuch und die Terminverschiebung aus Friedrichskoog als getrennte Aufgaben testen. Dabei prüfen, ob alle offenen Fälle sichtbar bleiben, jede Menge nachvollziehbar ist und die ursprüngliche Herkunft erhalten bleibt.

## Entwurfsrunde · Erster Start

Gewählt ist [A · Neu](entwuerfe/zucht/start-a.html) mit Wochenleiste, größerer Illustration und einer Startaktion. Sprache, Sicherung und Benachrichtigungen liegen in den Einstellungen. Die Illustration nutzt die freie Fläche, ohne mehr Text einzuführen. [Erste Varianten](entwuerfe/zucht/start.html) und [ursprünglicher App-Stand](entwuerfe/zucht/erster-start-original.png) bleiben zum Vergleich erhalten.

## Entwurfsrunde · Serie planen

Gewählt ist [die Planung in fünf Schritten](entwuerfe/zucht/serie-planen.html). Ausgangspunkt, Datum, Verfahren, Zuchtmutter und Menge sowie die abschließende Vorschau werden nacheinander gezeigt. Das bisherige Formular verlangte zu viele Entscheidungen gleichzeitig. Die Auswahl gilt für den Entwurf. [Ausgangsversion mit gewähltem Start](entwuerfe/zucht/start-a.html).

## Entwurfsrunde · Serienansicht

Gewählt ist [Variante C](entwuerfe/zucht/serie-c.html). Die aktuelle Aufgabe steht im Mittelpunkt. Zeitplan und Details haben eigene Reiter, damit weniger Text gleichzeitig sichtbar ist. [Vergleich A, B und C](entwuerfe/zucht/serie-detail.html).

## Entwurfsrunde · Annahmekontrolle

Das bisherige Formular zeigt zu viel auf einmal. Gewählt ist der [Entwurf in drei Schritten](entwuerfe/zucht/annahme.html). Er trennt Annahme, Ablehnung und Abschluss. Teilkontrollen bleiben bis zum Neuladen im Prototyp erhalten.

## Entwurfsrunde · Umhängen

Im [Entwurf für die Serienansicht](entwuerfe/zucht/umhaengen.html) genügt ein Tipp auf „Als erledigt markieren“. Die nächste Aufgabe erscheint direkt. „Rückgängig“ öffnet den letzten Schritt wieder. Der zusätzliche Dialog entfällt, weil beim Umhängen keine weiteren Angaben nötig sind.

## Umsetzung der Bedienung

Die gewählten Entwürfe sind in der lokalen App umgesetzt. „Heute“ zeigt die Arbeit am Stand. Das Zahnrad führt zu Sprache, Sicherung, Erinnerungen und Konto. Die Serienansicht trennt Aufgabe, Zeitplan und Details. Einfache Arbeitsschritte lassen sich direkt abhaken und bis zur nächsten Änderung zurücknehmen. Eine bereits bestätigte Arbeit lässt sich über ihren Eintrag wieder öffnen.

Die Planung führt in fünf Schritten zur Vorschau. Annahme und Schlupf trennen positive Ergebnisse, Ausfälle und Abschluss. Ein Zwischenstand und ein Abschluss mit unbekanntem Rest bleiben unterschiedliche Entscheidungen. Bei einer erneuten Teilkontrolle werden die bisherigen Gesamtzahlen weitergeführt.

Im Wochenplan steht die Tagesliste vor dem Tabellenvergleich. In Bestand, Standnotizen, Begattung, Zuchtbuch, Aufträgen und Auswertungen öffnen sich ergänzende Angaben bei Bedarf. Der lokale Browsertest verwendet den Beispielmodus ohne Speicherung. Er läuft mit `ardia browse script --close tests/zucht-ui.ardia.js` bei laufender App auf Port 3277.

## Erweiterungen für Zucht und Betrieb

Unter Einstellungen lässt sich zwischen Aufzucht, Zucht und Betrieb wechseln. Vorhandene Aufträge und Nachweise bleiben zugänglich. Eine Mutterlinie erhält eine eigene Teilserie mit gemeinsamen Anfangsterminen und getrennten Ergebnissen. Bei einer eigenen Tochter als Mutter bleibt der Bezug über den internen Schlüssel erhalten. Geänderte Termine werden vor dem Speichern angezeigt. Bereits erledigte Schritte und feste Anlieferungen bleiben stehen. Externe Kalender müssen erneut importiert werden.

Die Saisonplanung verwendet die Termine der Serie als Planungsfenster. Pflegevolk und Latten sind bis zum Käfigen belegt, der Brutschrank ab dem Käfigen bis zur geplanten Anlieferung. Kästchen und Drohnenvölker werden für das eingestellte Begattungsfenster berücksichtigt. Die Lieferprognose startet mit einem veränderbaren Schätzwert von 21 Tagen nach Anlieferung. Verfügbarkeit und Lieferzusagen vor einer Abgabe prüfen.

Das [BeeBreed-Importformat](https://www2.hu-berlin.de/beebreed/ZWS/do/en/import.pdf) wird für die Spalten L1A, LV1A, Z1A, NR1A, J1A und ANPAARTYP unterstützt. Der Import ordnet Kennungen einzeln zu. Die Inzuchtmodellierung setzt eine einzelne bekannte Drohnenmutter, verschiedene Drohnen und unverwandte unbekannte Vorfahren voraus. Das Elternmittel aus zwei vergleichbaren Zuchtwerten ersetzt keine Zuchtwertschätzung. Für Prüfungen dienen die [Anforderungen des D.I.B.](https://deutscherimkerbund.de/wp-content/uploads/2024/11/anforderungen-fur-die-leistungsprufung-2024-03-15.pdf) als Orientierung. Karten und Register sind Ausfüllhilfen. Eine Abnahme durch einen Verband steht aus.

Unter Aufträge → Betrieb finden sich Warteliste, Prognose, Zuordnung, Kosten und Belege. Ein Beleg übernimmt beim Anlegen die aktuellen Kunden- und Absenderdaten. Vor dem Ausstellen Preise, Adressen, Steuerangaben und die betriebsweit eindeutige Nummer prüfen. Die Nummernsperre bezieht sich auf den jeweiligen Bestand. Der Ausdruck unterstützt einen einheitlichen Steuersatz oder die ausdrücklich ausgewählte Kleinunternehmerregelung. Keine E-Rechnung und keine revisionssichere Buchhaltung.

Teamzugriff benötigt nach der Basistabelle die Migration [zucht-team.sql](../db/zucht-team.sql). Nur ein bereits aktiviertes Konto kann Zugriff erhalten. Lesende und schreibende Zugriffe betreffen den kompletten Zuchtstand einschließlich Geschäftsdaten. Das Teamfenster speichert separat über das geöffnete Kontofenster. Bei einer veralteten Revision wird kein Stand überschrieben. Änderungen vor dem Schließen sichern. Die lokale Datenbankprüfung ersetzt keinen Test mit zwei angemeldeten Konten.
