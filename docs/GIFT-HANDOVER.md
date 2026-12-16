# Imker Logbuch auf dem iPhone

## Beim ersten Start

1. In Safari [imker.thimofej.de](https://imker.thimofej.de) öffnen und auf **App öffnen** tippen.
2. E-Mail-Adresse eingeben und den Code aus dem Postfach bestätigen. Bei einer aktiven Sitzung öffnet sich die Durchsicht direkt.
3. Über **Teilen** zum **Home-Bildschirm** hinzufügen. Die App über den Bienenstock starten. Je nach Gerätekonfiguration kann eine erneute Anmeldung nötig sein.
4. Unter **Völker → Einstellungen → Sprache / Язык** die Oberfläche wählen. Direkt darunter lässt sich die Diktiersprache unabhängig davon einstellen.
5. Am gewünschten Volk einen kurzen Eintrag tippen oder das Mikrofon starten und danach stoppen. Den erkannten Text prüfen und **Eintrag speichern** antippen.
6. Im Journal den Eintrag prüfen. Über das Wolkensymbol kontrollieren, dass der Status **Synchronisiert** lautet. Nach dem erneuten Öffnen dasselbe Volk auswählen und den Eintrag prüfen.

## Bisheriges iPhone und ältere Webadresse

1. Eine bestehende Installation zunächst behalten. Offene Eingaben speichern. Das bisherige Journal auf demselben Gerät, in derselben App und unter derselben Adresse öffnen. Unter **Völker → Einstellungen → Sicherung herunterladen** oder **Пасека → Настройки → Скачать резервную копию** die JSON-Datei in „Dateien“ sichern. In älteren Versionen liegt die Sicherung unter **Völker** oder **Пасека**. Sie enthält die Notizen im Klartext.
2. Beim ersten Anmelden kann das lokale Journal ins Konto kopiert werden. Bei einem anderen Konto die angezeigte Adresse genau prüfen. Das Original bleibt im bisherigen Browser.
3. Beim Wechsel vom [alten Weblink](https://imker-gift-software.vercel.app) kann ein zweites Fenster die Übernahme durchführen. Unter **Völker → Einstellungen → Vom bisherigen Weblink kopieren** lässt sich der Vorgang noch einmal starten. Wenn das alte Gerät ein eigenes Speicherfach nutzt, die zuvor gesicherte Datei unter **Sicherungsdatei auswählen** einlesen und die Ergänzung bestätigen.
4. Anzahl der Völker und den letzten Eintrag prüfen. Bei einem unerwartet leeren Journal zuerst Adresse, Browser und Konto kontrollieren. Safari-Website-Daten und alte Installationen aufbewahren, bis die Übernahme geprüft ist.

## Vor der Fahrt zum Stand

Das Kontojournal öffnen, solange noch Empfang besteht. In der geöffneten App kannst du ohne Netz tippen und speichern. Der Abgleich läuft weiter, sobald wieder Netz da ist. Diktat und Übersetzung brauchen Internet. Entwürfe im offenen Tab immer vor dem Schließen speichern.

## Technische Übergabe

Das Diktat verwendet den serverseitigen `ELEVENLABS_API_KEY`. Im Browser und in der installierten App ist dafür kein eigener Schlüssel nötig. Nach einem Schlüsselwechsel das neue Deployment und einen kurzen Testsatz prüfen. Bei fehlendem Mikrofonzugriff bleibt die Texteingabe verfügbar.
