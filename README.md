# Explain It

Ein Vokabel- und Fachbegriff-Trainer (Englisch ↔ Deutsch) mit KI-Bewertung.

**Stand:** Der Vokabelteil ist fertig. Als Nächstes kommen die Fachbegriffe, danach der API-Schlüssel-Modus zum Herunterladen.

## Was es kann
- Kategorien anlegen, Wörter mit Übersetzung und/oder Paraphrase und optionalem Beispielsatz
- Üben in beide Richtungen (abwechselnd), mit Tippfehler-Toleranz
- Paraphrasen werden von der KI streng bewertet (0–10, Feedback, Musterantwort)
- Falsche Karten kommen am Ende der Runde nochmal, plus Wiederholungsplan über Tage
- Statistik: heute fällig, Lernserie, Lernstand pro Kategorie, schwierigste Wörter
- Oberfläche auf Deutsch oder Englisch

## Dateien
- `index.html` – die Seite
- `css/style.css` – Aussehen
- `js/i18n.js` – alle Texte (DE/EN)
- `js/storage.js` – Speichern
- `js/practice.js` – Üben, Prüfen, Wiederholungsplan
- `js/ai.js` – KI-Bewertung
- `js/app.js` – Bildschirme
