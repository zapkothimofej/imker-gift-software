# Imker Gift Software

Ein Geburtstagsprojekt fuer eine persoenliche Imker-Software.

Die russischsprachige Web-App ist als persönliche Stockkarte im Einsatz. Der [Veröffentlichungsplan](docs/VEROEFFENTLICHUNGSPLAN.md) enthält den Marktvergleich, den Preistest und die nächsten Schritte für eine öffentliche Version.

## Ziele

- Ein echtes, nuetzliches Geschenk fuer den Imker-Alltag bauen.
- Die Arbeitsweise deines Vaters verstehen, bevor Features festgelegt werden.
- Offline-, Wetter-, Standort-, Datenschutz- und Bedienbarkeitsfragen frueh klaeren.
- Danach einen kleinen, stabilen MVP schneiden.

## MVP-Stand

- PWA für das iPhone mit russischer und deutscher Oberfläche.
- Startbestand: Stoecke `1` bis `8`.
- Neue Stoecke koennen angelegt werden.
- Pro Stock werden `Сделано` und `В следующий раз` gespeichert.
- Notizen bleiben im lokalen Speicher des Handys.
- Spracheingabe laeuft ueber eine Server-Route zu ElevenLabs Speech-to-Text.
- Der ElevenLabs-Key liegt nur in `ELEVENLABS_API_KEY`, nicht im Browser-Code.

## Sprachen und Übersetzung

Unter **Пасека → Язык / Sprache** lässt sich die Oberfläche umstellen. Die Diktiersprache ist separat wählbar. Beide Einstellungen starten auf Russisch und bleiben auf dem Gerät gespeichert.

Bei russischem Text erscheint im Diktat und im Journal die Option **На немецкий** bzw. **Auf Deutsch übersetzen**. Erst nach Bestätigung geht der Inhalt dieses Feldes über Vercel AI Gateway an OpenAI. Die Übersetzung benötigt Internet, kann Fehler enthalten und wird nur vorübergehend angezeigt. Journal und Sicherung behalten die Originale.

Die Route verwendet Vercel OIDC oder einen serverseitigen `AI_GATEWAY_API_KEY`. Für lokale Tests mit dem verknüpften Vercel-Projekt kann ein Entwicklungstoken über `vercel env pull` bezogen werden. Anfragen können Kosten verursachen. Die Begrenzung auf 15 Anfragen pro Minute und IP gilt je laufender Serverinstanz. Vor einer öffentlichen Freigabe den Zugriff und das Ausgabenlimit zentral absichern.

## Projektstruktur

- `docs/QUESTIONS.md` - priorisierte Fragenliste fuer die Produktklaerung.
- `docs/ANSWER-TEMPLATE.md` - Vorlage zum Beantworten der Fragen.
- `docs/PRD-DRAFT.md` - erster PRD-Rahmen, noch ohne finale Scope-Entscheidung.
- `docs/DECISIONS.md` - technische und produktbezogene Entscheidungen.
- `docs/GIFT-HANDOVER.md` - kurze Checkliste fuer die Geschenk-Uebergabe.
- `tests/smoke.test.mjs` - Repo-Smoke-Test fuer das initiale Geruest.

## Lokale Checks

```bash
npm install
npm test
npm run lint
npm run build
```

## Environment

```bash
cp .env.local.example .env.local
```

Danach `ELEVENLABS_API_KEY` setzen.
