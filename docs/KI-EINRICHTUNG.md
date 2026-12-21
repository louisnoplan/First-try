# KI-Bewertung einrichten (Claude API + Vercel)

> Die Gesamt-Checkliste mit allen Umgebungsvariablen (auch Erinnerungen, Datenschutz, Play Store) steht in [`DEPLOY.md`](DEPLOY.md).

Diese Anleitung bringt die App ins Internet und schaltet die KI-Bewertung frei. Dauer: etwa 20 Minuten. Du brauchst:

- einen GitHub-Account (das Repository liegt dort schon),
- einen kostenlosen **Vercel**-Account (Hosting),
- einen **Claude-Console**-Account mit etwas Guthaben (API-Schlüssel).

> **Wichtig:** Der API-Schlüssel kommt **nur** in Vercel, nie in die App, nie ins Repository und nie in einen Chat. Die App spricht ausschließlich mit deinem eigenen Server (`/api/...`), und nur der kennt den Schlüssel.

---

## 1. API-Schlüssel erstellen

1. Öffne <https://console.anthropic.com> und melde dich an (oder registriere dich).
2. **Billing:** Guthaben aufladen (5 $ reichen sehr lange, siehe Kosten unten).
3. **Limits** (empfohlen): Unter *Settings → Limits* ein monatliches Ausgabenlimit setzen, z. B. 5 $. Dann kann nie mehr ausgegeben werden – egal was passiert.
4. **API Keys → Create Key**, Name z. B. „Explain It“. Den Schlüssel (`sk-ant-…`) kopieren – er wird nur einmal angezeigt. Bis Schritt 3 nur in einem Passwort-Manager zwischenspeichern.

## 2. Zugangscode ausdenken

Der Zugangscode schützt deinen Server: Ohne ihn kann niemand die KI auf deine Kosten nutzen, auch wenn er die Adresse der App kennt.

- Wähle etwas Langes, das niemand errät, z. B. vier zufällige Wörter: `wolke-tisch-orange-mantel-42`.
- Du gibst ihn später **einmal pro Gerät** in der App ein. Er bleibt nur auf dem Gerät gespeichert.

## 3. App auf Vercel veröffentlichen

1. Auf <https://vercel.com> mit GitHub anmelden.
2. **Add New… → Project** → das Repository `First-try` auswählen → **Import**.
3. Vercel erkennt **Vite** automatisch. Build-Einstellungen nicht ändern.
4. **Environment Variables** aufklappen und eintragen:

   | Name | Wert |
   |---|---|
   | `ANTHROPIC_API_KEY` | dein Schlüssel aus Schritt 1 |
   | `APP_ACCESS_CODE` | dein Zugangscode aus Schritt 2 |

   Optional: `CLAUDE_MODEL` (Standard `claude-haiku-5-5`), `RATE_LIMIT_PER_MINUTE` (Standard 30), `RATE_LIMIT_PER_DAY` (Standard 500).
5. **Deploy**. Nach ca. einer Minute bekommst du eine Adresse wie `https://first-try-xyz.vercel.app`.

> Willst du einen anderen Branch als `main` veröffentlichen: In Vercel unter *Settings → Git → Production Branch* einstellen.

## 4. Rate-Limit zuverlässig machen (empfohlen, kostenlos)

Ohne Datenbank zählt das Rate-Limit nur grob. Mit Upstash Redis gilt es zuverlässig:

1. Im Vercel-Projekt: **Storage → Create Database → Upstash for Redis** (Marketplace), kostenloser Plan, Region Frankfurt.
2. Mit dem Projekt verbinden. Vercel trägt die Variablen (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) selbst ein.
3. **Deployments → … → Redeploy**, damit die neuen Variablen gelten.

> Für die täglichen **Lernerinnerungen** ist Redis Pflicht. Die Einrichtung (Push-Schlüssel, Zeitdienst) steht in [`ERINNERUNGEN.md`](ERINNERUNGEN.md).

## 5. In der App freischalten

1. Die Vercel-Adresse auf dem Handy öffnen (Chrome: Menü → **Zum Startbildschirm hinzufügen**, dann läuft sie wie eine App).
2. **Einstellungen → KI → Zugangscode** eintragen → **Prüfen**.
3. Erscheint „Verbunden – die KI-Bewertung ist bereit.“, ist alles fertig.

## Was die KI bewertet

| Situation | Ohne KI | Mit KI |
|---|---|---|
| Vokabel exakt richtig (auch Alternativen) | lokal, sofort | lokal, sofort – kein KI-Aufruf |
| Vokabel: anderes Wort getippt | gilt als falsch („Meine Antwort stimmt auch“ möglich) | Claude prüft: Synonym? Rechtschreibung? Richtige Synonyme kannst du als weitere Antwort speichern |
| Englische Umschreibung | Selbsteinschätzung | Score 0–10 + Feedback |
| Begriff erklären | Selbsteinschätzung | Score 0–10, Feedback, was fehlt / was nicht stimmt |
| Offline | – | „Später von der KI bewerten lassen“: wird automatisch bewertet, sobald du wieder online bist (oder du schätzt dich selbst ein) |

Multiple Choice und Durchblättern brauchen nie die KI.

## KI-Assistent

- **„Leere Felder vorschlagen“** im Kartenformular: Gib z. B. nur das englische Wort ein – die KI schlägt Übersetzung(en) und Paraphrasen vor. Es werden **nur leere Felder** gefüllt, deine Eingaben werden nie überschrieben.
- **Karten aus Datei** (Tab „Assistent“ oder im Stapel-Menü „Karten aus Datei erstellen (KI)“): PDF, Foto/Screenshot oder eingefügter Text. Bei PDFs liest die App den Text **im Browser** aus und schickt nur den Text (günstig, auch bei großen Folien-PDFs; Seitenbereich wählbar). Nur bei eingescannten PDFs ohne Textebene wird die Datei selbst geschickt (bis ca. 3,2 MB / 100 Seiten). Fotos werden vor dem Hochladen verkleinert.
- Die Vorschläge erscheinen als Liste: Du kannst jede Karte bearbeiten oder abwählen; Karten, die es im Stapel schon gibt, sind abgewählt. **Gespeichert wird erst, wenn du auf „… Karten speichern“ tippst.** Der Entwurf bleibt erhalten, auch wenn du die Seite zwischendurch verlässt.
- Optional kannst du für den Assistenten ein stärkeres Modell setzen: Umgebungsvariable `CLAUDE_MODEL_ASSISTANT` (z. B. `claude-sonnet-5-5`). Ohne sie wird `CLAUDE_MODEL` bzw. Haiku genutzt.

## Kosten

Die App nutzt **Claude Haiku 5.5** (0,10 $ pro Million Eingabe-Tokens, 0,50 $ pro Million Ausgabe-Tokens). Eine Bewertung braucht grob 600–1.200 Eingabe- und 100–400 Ausgabe-Tokens, also etwa **0,02–0,03 Cent**. 1.000 Bewertungen kosten damit ungefähr 25–30 Cent. Karten aus 20 Folien (als Text) erstellen kostet mit Haiku grob **0,2–0,5 Cent**; ein eingescanntes PDF ist teurer, weil jede Seite als Bild gelesen wird (etwa 1.500–3.000 Tokens pro Seite). Vercel und Upstash sind im kostenlosen Rahmen.

## Lokal entwickeln (optional)

`npm run dev` startet nur die App, ohne `/api`. Für beides zusammen:

```bash
npm install -g vercel
vercel link            # mit dem Vercel-Projekt verbinden
vercel env pull .env.local   # Variablen holen (Datei ist in .gitignore)
vercel dev             # App + API unter http://localhost:3000
```

## Gast-Code (30 Tage)

Du willst die App jemandem leihen, ohne deinen Zugangscode zu verraten? Dann gibst du einen **Gast-Code**:

1. **Einstellungen → KI → Gast-Code erstellen (30 Tage).** Das geht nur, wenn dein eigener Zugangscode gespeichert ist.
2. Den Code (z. B. `G-20270115-K7Q2M4XWPA3B`) kopieren und weitergeben. Die andere Person trägt ihn bei sich als Zugangscode ein.
3. Nach dem angezeigten Datum lehnt der Server den Code ab („Der Gast-Code ist abgelaufen“).

Was Gäste dürfen:

| Funktion | Hauptcode | Gast-Code |
| --- | --- | --- |
| Lernen mit KI-Bewertung (`/api/grade/*`), Code prüfen (`/api/ping`), Erinnerungen | ✓ | ✓ |
| Dateien importieren (JSON/CSV), „Prompt kopieren“ | ✓ | ✓ |
| Assistent: Karten/Themen aus PDF, Fotos oder Text (`/api/assistant/cards`) | ✓ | ✗ |
| KI-Vorschläge im Kartenformular, „Leere Felder vorschlagen“ (`/api/assistant/suggest`) | ✓ | ✗ |
| Grammatik-Bibliothek laden (`/api/grammar/*`) | ✓ | ✗ (✓ mit `GRAMMAR_GUEST_ACCESS=true`, siehe [`DEPLOY.md`](DEPLOY.md)) |

Die Sperre gilt **auf dem Server** (Fehler 403 „Der Assistent ist nur mit dem Hauptzugang verfügbar …“), nicht nur in der App. Die KI-Erstellung kann viel kosten; Gäste üben deshalb mit Dateien, die du vorbereitest. In der App sehen Gäste auf der Assistent-Seite einen Hinweis und können den Prompt kopieren, in Claude selbst Dateien erstellen lassen und sie importieren.

So funktioniert es:
- Die App berechnet den Code aus deinem Zugangscode und dem Ablaufdatum (HMAC-SHA256). Der Server prüft ihn mit `APP_ACCESS_CODE`. In Vercel musst du nichts ändern.
- Ohne deinen Zugangscode lässt sich kein Gast-Code fälschen oder verlängern. Gast-Codes können keine weiteren Gast-Codes erstellen.
- Du kannst beliebig viele Gast-Codes erstellen. Ein einzelner lässt sich nicht vorzeitig sperren. Änderst du `APP_ACCESS_CODE` in Vercel, werden alle Gast-Codes sofort ungültig.
- Gäste nutzen dasselbe Rate-Limit und dasselbe Ausgabenlimit wie du.

## Sicherheit

- Der API-Schlüssel liegt nur in Vercel. Die App und das Repository enthalten ihn nicht.
- Jede KI-Anfrage braucht den Zugangscode (Header `X-App-Code`, zeitkonstanter Vergleich auf dem Server).
- Rate-Limit pro Minute und pro Tag; dazu das Ausgabenlimit in der Claude Console als harte Grenze.
- Eingaben werden auf Größe geprüft. Deine Antworten gehen als reine Daten an Claude, Anweisungen darin werden ignoriert.
- **Code verraten?** In Vercel `APP_ACCESS_CODE` ändern → Redeploy → neuen Code in der App eintragen.
- **Schlüssel verraten?** In der Claude Console den Schlüssel löschen, neuen erstellen, in Vercel ersetzen → Redeploy.

## Fehlerbehebung

| Meldung in der App | Ursache | Lösung |
|---|---|---|
| „Der Zugangscode stimmt nicht.“ | Tippfehler oder Code in Vercel geändert | Code prüfen; nach Änderungen in Vercel Redeploy nicht vergessen |
| „Der Gast-Code ist abgelaufen.“ | Die 30 Tage sind um | Neuen Gast-Code erstellen lassen |
| „Der Assistent ist nur mit dem Hauptzugang verfügbar.“ | Gast-Code eingetragen | Gewollt: Gäste importieren Dateien statt KI-Erstellung |
| „Der Server ist noch nicht eingerichtet …“ | Variable fehlt oder App läuft ohne `/api` (z. B. `npm run dev`) | Variablen in Vercel prüfen, Redeploy |
| „Der API-Schlüssel auf dem Server ist ungültig.“ | Schlüssel falsch, gelöscht oder kein Guthaben | Neuen Schlüssel erstellen / Guthaben aufladen |
| „Zu viele Anfragen …“ / „Tageslimit erreicht“ | Rate-Limit | Kurz warten bzw. `RATE_LIMIT_PER_DAY` erhöhen |
| „Die KI ist gerade nicht erreichbar.“ | Störung bei Anthropic oder Netz | Später erneut; offline gegebene Antworten werden automatisch nachbewertet |

Logs findest du in Vercel unter **Logs** (Funktionen `/api/grade/...`).
