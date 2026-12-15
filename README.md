# Karteikarten

Persönliche Lern-App (PWA, mobile first) für **Vokabeln** (Englisch–Deutsch) und **Begriffe** (Fachbegriffe mit Erklärung) – mit Spaced Repetition, Zieldatum pro Stapel und KI-Bewertung über die Claude API.

Plan und Entscheidungen: [`docs/PLAN.md`](docs/PLAN.md) · Import/Export-Format: [`docs/IMPORT.md`](docs/IMPORT.md) · **KI und Hosting einrichten: [`docs/KI-EINRICHTUNG.md`](docs/KI-EINRICHTUNG.md)** · **Erinnerungen: [`docs/ERINNERUNGEN.md`](docs/ERINNERUNGEN.md)**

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
| `src/features/` | Seiten: Start, Statistik, Assistent, Einstellungen |
| `src/components/` | Wiederverwendbare UI-Bausteine |
| `src/sw.ts` | Service Worker (Offline-Cache, Push-Benachrichtigungen) |
| `api/` | Serverless-Funktionen (Vercel): Zugangscode, Rate-Limit, KI-Bewertung über die Claude API |
| `public/.well-known/assetlinks.json` | Für die Play-Store-Veröffentlichung (TWA), wird später befüllt |
