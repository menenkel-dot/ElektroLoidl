# Material direkt im Auftrag erfassen

Das Team soll mehrere Materialpositionen in einem Arbeitsgang direkt im Auftrag erfassen können.

## Umfang

- Mehrere Positionen im Auftrag eingeben und gemeinsam speichern.
- Am Desktop steht eine Tabelle bereit. Auf dem Smartphone erscheint jede Position als kompakte Eingabekarte.
- Menge und Einheit bleiben ein gemeinsames Freitextfeld, etwa „25 m“ oder „8 Stück“.
- Kategorien bei der Eingabe auswählen und pflegen können.
- Jeder Auftrag hat eigene Kategorien. Änderungen gelten nur für diesen Auftrag.
- Admins und zugewiesene Mitarbeiter dürfen Kategorien im Auftrag anlegen, umbenennen und löschen.

## Bestehende Kategorien

Jeder bestehende Auftrag übernimmt aus der gemeinsamen Liste nur Kategorien, denen dort Material zugeordnet ist. Alle Positionen und Zuordnungen bleiben erhalten. Neue Aufträge starten ohne Kategorien.

## Umsetzung

- Die Eingabe zeigt Kategorie, Material und Anzahl / Menge. Neue Zeilen übernehmen die zuletzt gewählte Kategorie. „Ohne Kategorie“ bleibt auswählbar.
- „Alle Positionen speichern“ speichert alle ausgefüllten Zeilen gemeinsam. Leere Zeilen werden ignoriert. Bei unvollständigen Angaben bleiben alle Eingaben zur Korrektur stehen.
- Die bestehende Liste bleibt nach Kategorien aufklappbar. Beim Löschen einer Kategorie bleiben ihre Positionen unter „Ohne Kategorie“ erhalten.
- Supabase prüft den Auftragszugriff und verhindert Zuordnungen zu Kategorien anderer Aufträge. Archivierte Aufträge bleiben schreibgeschützt.

## Prüfung

- Zwei Aufträge mit derselben bisherigen Kategorie übernehmen und die Kategorie in einem Auftrag umbenennen. Der andere Auftrag muss unverändert bleiben.
- Mehrere Positionen am Desktop und Smartphone speichern und die Eingaben nach einem Fehler korrigieren. Jede Position darf nur einmal erscheinen.
- Die Rechte als Admin, zugewiesener und nicht zugewiesener Mitarbeiter prüfen.
