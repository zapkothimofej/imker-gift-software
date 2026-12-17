# Imker Logbuch · Bestandsaufnahme vom 17. Dezember 2026

## Woran wir den Nutzen erkennen

Laut [ursprünglicher Produktbeschreibung](PRD-DRAFT.md) kostet das handschriftliche Festhalten einer Durchsicht zu viel Zeit. Die [Startseite](../app/page.tsx) verspricht „Beim nächsten Besuch siehst du deinen Plan.“ Deshalb betrachten wir zwei aufeinanderfolgende Besuche. Kann ein Imker etwas schneller festhalten als mit seiner heutigen Methode und beim nächsten Mal verlässlich wiederfinden? Dafür fehlen bisher Beobachtungen am Stand.

## Was heute funktioniert

| Situation | Beobachteter Stand | Beleg |
| --- | --- | --- |
| Erstbesuch | Auf 375 × 667 sind App öffnen, Installation und Beispiel ohne Anmeldung direkt sichtbar. Das Beispiel verändert keine eigenen Einträge. | Sichtprüfung und UI-Test |
| Am Volk | Ausgewähltes Volk, Erledigt, Nächste Durchsicht, beide Mikrofone und Speichern passen im Test ohne Bildschirmtastatur gleichzeitig ins Bild. Nach dem Speichern zeigt das Journal den Eintrag. | WebKit, 375 × 667 |
| Mehrere Völker | Bei 360 × 740 sind acht lokale Testvölker und das Datum der letzten Durchsicht sichtbar. Der konkrete Plan erscheint nach der Auswahl. Entwürfe bleiben pro Volk getrennt. | Sichtprüfung und UI-Test |
| Wiederfinden | Suche, Bearbeitung, Papierkorb, Wiederherstellung und Standortwechsel sind automatisiert geprüft. Gespeicherte Fotos lassen sich nach dem Neuladen öffnen. | [UI-Tests](../tests/ui.test.mjs) |
| Gerätesicherung | Die JSON-Datei sichert Journaldaten. Bilddateien liegen separat. Bei Einträgen mit Fotos weist die Oberfläche vor dem Export darauf hin. | [Export](../app/components/cloud-panel.tsx) und [Fotospeicher](../app/lib/web-photos.ts) |

## Drei reproduzierbare Situationen

### 1. Ein kurzer Nachtrag verändert die Erinnerung

Im lokalen Journal für Volk 1 „Brut geprüft“ und als nächsten Schritt „Futtervorrat prüfen“ speichern. Zur Durchsicht zurückkehren. Der Hinweis erscheint. Für dasselbe Volk nur „Flugloch beobachtet“ speichern. Jetzt fehlt der Hinweis, obwohl die erste Notiz im Journal weiterhin auffindbar ist.

[Die Durchsicht](../app/components/journal-app.tsx) liest den Plan des jüngsten Eintrags. Das ist schlüssig, wenn jeder Eintrag eine vollständige Durchsicht abschließt. Ob kurze Nachträge den bisherigen Plan im Alltag ersetzen sollen, ist offen. Der Test belegt keinen Bedarf an einer eigenen Aufgabenverwaltung.

### 2. Ein Entwurf übersteht eine Unterbrechung nur teilweise

Beide Felder ausfüllen, ein Bild auswählen, Vorschau abwarten, vor dem Speichern neu laden und eine eventuelle Browserwarnung bestätigen. In Chromium und WebKit bleiben beide Texte, die Bildvorschau fehlt. Nach dem Speichern enthält der Eintrag nur Text. Der Vergleichstest mit Speichern vor dem Neuladen erhält die Fotos.

[Entwurfstexte](../app/hooks/use-drafts.ts) liegen im Sitzungsspeicher des Tabs. Die [Fotoauswahl](../app/components/journal-app.tsx) liegt bis zum Speichern im Arbeitsspeicher. Ein vom Betriebssystem beendeter Tab wurde nicht getestet.

### 3. Offline hängt der Zugriff vom Einstieg ab

In Chromium nach erfolgreicher Installation des Service Workers das Netz im Testkontext abschalten und die [Startadresse der PWA](../public/manifest.webmanifest) laden. Ohne lokales Journal erscheint nur „Erneut versuchen“. Mit bestehendem lokalem Journal erscheint zusätzlich „Lokales Journal öffnen“. Dort war der lokale Testeintrag verfügbar. Das lokale Journal ist ein getrennter Datenbestand. Der [Service Worker](../public/sw.js) speichert die private Kontoseite bewusst nicht.

Der Versuch prüft den Aufruf der Startadresse. Ein bereits geöffnetes, angemeldetes Journal bei Netzverlust und ein Neustart auf einem echten Telefon sind separat zu prüfen.

## Erste Feedbackrunde

Zuerst den ursprünglichen Nutzer mit seiner gewohnten Methode beobachten. Danach denselben Ablauf mit der Webapp und später mit weiteren Imkern wiederholen. Die folgenden Aufgaben zunächst ohne Bedienhinweise stellen. Für Unterbrechungen und Netztests nur Testdaten verwenden.

1. „Zeig mir, wie du beim letzten Besuch festgehalten hast, was du heute machen wolltest.“ Vorgehen und Zeit bis zum richtigen Volk festhalten.
2. „Du hast Brut gesehen und willst nächstes Mal den Futtervorrat prüfen. Halte das so fest, wie du es am Stand machen würdest.“ Beobachten, ob Sprache, Text oder Foto gewählt wird und woran die Person erkennt, dass sie fertig ist.
3. „Später fällt dir am Flugloch noch etwas auf. Wie würdest du das ergänzen?“ Beim nächsten Besuch fragen „Was steht heute an?“ Festhalten, wo die Person zuerst sucht.
4. „Du wirst beim Eintragen unterbrochen. Mach jetzt weiter.“ Vor dem Wiederöffnen fragen „Was erwartest du wiederzufinden?“
5. „Hier gibt es gerade kein Netz. Zeig mir, wie du jetzt vorgehst.“ Festhalten, ob die App schon geöffnet war und welches Journal die Person erwartet.

Abschließend fragen „Wann würdest du bei deiner bisherigen Methode bleiben?“ Erst danach die Beobachtungen gemeinsam besprechen.

### Protokoll pro Beobachtung

- Anonyme Person, Gerät, Sprache, Browser oder installierte App, Netz, Handschuhe, Licht
- Aufgabe, bisherige Methode, Erwartung vor der Aktion
- Tatsächliche Schritte, Zeit bis zum Ziel, Rückfragen, Abbruch oder falsches Volk
- Wörtliche Aussage ohne private Journaldaten
- Ergebnis beim nächsten Besuch, offene Frage, Wiederholung bei weiteren Personen

## Grenzen

Lokaler Produktionsbuild, 43 bestandene UI-Tests und 8 bestandene Backend-Tests mit lokalen Testdatenbanken. Die Tests simulieren unter anderem Mikrofon, Spracherkennung und Teile der Anmeldung. Die zusätzlichen manuellen Szenarien liefen automatisiert in isolierten Browserkontexten. Keine Aussage über die Produktionsversion, die Erkennungsqualität bei Wind, reale Anmeldezeiten oder die Synchronisierung zwischen zwei echten Geräten. Es liegen aus dieser Runde noch keine Nutzerstimmen vor. Eine Priorisierung folgt nach dem Praxistest.
