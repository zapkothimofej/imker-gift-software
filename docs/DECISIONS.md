# Decisions

## 17. Dezember 2026 · Native iPhone-App

Die iOS-Entwicklung beginnt auf Wunsch des Nutzers bereits parallel zur Webapp. Der [erste iPhone-Build](../ios/README.md) nutzt SwiftUI, ClerkKit und das bestehende Kontojournal. Die frühere Reihenfolge bleibt für Android und die Uhren bestehen.

## 17. Dezember 2026 · Zuerst die Webapp (ursprünglicher Plan)

Wir entwickeln ausschließlich die responsive Webapp einschließlich der installierbaren PWA weiter. Der bisherige Expo-Client wurde aus dem Projekt entfernt. Gemeinsame APIs und bestehende Konten bleiben erhalten.

### Feedback für den ersten Entwurf

[Zusammenfassung und Designkonzept](DESIGNKONZEPT.md) · [Ansichten](DESIGNKONZEPT.html)

- **Einstellungen.** Favorit sind die [gruppierten Listen](entwuerfe/einstellungen.html) mit Konto und Abgleichstatus oben.
- **Anmeldung.** Gewählt ist [Wiese](entwuerfe/anmeldung.html) mit Landschaft, kleiner Biene und der Wahl zwischen Google und E-Mail. Die Registrierung steht allen offen. Für ein Webkonto braucht man weder eine Einladung noch einen reservierten Betaplatz. Anmeldung und Kontoerstellung teilen sich denselben Einstieg.
- **Durchsicht.** Aktueller Favorit ist die [weiche Karte](entwuerfe/karte-blatt.html) mit feinen Linien ohne roten Rand und Allo auf Rundung 50. Die Biene neben dem Datum ersetzt das Lesezeichen. Ein großes Textfeld für Beobachtungen, erledigte Arbeiten und nächste Schritte. Schreiben und Diktieren bleiben möglich. Die bisherige Größe der Mikrofontaste beibehalten.
- **Völker.** [Raster mit dezentem Standortfilter](entwuerfe/voelker.html?dock). Die Auswahl oben gleitet auf einem beige-grauen Hintergrund. Das animierte Honig-Dock unten wechselt den Hauptbereich.
- **Journal.** Nach dem Vergleich der drei Entwürfe behalten wir das bisherige Journal mit vollständig geöffneten Karten bei.

Im Entwurf prüfen, wie sich mehrere Notizen desselben Besuchs von zwei Besuchen am selben Tag unterscheiden lassen. Die automatische Erkennung von Aufgaben und Themen bleibt ein separates Experiment.

### Wann ist die Webapp bereit?

Die folgenden Abläufe auf einem echten iPhone und Android-Gerät im Browser und als installierte Webapp prüfen. Die Journalansicht und die Bearbeitung zusätzlich am Desktop testen.

- [ ] Am Stand ein Volk auswählen, die letzte Notiz und die nächste Aufgabe finden, eine Durchsicht diktieren und speichern. Bei verweigertem Mikrofon direkt weitertippen können.
- [ ] Während der Eingabe das Netz verlieren, Text und Foto speichern, wieder online gehen und auf einem zweiten Gerät prüfen, dass alles genau einmal beim richtigen Volk ankommt.
- [ ] Nach einem Neustart ohne Netz erkennen, welche Daten verfügbar sind. Ungesendete Änderungen müssen erhalten bleiben.
- [ ] Mit offener Tastatur auf kleinen Displays alle Felder und den Speicherknopf erreichen. Deutsch und Russisch, helle und dunkle Darstellung prüfen.
- [ ] Eine Sicherung wieder einlesen und mit dem Original vergleichen. Vorher klar anzeigen, ob die Bilddateien enthalten sind.

Als Erstes eine komplette Durchsicht am Stand mit einem Imker beobachten und festhalten, wo er stockt oder Daten fehlen.

### Danach

Nach erfolgreichem Praxistest starten zwei eigenständige native Apps für Android und iOS mit demselben Konto und Journal. Apple Watch und Wear OS folgen später, wenn klar ist, welche Handgriffe am Stand am Handgelenk einfacher sind.

## 2026-05-07 - Docs-first initialization

- Entscheidung: Das Projekt startet als lokales Git-Repo mit Discovery- und PRD-Geruest.
- Grund: Ohne Antworten zu Plattform, Offline-Nutzung, Datenbesitz und MVP waere ein App-Framework eine vorschnelle Festlegung.
- Konsequenz: Nach der Frageklaerung wird der Stack konkret gewaehlt und das App-Geruest aufgebaut.

## 2026-05-07 - MVP narrowed to Russian mobile PWA

- Decision: The first implementation target is a Russian-language PWA for phone use.
- Reason: The birthday deadline is tomorrow and the core pain is slow handwritten stock-card notes.
- Consequence: The MVP excludes honey sales and focuses on hive selection, adding hives, Russian voice/text note entry, done/next-task capture, local persistence, and per-hive history.

## 2026-05-07 - ElevenLabs STT via server proxy

- Decision: Voice transcription uses ElevenLabs Speech-to-Text through a Next.js API route.
- Reason: The API key must not be shipped to the browser, but the user wants to use an existing ElevenLabs key.
- Consequence: Notes and hive data stay in iPhone local storage, while recorded audio is sent to the server and then to ElevenLabs for transcription.
