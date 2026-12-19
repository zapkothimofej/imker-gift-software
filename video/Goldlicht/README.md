# Goldlicht

18 Sekunden, 9:16, 1080 × 1920, 30 fps. Deutscher Hochkantspot mit Ausschnitten aus dem iOS-Simulator und erfundenen Daten. Musik, Bienensummen und UI-Klänge wurden für diesen Schnitt synthetisiert. Die Wiese und das Beutensymbol stammen aus dem Projekt. Die Biene basiert auf dem projekteigenen CUDA-Motiv aus TikTok/Profil.

| Sekunden | Bild und Bewegung | Ton |
| --- | --- | --- |
| 0–3 | Frage über der Streuobstwiese, Biene steigt von links auf | D-Dur, Flügelschlag wandert nach rechts |
| 3–6,7 | Letzter Eintrag, Markierung auf dem Plan für die nächste Durchsicht | Holzimpuls bei 4,35 s |
| 6,7–11 | Diktat mit animierter Schriftfreigabe auf der aufgenommenen App-Oberfläche | Impuls bei 7,24 s und beim Speichern um 10,12 s |
| 11–15 | Übersicht der sechs Völker am Bienenstand | Kurzer Vorbeiflug, Akkordwechsel |
| 15–18 | Logo, Name und Rückkehr in den Obstgarten | Schlussakkord und ausklingende Melodie |

Die Animation der Eingabe demonstriert die Funktion. Es wurde keine echte Spracherkennung aufgenommen. Der Film ist ein Werbespot, keine unveränderte Bildschirmaufnahme.

## Erzeugung

Im Ordner Goldlicht die Schriftflächen mit `node type.mjs` setzen. Das Projekt verwendet Onest. Für die Tonspur `python3 music.py` mit NumPy und SciPy ausführen. Die GPU-Funktion verarbeitet nur die Bilddateien in src und den CUDA-Quelltext. Vor jedem GPU-Lauf Modal-Guthaben prüfen. `MODAL_PROFILE=imkerlogbuch modal run render.py` rendert die Bildspur, optional mit `--draft` in halber Auflösung. `sh finish.sh` verbindet Bild und Musik mit FFmpeg. Mit `sh proof.sh Imker-Logbuch.mp4` lässt sich ein Kontaktbogen erstellen.
