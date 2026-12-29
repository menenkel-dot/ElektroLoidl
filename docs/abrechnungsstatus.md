# Abgerechnete Arbeitszeiten im Auftrag

Admins sollen im Auftrag auf einen Blick erkennen, welche Arbeitszeiten bereits abgerechnet wurden.

## Umfang

- Jeder Admin kann eine Buchung als „Abgerechnet“ markieren und die Markierung jederzeit wieder entfernen.
- Markierte Einträge bleiben lesbar und erscheinen leicht durchgestrichen.
- Die Markierung dient nur der Übersicht. Bei Korrekturen bleibt sie bestehen. Die Rechte zum Bearbeiten und Löschen bleiben unverändert.
- Alle gebuchten Stunden zählen weiterhin vollständig zu den Summen.

## Umsetzung

Die bestehende Stundenübersicht für Admins zeigt pro Buchung eine Checkbox auf dem Desktop und in der mobilen Ansicht. Der Status wird pro Buchung für alle Admins gespeichert. Nur Admins dürfen ihn ändern.

## Prüfung

- Eine Buchung markieren, die Ansicht neu laden und den Haken als zweiter Admin entfernen.
- Auf Desktop und Mobilgeräten prüfen, dass nur markierte Einträge durchgestrichen sind und die Summen gleich bleiben.
- Als Mitarbeiter eine eigene markierte Buchung korrigieren. Die Markierung muss erhalten bleiben. Ein direkter Versuch, den Status als Mitarbeiter zu ändern, muss scheitern.
