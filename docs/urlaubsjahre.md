# Urlaubskontingente und Resturlaub zum Jahreswechsel

Admins sollen unter „Team“ den Urlaubsanspruch für das Folgejahr je Mitarbeiter eintragen können. Resturlaub aus dem Vorjahr kann mitgenommen werden.

## Umfang

- Den Jahresanspruch je Mitarbeiter getrennt für jedes Kalenderjahr führen.
- Fehlt eine Eingabe für das Folgejahr, übernimmt die App den Grundanspruch des Vorjahres ohne den damaligen Übertrag. Auch 0 Tage sind gültig. Admins können den Grundanspruch unter „Team“ ändern.
- Die App überträgt den vollständigen Jahressaldo automatisch und genau einmal. Admins können den Übertrag nicht direkt ändern.
- Resturlaub bleibt unbegrenzt verfügbar. Minustage verringern das verfügbare Kontingent im Folgejahr. Bei 30 Tagen Grundanspruch und −2 Tagen Übertrag stehen vor weiteren Buchungen 28 Tage zur Verfügung.

- Nach Korrekturen und Löschungen berechnet die App den Saldo des betroffenen Jahres und die Überträge aller Folgejahre automatisch neu. Explizit eingetragene Grundansprüche bleiben erhalten.

## Umsetzung

- Die bisherigen Grundansprüche als Startwerte für 2026 übernehmen. Der Datenabgleich am 30.12.2026 ergab keine Abweichungen zwischen genehmigten Tageswerten, Anträgen und Profilverbrauch. Die frühesten genehmigten Urlaube beginnen 2026. Vor der Migration erneut prüfen.
- In Supabase Grundansprüche pro Person und Jahr speichern. Den Verbrauch aus genehmigten Tageswerten nach Kalenderjahr summieren. Der Antrag und seine Historie bleiben zusammen. Arbeitszeitmodelle, Feiertagsregeln und Zeitausgleich bleiben unverändert.
- Unter „Team“ kann nur ein Admin den Grundanspruch je Jahr bearbeiten. Automatisch übernommene Werte kennzeichnen. Unter „Abwesenheiten“ mit Jahresauswahl Grundanspruch, Übertrag, genehmigte Tage und Rest zeigen. Mitarbeiter sehen nur ihr eigenes Konto. Das Dashboard zeigt das aktuelle Jahr nach Berliner Zeit.

## Prüfung

- Für den bestehenden Fall mit 10 Tagen Anspruch bleiben 2026 nach 10 genehmigten Tagen 0 Tage und 2027 nach 4 genehmigten Tagen 6 Tage.
- Positive und negative Überträge, 0 Tage Grundanspruch, den Jahreswechsel und nachträgliche Korrekturen über mehrere Jahre testen. Wiederholtes Laden darf den Übertrag nicht verdoppeln.
- Die Berechtigungen in der App und über die Datenbank prüfen.
