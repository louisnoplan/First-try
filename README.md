# Explain It

Persönliche Lern-App (PWA, mobile first) für **Sprachen** (Vokabeln und Grammatik, z. B. Englisch, Französisch, …) und **Begriffe** (Fachbegriffe mit Erklärung) – mit Spaced Repetition, Zieldatum pro Stapel und KI-Bewertung über die Claude API.

## Funktionen

- **Start:** *Sprachen* oder *Begriffe*. Sprachen beliebig anlegen; pro Sprache *Vokabeln* und *Grammatik*
- **Stapel** für Vokabeln (Fremdsprache/Deutsch, optional Umschreibung) und Begriffe (Begriff/Erklärung), beliebig viele, mit optionalem Zieldatum; Grammatik kommt als fertige Kapitel
- **Lernen:** Multiple Choice → Schreiben → Spaced Repetition; Deutsch → Fremdsprache doppelt so oft (einstellbar), Groß-/Kleinschreibung zählt, Synonyme zählen; die Runde endet bei der angezeigten Kartenzahl
- **Umschreibungen:** Wort → Umschreibung (Auswahl und Schreiben), Deutsch → Wort und Umschreibung (beides anklicken bzw. beides schreiben); Karten auch ohne Deutsch, nur mit Umschreibung
- **Grammatik (Englisch):** zentrale Bibliothek auf dem Server; Kapitel mit dem Hauptcode aufs Handy laden und offline lernen: Kennenlernen → Zuordnen → Übersetzen (KI prüft Satz und Zeitform), Lücken und Fehlersätze lokal geprüft → Wiederholen; Status pro Thema und Kapitel ([`docs/GRAMMATIK.md`](docs/GRAMMATIK.md)); 22 Kapitel (17 aus dem Kurs, 5 Zusatz) mit 134 Themen
- **Irregular Verbs:** fertiger Vokabelstapel (119 Verben) unter *Englisch → Vokabeln*, wird mit gültigem Code automatisch geladen – bewusst nicht im Grammatik-Teil
- **KI-Bewertung** (Claude) für Umschreibungen und Begriffserklärungen mit 0–10 Punkten und Feedback; offline Selbsteinschätzung oder Bewertung später
- **KI-Assistent:** Karten aus PDF/Fotos vorschlagen lassen, Felder per „Vorschlag“ ergänzen
- **Durchblättern** ohne Einfluss auf den Fortschritt
- **Statistik**, Lernserie, tägliche **Erinnerung** per Push
- **Dateien importieren:** mehrere Dateien auf einmal, die App sortiert sie selbst ein (Vokabeln, Begriffe); **Prompt kopieren** für den Claude-Chat, der aus PDFs/Fotos passende Dateien erstellt
- **Import/Export** (JSON) pro Stapel und **komplette Sicherung**
- Offline nutzbar, installierbar, hell/dunkel, keine Anmeldung, Daten bleiben auf dem Gerät

## Anleitungen

| Dokument | Inhalt |
|---|---|
| **[`docs/DEPLOY.md`](docs/DEPLOY.md)** | **Veröffentlichen: Checkliste, alle Umgebungsvariablen, Updates, Fehlersuche** |
| [`docs/KI-EINRICHTUNG.md`](docs/KI-EINRICHTUNG.md) | API-Schlüssel, Zugangscode, Vercel, Kosten |
| [`docs/ERINNERUNGEN.md`](docs/ERINNERUNGEN.md) | Push-Erinnerungen (VAPID, Zeitdienst) |
| [`docs/PLAY-STORE.md`](docs/PLAY-STORE.md) | Optional: Veröffentlichung im Google Play Store (TWA) |
| [`docs/IMPORT.md`](docs/IMPORT.md) | Import/Export-Format (Vokabeln, Begriffe), zentraler Import |
| [`docs/PROMPT.md`](docs/PROMPT.md) | Prompt für den Claude-Chat (aus dem Code erzeugt) |
| [`docs/GRAMMATIK.md`](docs/GRAMMATIK.md) | Grammatik-Bibliothek: Kapitel laden, Lernablauf, Status |
| [`docs/GRAMMATIK-BIBLIOTHEK.md`](docs/GRAMMATIK-BIBLIOTHEK.md) | Auftrag, Technik und Inhaltsplan der Bibliothek |
| [`docs/PLAN.md`](docs/PLAN.md) | Plan, Entscheidungen, Umsetzungsnotizen |

Die Datenschutzerklärung der App liegt unter `/datenschutz` (Kontaktdaten über `VITE_CONTACT_NAME`/`VITE_CONTACT_EMAIL`).

## Entwicklung

```bash
npm install
npm run dev        # Entwicklungsserver
npm test           # Unit-Tests (Vitest)
npm run build      # Typprüfung + Produktions-Build (inkl. Service Worker)
npm run preview    # Produktions-Build lokal ansehen (auch offline testbar)
```

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/domain/` | Datentypen und Lernlogik (reines TypeScript, ohne UI) |
| `src/data/` | Lokale Datenbank (IndexedDB/Dexie) und Repositories |
| `src/features/` | Seiten: Start, Sprachen, Stapel, Lernen, Statistik, Assistent, Einstellungen |
| `src/components/` | Wiederverwendbare UI-Bausteine |
| `src/sw.ts` | Service Worker (Offline-Cache, Push-Benachrichtigungen) |
| `api/` | Serverless-Funktionen (Vercel): Zugangscode, Rate-Limit, KI-Bewertung über die Claude API |
| `api/assetlinks.ts` | Liefert `/.well-known/assetlinks.json` für die Play-Store-App (TWA) aus Umgebungsvariablen |
| `public/screenshots/`, `docs/store/` | Screenshots fürs Manifest und den Store-Eintrag |
