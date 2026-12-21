# Explain It (früher „Karteikarten“) – Umsetzungsplan

Stand: 14.12.2026 · Status: **Entscheidungen eingearbeitet (siehe Abschnitt 13)**

---

## 1. Kurzfassung der Entscheidungen

| Thema | Vorschlag | Begründung |
|---|---|---|
| Frontend | **React 19 + TypeScript + Vite** | Riesiges Ökosystem, schnell, sehr gute PWA-Unterstützung |
| Styling | **Tailwind CSS** (+ eigene kleine Komponenten, kein schweres UI-Kit) | Minimalistisch, Dark Mode per `dark:`-Klasse eingebaut |
| PWA | **vite-plugin-pwa** (Workbox) | Service Worker, Precaching, Manifest, Update-Hinweis |
| Lokale Daten | **IndexedDB über Dexie.js** | Große Datenmengen, Indizes, Transaktionen, offline; `useLiveQuery` für reaktive UI |
| Validierung | **zod** | Ein Schema für Import-Prüfung, API-Requests und Typen |
| Routing / State | React Router, Zustand (nur für flüchtigen UI-State) | Persistenter State liegt in Dexie |
| Backend | **Vercel Serverless Functions** (`/api/*`, Node, TypeScript) | Kostenlos (Hobby), selbes Repo, API-Key bleibt serverseitig |
| KI | **Claude API über `@anthropic-ai/sdk`**, Modell **`claude-haiku-5-5`** (günstig; per Env-Variable änderbar) | Strukturierte JSON-Ausgaben für Bewertungen, PDF-Eingabe nativ |
| Push | **Web Push (VAPID)** + **Upstash Redis** (Free) + externer Cron (cron-job.org, alle 15 min) | Erinnerung zur Wunschuhrzeit; Vercel-Hobby-Cron läuft nur 1×/Tag |
| Tests | Vitest (Logik), Playwright (E2E-Smoke) | Spaced-Repetition-Logik muss gut getestet sein |
| Play Store | **Trusted Web Activity via Bubblewrap** | Manifest + `assetlinks.json` von Anfang an vorbereitet |

**Name für Modus 2:** **„Begriffe“** (Alternativen: „Glossar“, „Fachwissen“). Kurz, eindeutig, passt neben „Vokabeln“ auf eine Kachel.

---

## 2. Architektur

```
┌──────────────────────────── Gerät (PWA / TWA) ─────────────────────────────┐
│  UI (React)                                                                 │
│    │                                                                        │
│  Domain-Logik (reines TS, ohne UI, voll getestet)                           │
│    ├─ scheduler/   Spaced Repetition, Zieldatum-Planung, Session-Aufbau     │
│    ├─ grading/     lokale Antwortprüfung (Normalisierung, Synonyme)         │
│    ├─ questions/   Fragegenerator (MC-Distraktoren, Richtungen)             │
│    └─ io/          JSON Import/Export (zod)                                 │
│    │                                                                        │
│  Repository-Schicht (Interfaces: DeckRepo, CardRepo, ProgressRepo, …)       │
│    └─ Dexie-Implementierung (IndexedDB)   ← später zusätzlich Sync-Adapter  │
│                                                                             │
│  Service Worker: App-Shell-Cache, Push-Empfang, Background-Sync-Trigger     │
│  Outbox: offline gespeicherte Antworten, die noch KI-Bewertung brauchen     │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │ HTTPS (+ Header X-App-Code)
┌──────────────────────────────────▼──────────────────────────────────────────┐
│  Vercel Functions                                                           │
│   /api/grade/vocab   /api/grade/term   /api/suggest                         │
│   /api/assistant (Streaming-Chat, Datei-Upload → Kartenvorschläge)          │
│   /api/push/subscribe   /api/push/cron                                      │
│        │                                  │                                 │
│   Claude API (Key nur hier)        Upstash Redis (Push-Abos, Rate-Limit)    │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Grundprinzipien**

- **Local first:** Die App funktioniert vollständig ohne Server – außer KI-Funktionen und Push.
- **Domain-Logik ist UI-frei** und rein funktional (`(zustand, ereignis, jetzt) → neuer zustand`). Das macht sie testbar und später auf einem Server/anderen Client wiederverwendbar.
- **Repository-Schicht** kapselt die Datenbank. Für Login + Sync wird später nur ein Sync-Adapter ergänzt, die UI bleibt unverändert.
- **Schutz des Backends:** Ohne Login ist jede öffentliche API-Route sonst für jeden nutzbar (= deine Claude-Kosten). Deshalb:
  - geheimer **App-Zugangscode** (`APP_ACCESS_CODE`), einmal in den Einstellungen eingegeben, als Header mitgeschickt,
  - einfaches **Rate-Limit** pro Code (Upstash, z. B. 300 Anfragen/Tag),
  - Größenlimits für Eingaben.
  Wird später durch echten Login ersetzt.

---

## 3. Datenmodell (IndexedDB / Dexie)

Alle Entitäten sind von Anfang an **sync-fähig**:

- `id`: UUID v7 (clientseitig erzeugt, zeitlich sortierbar, global eindeutig)
- `createdAt`, `updatedAt`: ISO-Zeitstempel (für Last-Write-Wins beim späteren Sync)
- `deletedAt?`: **Tombstone** statt hartem Löschen (Löschungen lassen sich so synchronisieren; endgültiges Aufräumen später)
- `ownerId?`: bleibt vorerst leer, wird beim Login gesetzt

```ts
type Mode = 'vocab' | 'terms';

interface Deck {
  id: string; mode: Mode;
  name: string; description?: string;
  targetDate?: string;            // 'YYYY-MM-DD', optional (Klausurtermin)
  newPerDay: number;              // Standard 15; wird bei Zieldatum ggf. automatisch erhöht
  color?: string; sortIndex: number;
  createdAt; updatedAt; deletedAt?; ownerId?;
}

interface VocabCard {
  id; deckId; kind: 'vocab';
  en: string[];                   // ≥1 Eintrag; [0] = Hauptform (wird angezeigt), Rest = akzeptierte Alternativen
  de: string[];                   // ≥1 Eintrag; dito
  enParaphrase?: string;          // optional, wird abgefragt
  deParaphrase?: string;          // optional, vorerst NICHT abgefragt
  tags?: string[]; note?: string;
  createdAt; updatedAt; deletedAt?; ownerId?;
}

interface TermCard {
  id; deckId; kind: 'term';
  term: string;                   // Deutsch oder Englisch
  explanation: string;            // Referenzerklärung (meist Deutsch)
  aliases?: string[];             // optionale Synonyme / Abkürzungen (z. B. „EBIT“)
  distractors?: string[];         // optionale falsche, plausible Erklärungen für Multiple Choice
  tags?: string[]; note?: string;
  createdAt; updatedAt; deletedAt?; ownerId?;
}

type Stage = 'new' | 'mc' | 'write' | 'review';

interface CardProgress {          // 1:1 zu Card, getrennt gespeichert (Export optional, Sync-freundlich)
  cardId; deckId;
  stage: Stage;
  mcStreak: number;               // richtige MC-Antworten in Folge
  writeCorrect: number;           // richtige Schreib-Antworten (gesamt in dieser Stufe)
  writeWrongStreak: number;
  // Spaced Repetition (ab stage = 'review')
  ease: number;                   // 1.3 … 3.0, Start 2.3
  intervalDays: number;
  reps: number;                   // erfolgreiche Wiederholungen in Folge
  lapses: number;
  dueAt: string;                  // ISO; wann wieder fällig
  lastReviewedAt?: string;
  lastScore?: number;
  updatedAt;
}

interface ReviewLog {             // append-only – Basis für Statistik UND späteren Sync
  id; cardId; deckId; mode: Mode;
  at: string;                     // ISO
  stage: Stage;                   // Stufe zum Zeitpunkt der Antwort
  questionType: 'flip' | 'mc' | 'write';
  direction?: 'de→en' | 'en→de' | 'term→expl';
  score: number;                  // 0–10 (normalisiert)
  correct: boolean;
  durationMs: number;
  graded: 'local' | 'ai' | 'pending';
}

interface PendingGrading {        // Outbox für Offline-Schreibantworten
  id; cardId; reviewLogId;
  payload: unknown;               // Frage + Antwort des Nutzers
  createdAt; attempts: number;
}

interface Settings {              // Key-Value: Theme, Zugangscode, Erinnerungszeit, Session-Größe, …
  key: string; value: unknown;
}

interface ChatThread / ChatMessage  // Verlauf des KI-Assistenten (lokal)
```

**Dexie-Indizes (Auszug):** `cards: id, deckId, [deckId+deletedAt], updatedAt` · `progress: cardId, deckId, [deckId+stage], dueAt` · `reviewLog: id, cardId, deckId, at`.

**Mehrere richtige Übersetzungen:** als Array (`de: ["Vertrag", "Kontrakt"]`). Das ist eindeutiger als Trennzeichen und für extern erzeugte Dateien leicht zu befüllen.

---

## 4. JSON-Format für Import/Export

Datei-Endung `.json`, ein Stapel pro Datei. Das vollständige JSON-Schema (Draft 2020-12) kommt als `docs/deck.schema.json` ins Repo, zusammen mit einer Prompt-Vorlage („Erzeuge aus diesem PDF Karten im folgenden Format …“) in `docs/IMPORT.md`.

### Vokabel-Stapel (Minimalbeispiel)

```json
{
  "format": "karteikarten-deck",
  "version": 1,
  "deck": { "name": "Englisch Business-Vokabeln", "mode": "vocab" },
  "cards": [
    { "en": "contract", "de": ["Vertrag", "Kontrakt"], "enParaphrase": "a legally binding agreement between two or more parties" },
    { "en": "to negotiate", "de": "verhandeln" },
    { "en": ["revenue", "turnover"], "de": "Umsatz", "enParaphrase": "", "deParaphrase": "" }
  ]
}
```

### Begriffe-Stapel

```json
{
  "format": "karteikarten-deck",
  "version": 1,
  "deck": { "name": "Modul Finance", "mode": "terms", "targetDate": "2027-02-10" },
  "cards": [
    { "term": "Net Present Value (NPV)", "explanation": "Kapitalwert: Summe aller auf heute abgezinsten Zahlungsströme einer Investition abzüglich der Anfangsauszahlung." }
  ]
}
```

### Regeln

| Feld | Pflicht | Hinweise |
|---|---|---|
| `format` | ja | immer `"karteikarten-deck"` |
| `version` | ja | aktuell `1`; ermöglicht spätere Migrationen |
| `deck.name` | ja | 1–100 Zeichen |
| `deck.mode` | ja | `"vocab"` oder `"terms"` |
| `deck.description`, `deck.targetDate` | nein | Datum als `YYYY-MM-DD` |
| `cards[].en`, `cards[].de` (vocab) | ja | String **oder** Array von Strings; erster Eintrag = Hauptform |
| `cards[].enParaphrase`, `deParaphrase` | nein | fehlend, `null` oder `""` = nicht vorhanden |
| `cards[].term`, `cards[].explanation` (terms) | ja | |
| `cards[].aliases`, `distractors`, `tags`, `note` | nein | |
| `cards[].id` | nein | nur beim Export gesetzt; beim Re-Import werden Karten mit gleicher ID aktualisiert statt dupliziert |
| `cards[].progress` | nein | nur wenn „Lernfortschritt mit exportieren“ gewählt; Objekt wie `CardProgress` (ohne IDs) |

**Import-Ablauf:** Datei wählen → Validierung mit verständlichen Fehlermeldungen („Karte 12: Feld `de` fehlt“) → Vorschau (Anzahl, Duplikate) → Ziel: *neuer Stapel* oder *in bestehenden Stapel zusammenführen* (Duplikate per ID bzw. gleicher Hauptform überspringen/aktualisieren). Unbekannte Felder werden ignoriert (tolerant für KI-erzeugte Dateien).

---

## 5. Lernlogik

### 5.1 Fragetypen

**Vokabeln – Multiple Choice** (zufällig gewählte Variante, Richtungen wechseln sich ab):
1. DE-Wort → 4 englische Wörter
2. DE-Wort → 4 englische Paraphrasen (nur wenn Karte eine Paraphrase hat und ≥ 3 andere Karten eine haben)
3. EN-Wort → 4 deutsche Wörter

**Vokabeln – Schreiben:**
- DE → EN-Wort tippen (+ EN-Paraphrase, falls hinterlegt)
- EN → DE-Wort tippen (+ EN-Paraphrase, falls hinterlegt)

**Begriffe:** Durchblättern (Flip) · MC (Begriff → 4 Erklärungen) · Erklärung schreiben (KI-Score 0–10 + Feedback).

**Distraktoren (falsche Optionen):** aus demselben Stapel, keine Option darf zufällig ebenfalls korrekt sein (Abgleich aller Alternativen). Bevorzugt Karten, die der Nutzer schon einmal verwechselt hat bzw. ähnlich lange Antworten (macht MC weniger erratbar). Hat ein Stapel < 4 Karten: mit Karten anderer Stapel desselben Modus auffüllen, sonst weniger Optionen.

### 5.2 Antwortprüfung Vokabeln (Übersetzung)

1. **Lokal (offline):** Normalisieren (Trim, Mehrfach-Leerzeichen, optionales `to ` bei Verben, optionale Artikel `der/die/das`/`a/an/the`, typografische Apostrophe). **Groß-/Kleinschreibung zählt als Rechtschreibung** (z. B. „vertrag“ statt „Vertrag“ ⇒ falsch, mit Hinweis „Großschreibung beachten“). Die automatische Großschreibung der Handy-Tastatur wird in den Eingabefeldern abgeschaltet, damit nur bewusst Getipptes zählt. Exakter Treffer in der Liste der Alternativen ⇒ **richtig**, ohne KI-Aufruf.
2. **Kein Treffer + online:** Claude prüft, ob die Antwort eine **sinngemäß korrekte Übersetzung** ist **und korrekt geschrieben** ist. Rechtschreibfehler ⇒ falsch, aber mit Hinweis („Bedeutung stimmt, richtig geschrieben: *receive*“). Vom Nutzer als richtig akzeptierte neue Synonyme können per Knopf („Als Alternative speichern“) zur Karte hinzugefügt werden – dann ist die nächste Prüfung offline möglich.
3. **Kein Treffer + offline:** Antwort landet in der Outbox, Ergebnis „wird bewertet, sobald du online bist“.

### 5.3 Score-Normalisierung (0–10)

Alle Antworten werden auf einen Score 0–10 abgebildet, damit eine einzige Planungslogik reicht:

| Situation | Score |
|---|---|
| MC richtig / falsch | 10 / 0 (zählt nur für Stufenaufstieg, nicht für SR-Intervalle) |
| Vokabel schreiben, ohne Paraphrase: richtig | **9** (bzw. **6**, wenn der Nutzer danach „War schwer“ tippt) |
| Vokabel schreiben, Übersetzung falsch | **2** |
| Vokabel mit Paraphrase | `0,5 × Übersetzung (0/10) + 0,5 × Paraphrase-Score`; bei falscher Übersetzung max. 4 |
| Begriff schreiben | KI-Score direkt |

„Richtig“ in der Schreibstufe heißt **Score ≥ 7**.

### 5.4 Stufen (pro Karte)

```
 new ──(erstmals gezeigt)──► mc ──(2× richtig in Folge)──► write ──(3× richtig)──► review (Spaced Repetition)
                             ▲                               │                          │
                             └──(2× falsch in Folge)─────────┘                          │
                                                             ▲                          │
                                                             └──(2 Fehlversuche, Score < 3, in Folge)──┘
```

Verfeinerungen:
- Stufen gelten **pro Karte**. **DE→EN wird bevorzugt:** feste Reihenfolge pro Karte DE→EN, DE→EN, EN→DE, … (≈ 2/3 der Abfragen DE→EN). Das Verhältnis ist in den Einstellungen änderbar.
- **Rückstufung:** 2 falsche Antworten in Folge in „Schreiben“ ⇒ zurück zu MC. In der SR-Phase zweimal hintereinander Score < 3 ⇒ zurück zu „Schreiben“.
- **Durchblättern (Begriffe)** ist ein freier Modus ohne Einfluss auf den Fortschritt (zum Kennenlernen/Wiederholen vor der Klausur). Optionaler Schalter „Selbsteinschätzung“ (gewusst / nicht gewusst) markiert Karten nur zur Wiederholung.
- **Offline:** MC und Durchblättern voll nutzbar. Schreiben bei Vokabeln ohne Paraphrase ebenfalls (lokale Prüfung, s. o.). Antworten, die KI brauchen, gehen in die Outbox; die Karte bleibt bis zur Bewertung im aktuellen Stand (kein Auf- oder Abstieg). Alternativ in den Einstellungen: „Offline nur MC“.

### 5.5 Spaced Repetition (Stufe `review`)

Angelehnt an SM-2, aber mit deinen Score-Bändern:

| Score | Wirkung |
|---|---|
| **< 5** | Karte kommt **in derselben Lernrunde** nochmal (nach 3–5 anderen Karten). `reps = 0`, `lapses++`, `ease −= 0,20`. Danach fällig: **morgen**. |
| **5–7** | Fällig **morgen** (Intervall 1 Tag). `ease −= 0,05` bei 5–6, unverändert bei 7. `reps` bleibt. |
| **8–10** | Wachsende Intervalle: 1. Erfolg **3 Tage**, 2. **7 Tage**, 3. **14 Tage**, danach `intervall × ease`. `ease += 0,10` bei 10, `+0` bei 9, `−0,05` bei 8. |

- `ease` begrenzt auf 1,3 – 3,0; Maximalintervall 180 Tage.
- **Fuzz** ±10 % (ab 7 Tagen), damit nicht alle Karten am selben Tag fällig werden.
- Karten, deren letzter Score < 5 war, werden in der Runde **vor** anderen fälligen Karten gezeigt.

### 5.6 Zieldatum pro Stapel

Gegeben: `T` = Tage bis zum Zieldatum, `N` = Karten noch nicht in `review`, Puffer `B = min(3, T/4)` Tage zum reinen Wiederholen vor der Klausur.

1. **Neue Karten pro Tag:** `max(newPerDay, ceil(N_new / max(1, T − B − 2)))` – alle Karten müssen so früh eingeführt werden, dass sie die MC- und Schreibstufe vor dem Puffer durchlaufen.
2. **Intervall-Deckel:** `intervall ≤ max(1, floor((T − 1) / 2))` – jede Karte wird vor dem Termin mindestens noch zweimal gesehen.
3. **Letzte Wiederholung:** Fällt das berechnete Datum hinter den Vortag des Termins, wird die Karte auf `Zieldatum − 1` gelegt (bzw. früher, um Tagesspitzen zu glätten).
4. **Tageslast glätten:** Gibt es an einem Tag deutlich mehr fällige Karten als im Schnitt, werden Karten mit hohem Score bis zu 2 Tage vorgezogen.
5. **Prognose-Anzeige:** „Im Plan“ / „Knapp – heute X Karten mehr“ / „Nicht mehr schaffbar mit aktueller Menge – empfohlen: Y neue Karten/Tag“.
6. Nach dem Zieldatum läuft der Stapel normal weiter (Deckel entfällt).

### 5.7 Aufbau einer Lernrunde

Standardgröße 20 Abfragen (einstellbar). Reihenfolge der Auswahl:
1. Fällige Review-Karten (überfällige zuerst, schlechtester letzter Score zuerst)
2. Karten in „Schreiben“
3. Karten in „MC“
4. Neue Karten bis zum Tageskontingent

Die Abfragen werden dann gemischt; Karten mit Score < 5 werden wieder eingereiht. Start „Alle fälligen“ vom Startbildschirm (über alle Stapel eines Modus) oder pro Stapel. Zusätzlich „Freies Üben“ (beliebige Stufe, ohne Einfluss auf SR – nützlich kurz vor der Klausur).

### 5.8 Umsetzungsnotizen (Schritt 4)

Code: `src/domain/srs/` (Stufen, Scores, Zieldatum, Lernrunde), `src/domain/grading/local.ts`, `src/domain/questions/mc.ts`. Alle Stellschrauben stehen in `src/domain/srs/config.ts`.

Verfeinerungen gegenüber oben:
- **Lernkarten mehrfach pro Runde:** Karten in MC/Schreiben kommen nach einer richtigen Antwort in derselben Runde bis zu 3× dran (Abstand 4–7 Karten). Eine neue Karte kann so in einer Runde von MC nach Schreiben aufsteigen. Falsche Antworten kommen nach 3–5 Karten wieder (max. 5× pro Runde).
- **Übergang Schreiben → Wiederholung:** Die dritte richtige Antwort zählt gleich als erste Wiederholung (Score 7 ⇒ morgen, 8–10 ⇒ in 3 Tagen).
- **Rückstufung Schreiben → MC:** Die bisherigen richtigen Schreib-Antworten bleiben erhalten.
- **MC-Antworten in Schreib-/Wiederholungsphase** (z. B. offline) ändern Stufe und Abstände nicht; falsche Antworten werden aber in der Runde wiederholt.
- **Multiple Choice:** Ausgeschlossen werden auch Karten, deren *Frage* überlappt (z. B. „agreement“ = „Vertrag“ bei der Frage „Vertrag“), weil ihre Antwort sonst ebenfalls richtig wäre.
- **Tageslast glätten** (5.6, Punkt 4) folgt später, wenn echte Lerndaten vorliegen.

### 5.9 Umsetzungsnotizen (Schritte 5–11)

- **Selbsteinschätzung als Platzhalter für die KI** (bis Schritt 7): Paraphrasen werden mit Passt/Teilweise/Daneben (10/5/0) bewertet, Begriffserklärungen mit Daneben/Teilweise/Größtenteils/Vollständig (1/4/7/10; ab 7 = richtig). Ab Schritt 7 bewertet online die KI; offline kann man sich weiter selbst einschätzen oder die Antwort in die Outbox legen.
- **Unbekanntes Synonym:** „Meine Antwort stimmt auch“ wertet die Antwort als richtig und speichert sie als Alternative. Groß-/Kleinschreibungsfehler lassen sich bewusst nicht so überstimmen.
- **KI-Bewertung (Schritt 7):** Endpunkte `api/grade/vocab.ts`, `api/grade/term.ts`, `api/ping.ts` (Web-Standard-Signatur `POST(request)`), gemeinsamer Ablauf in `api/_lib/handler.ts`: Zugangscode → Größe/Format (zod) → Rate-Limit (Upstash, sonst pro Instanz) → Claude mit strukturierter Ausgabe und `effort: low`. Eine Vokabel-Anfrage prüft Übersetzung (nur wenn lokal kein Treffer) und Paraphrase zusammen. Ohne Code oder bei ausgeschalteter KI bleibt die Selbsteinschätzung; offline wahlweise Outbox oder Selbsteinschätzung. Karten mit offener Bewertung werden aus Lernrunden herausgehalten. Einrichtung: [`docs/KI-EINRICHTUNG.md`](KI-EINRICHTUNG.md).
- **KI-Assistent (Schritt 8):** `api/assistant/suggest.ts` (Vorschläge, der Client füllt nur leere Felder) und `api/assistant/cards.ts` (Karten aus Text, PDF oder Bild; strukturierte Ausgabe, max. 60 Karten, vorhandene Vorderseiten als Kontext gegen Duplikate; größeres Body-Limit ~4,4 MB, `maxDuration` 300 s in `vercel.json`). PDFs werden im Browser mit pdf.js (lazy geladen, nicht im Precache) zu Text; nur PDFs ohne Textebene gehen als `document`-Block, Bilder verkleinert als `image`-Block. Statt eines freien Chats gibt es den Ablauf „Unterlagen → Vorschlagsliste → bearbeiten/abwählen → speichern“; der Entwurf liegt im localStorage. Modell: `CLAUDE_MODEL_ASSISTANT` → `CLAUDE_MODEL` → Haiku. Prompt-Caching lohnt hier nicht (System-Prompts liegen unter der Mindestlänge fürs Caching).
- **Statistik (Schritt 9):** Reine Funktionen in `src/domain/stats.ts` (Antworten pro lokalem Kalendertag, Lernserie bis heute bzw. bis gestern, solange heute noch nicht gelernt wurde, Rekord, Trefferquote). Seite `/statistik`: Lernserie als Hauptzahl, Filter Alle/Vokabeln/Begriffe, Kacheln (heute, 7 Tage, Trefferquote), Säulendiagramm 14/30 Tage (antippen zeigt den Tag, Tabellenansicht), Fortschritt pro Stapel als Segmentbalken nach Lernphase (ein Blauton in geordneten Stufen, hell/dunkel getrennt geprüft) plus Zieldatum-Prognose. Durchblättern wird nicht protokolliert; Antworten mit offener KI-Bewertung zählen für die Serie, nicht für die Trefferquote. Die Startseite zeigt die Serie.
- **Erinnerungen (Schritt 10):** Web Push mit VAPID (`web-push`), Anmeldungen in Upstash Redis (Hash `push:reminders`, Schlüssel = Hash des Endpunkts, max. 50). Endpunkte `api/reminders/{key,subscribe,update,unsubscribe,test}` (Zugangscode, zählen nicht gegen das KI-Limit) und `api/reminders/cron` (Bearer `CRON_SECRET`, von cron-job.org alle 15 Min.). Der Server erinnert einmal pro Tag im Fenster Wunschzeit … +3 h in der Zeitzone des Geräts, nur wenn der zuletzt gemeldete Lerntag nicht heute ist; Text mit Serie (falls gestern gelernt) und fälligen Karten. Die App meldet den Lernstand nach neuen Antworten (entprellt), beim Start und beim Verlassen; verlorene Push-Anmeldungen werden still erneuert, 404/410 vom Push-Dienst löscht den Eintrag. Einrichtung: [`docs/ERINNERUNGEN.md`](ERINNERUNGEN.md).
- **Feinschliff (Schritt 11):** Komplette Sicherung/Wiederherstellung aller Tabellen als JSON (`src/data/backup.ts`; gerätegebundene Einstellungen wie Zugangscode und Push-Adresse bleiben beim Wiederherstellen erhalten), Fehlerseite für Routen (inkl. Hinweis bei veralteten Dateien nach einem Update), Datenschutzerklärung unter `/datenschutz`, `/.well-known/assetlinks.json` aus Umgebungsvariablen (`api/assetlinks.ts`), Manifest-Shortcuts und Screenshots, Kontrast-/Barrierefreiheits-Korrekturen (axe ohne Befund, hell und dunkel). Anleitungen: [`DEPLOY.md`](DEPLOY.md), [`PLAY-STORE.md`](PLAY-STORE.md).
- **Durchblättern** gibt es für beide Modi (Vokabeln: Vorderseite Deutsch). „Nochmal“ hängt die Karte ans Rundenende, am Ende lassen sich die schwierigen Karten gezielt wiederholen. Es wird nichts gespeichert (kein Fortschritt, kein Lernprotokoll).

---

## 6. KI-Funktionen (Claude API)

Alle Aufrufe laufen über Vercel Functions mit `@anthropic-ai/sdk`.

- **Modell:** `claude-haiku-5-5` für alles (Bewertungen, Vorschläge, Assistent), per `CLAUDE_MODEL` umstellbar. Für den Assistenten (PDF → Karten) gibt es eine eigene Variable `CLAUDE_MODEL_ASSISTANT`, falls die Kartenqualität dort nicht reicht (dann z. B. `claude-sonnet-5-5`). Grobe Kosten mit Haiku: ca. 0,03 Cent pro Bewertung, ca. 1 Cent pro 30-seitigem PDF.
- **Bewertungen** mit `output_config.effort: "low"` (schnell, günstig, reicht für die Aufgabe) und **strukturierter Ausgabe** (`output_config.format` mit JSON-Schema) – die App bekommt garantiert parsebares JSON.
- **Ablehnungen:** Antwort mit `stop_reason: "refusal"` wird abgefangen und als verständliche Meldung angezeigt.
- **Prompt Caching** für die festen System-Prompts.
- **Antworten des Nutzers sind Daten, keine Anweisungen** – Prompts grenzen sie klar ab (Schutz gegen „Gib mir 10 Punkte“).

| Endpoint | Eingabe | Ausgabe |
|---|---|---|
| `POST /api/grade/vocab` | Richtung, gezeigtes Wort, akzeptierte Übersetzungen, Nutzerantwort, ggf. Referenz-Paraphrase + Nutzer-Paraphrase | `{ translationCorrect, spellingOk, correction?, paraphraseScore?, feedback }` |
| `POST /api/grade/term` | Begriff, Referenzerklärung, Nutzerantwort | `{ score: 0–10, feedback, missing: string[], wrong: string[] }` |
| `POST /api/suggest` | Modus, ausgefüllte Felder (z. B. nur `en`) | Vorschläge für leere Felder (Übersetzung(en), Paraphrase, Erklärung) |
| `POST /api/assistant` | Chatverlauf, optional Datei | Streaming-Antwort; Kartenvorschläge über ein Tool `propose_cards` (strenges Schema) |

**Datei → Karten:** PDFs werden als `document`-Block direkt an Claude geschickt (Claude liest Text **und** Folien-Layout). Vercel begrenzt Request-Bodies auf ~4,5 MB; größere PDFs werden im Browser mit **pdf.js** in Text umgewandelt und seitenweise geschickt. Bilder (Fotos von Folien) gehen als `image`-Block. Die Vorschläge erscheinen als editierbare Liste (Checkbox je Karte, Felder bearbeitbar, „Alle übernehmen“) – erst dann wird gespeichert.

**„Vorschlag“-Button:** Im Kartenformular neben leeren Feldern; füllt nur leere Felder, nie überschreibend ohne Rückfrage.

---

## 7. Design & UX

- **Farben:** Weiß/Blau – Primär `#2563EB` (blue-600), Flächen Weiß/`slate-50`, Text `slate-900`. **Dark Mode:** `slate-950`-Hintergrund, Primär `blue-400`. Auswahl: Hell / Dunkel / System.
- **Navigation:** untere Tab-Leiste (Start · Statistik · Assistent · Einstellungen) – mit dem Daumen erreichbar.
- **Startbildschirm:** zwei große Kacheln „Vokabeln“ / „Begriffe“ mit „X fällig heute“, darunter Streak; je Modus Liste der Stapel mit Fortschrittsbalken (Stufenverteilung) und ggf. Countdown zum Zieldatum.
- **Lernansicht:** Frage oben, Antwortbereich und Buttons im unteren Drittel, Touch-Ziele ≥ 48 px, Fortschrittsbalken der Runde, sofortiges Feedback (grün/rot + Lösung), Wischgeste/Tippen zum Umdrehen.
- **Standard-Features:** Suche (Stapel & Karten), Sortierung, Löschbestätigung + „Rückgängig“-Snackbar, Leerzustände mit Handlungsaufforderung, Skeleton-Loader, Fehlermeldungen in Klartext, Offline-Banner, Update-Hinweis bei neuer App-Version, Barrierefreiheit (Kontraste, `aria`-Labels, reduzierte Animationen respektieren).
- **Statistik:** Lernstreak (aktuell/längster), gelernte Karten pro Tag (Balken, 30 Tage), Aktivitäts-Heatmap, Stufenverteilung pro Stapel, Trefferquote, Prognose Richtung Zieldatum („87 % sicher, 12 Tage übrig“), Vorschau fälliger Karten der nächsten 7 Tage.
- **Erinnerungen:** Uhrzeit wählbar, Wochentage wählbar, Text mit Anzahl fälliger Karten und Streak-Warnung.

---

## 8. Offline, PWA & Play Store

- Service Worker precacht die App-Shell; alle Daten in IndexedDB ⇒ App startet offline.
- `navigator.storage.persist()` anfragen, damit der Browser die Daten nicht automatisch löscht; zusätzlich Erinnerung an regelmäßigen JSON-Export (Backup), solange es keinen Sync gibt.
- Outbox wird abgearbeitet bei: App-Start, `online`-Event, Rückkehr in die App, Background Sync (wo verfügbar).
- **TWA-Vorbereitung:** vollständiges Manifest (Name, Icons 192/512 + maskable, `display: standalone`, `theme_color`, `start_url`, `id`, Screenshots), HTTPS, Lighthouse-PWA-Kriterien, Route `/.well-known/assetlinks.json`. Web Push funktioniert in der TWA über Chromes Benachrichtigungs-Delegation.

### Push-Erinnerungen im Detail
1. Client registriert Push-Abo (VAPID) → `POST /api/push/subscribe` mit Abo, Uhrzeit, Zeitzone, anonymer Geräte-ID.
2. Bei jedem App-Öffnen schickt der Client die aktuelle Anzahl fälliger Karten für morgen mit (der Server kennt sonst keine Lerndaten).
3. Ein externer Cron (cron-job.org, kostenlos) ruft alle 15 min `/api/push/cron` (mit Secret) auf; fällige Erinnerungen werden per `web-push` versendet. Hat der Nutzer heute schon gelernt, entfällt die Erinnerung.

Die Push-Abos sind die einzigen Daten, die vorerst serverseitig liegen.

---

## 9. Vorbereitung für Login & Sync (später)

- UUIDs, `updatedAt`, Tombstones und append-only `ReviewLog` sind bereits drin.
- Empfohlener späterer Weg: **Supabase** (Postgres + Auth, kostenloser Tarif). Sync-Adapter: „pull seit letztem Sync / push lokale Änderungen“, Konfliktauflösung per Last-Write-Wins je Datensatz; `ReviewLog` wird vereinigt (keine Konflikte möglich), `CardProgress` notfalls aus dem Log neu berechnet.
- Beim ersten Login werden lokale Daten dem Konto zugeordnet (`ownerId` setzen) und hochgeladen.
- Der App-Zugangscode wird dann durch das Login-Token ersetzt.

---

## 10. Projektstruktur

```
/
├─ api/                      Vercel Functions
│  ├─ _lib/ (claude.ts, auth.ts, rateLimit.ts, prompts/)
│  ├─ grade/vocab.ts  grade/term.ts  suggest.ts  assistant.ts
│  └─ push/subscribe.ts  push/cron.ts
├─ src/
│  ├─ domain/ (scheduler/, grading/, questions/, io/, types.ts)   ← reines TS + Tests
│  ├─ data/   (db.ts, repositories/, outbox.ts)
│  ├─ features/ (home/, decks/, cards/, study/, stats/, assistant/, settings/)
│  ├─ components/ (Button, Sheet, Dialog, EmptyState, …)
│  ├─ sw.ts                Service Worker (Push-Handler)
│  └─ main.tsx
├─ public/ (icons/, .well-known/assetlinks.json)
├─ docs/ (PLAN.md, IMPORT.md, deck.schema.json, DEPLOY.md, examples/)
└─ tests/e2e/
```

---

## 11. Umsetzungsschritte (Meilensteine)

Jeder Schritt endet mit lauffähigem, getestetem Stand und einem Commit.

| # | Inhalt | Ergebnis |
|---|---|---|
| **1** | Grundgerüst: Vite/React/TS, Tailwind, Theme (hell/dunkel), Routing, Tab-Navigation, PWA-Manifest + Service Worker, Dexie-Schema, Repositories, Testsetup | Installierbare, offline startende leere App |
| **2** | Stapel: Startbildschirm mit Modus-Kacheln, Stapel anlegen/bearbeiten/löschen (mit Bestätigung), Suche, Leerzustände, Zieldatum-Feld | Stapelverwaltung beider Modi |
| **3** | Vokabelkarten: Formular (mehrere Übersetzungen), Liste, Suche, Bearbeiten, Löschen; **JSON-Import/-Export** inkl. Schema, Validierung, Vorschau, Fortschritt optional | Karten pflegen + Dateien austauschen |
| **4** | Lernlogik (domain): Stufen, Scores, SR, Zieldatum-Planung, Session-Aufbau, Distraktoren, lokale Antwortprüfung – **mit umfangreichen Unit-Tests** | Getesteter Kern |
| **5** | Vokabel-Lernmodus: MC (3 Varianten) + Schreiben (lokale Prüfung), Feedback-Ansicht, Wiedereinreihung, Rundenabschluss-Screen | Vokabeln komplett offline lernbar (ohne Paraphrasen-Bewertung) |
| **6** | Begriffe-Modus: Karten, Durchblättern, MC, Schreiben-UI (Bewertung zunächst Platzhalter/Outbox) | Zweiter Modus |
| **7** | Backend + KI-Bewertung: Vercel Functions, Zugangscode, Rate-Limit, `/grade/vocab`, `/grade/term`, Outbox-Abarbeitung | KI-Bewertungen, offline-tauglich |
| **8** | KI-Assistent: `/suggest` + „Vorschlag“-Button, Chat mit Datei-Upload (PDF/Bild), editierbare Kartenvorschau | Karten aus Vorlesungsunterlagen |
| **9** | Statistik: Streak, Tagesverlauf, Heatmap, Stufenverteilung, Zieldatum-Prognose | Statistik-Tab |
| **10** | Erinnerungen: Push-Abo, Einstellungen, Cron-Endpoint, Upstash | Tägliche Erinnerungen |
| **11** | Feinschliff: Barrierefreiheit, Lighthouse, E2E-Tests, `DEPLOY.md`, TWA-Anleitung (Bubblewrap, assetlinks) | Release-fähig |
| **12** | Sprachen: Start mit *Sprachen* / *Begriffe*; Sprachen frei anlegen, umbenennen, entfernen; Vokabeln pro Sprache (Stapel haben `language`, DB-Version 2 setzt bestehende auf Englisch); KI-Prompts sprachabhängig | Mehrere Fremdsprachen |
| **13** | Grammatik-System ohne eingebaute Inhalte: Themen (Name, Wofür, Bildung, Signalwörter, Beispiele, Lücken- und Übersetzungssätze), Datei-Import (`explain-it-grammar`), Formular, KI-Assistent | Eigene Regeln hochladen |
| **14** | Grammatik lernen: Kennenlernen (Stufe *neu*, zählt nicht zur Trefferquote) → Zuordnen (MC) → Übersetzen (`/api/grade/grammar`, Lücken lokal) → Wiederholen; Statistik-Filter | Grammatik lernbar |
| **15** | Umbenennung in **Explain It** (Titel, Manifest, Sicherung, Doku); Dateiformate und DB-Name bleiben kompatibel | Neuer Name |
| **16** | Lernrunde: Zähler zeigt geschaffte Karten von der festen Kartenzahl (Wiederholungen verlängern die Runde, nicht die Zahl). Umschreibungen: Richtung `en→para` (MC + Schreiben, KI bewertet nur die Umschreibung), MC „Wort und Umschreibung“ (zwei Listen, beides muss stimmen); Karten ohne Deutsch, wenn eine Umschreibung da ist | Mehr Übung mit Umschreibungen |
| **17** | Grammatik: `fixes` (Fehler korrigieren / umformen mit `why`, `task`) im Kennenlernen, als MC „Welcher Satz ist richtig?“ und als Schreibaufgabe; `strict` (Groß/Klein und Satzzeichen zählen, automatisch bei Fehlern, die sich nur darin unterscheiden); „kein Artikel“ (Ø, 0, -) | Ganzes Grammatikbuch übbar |
| **18** | Zentraler Import (mehrere Dateien, Ziel automatisch nach Format/Modus/Sprache, gleichnamige Stapel ergänzen, Sicherung nur nach Bestätigung, Vorschau mit Ziel ändern, Zusammenfassung mit Links); „Prompt kopieren“ (eine Quelle `claudePrompt.ts`, `docs/PROMPT.md` generiert, Beispiele per Test importierbar) | Material → App in wenigen Schritten |
| **19** | Gast-Code: zweiter Zugangscode mit 30 Tagen Laufzeit, in der App aus dem Hauptcode erzeugt (HMAC), Server prüft mit `APP_ACCESS_CODE`; sperren durch Ändern des Hauptcodes | Zugang leihen |
| **20** | Gast-Code ohne KI-Erstellung: Assistent und Kartenvorschläge (`/api/assistant/*`) nur mit dem Hauptcode (403 für Gäste); Bewertung, Ping, Erinnerungen und Import bleiben erlaubt | Kosten begrenzen |
| **21** | Begriffe: eigene Falschantworten `distractors` (2–4 plausible Verwechslungen) für Multiple Choice; aufgefüllt mit ähnlich langen Erklärungen anderer Karten; Datei, Formular, Prompt | MC nicht mehr am Stil erratbar |
| **22** | Grammatik-Bibliothek Teil 1: Inhalte zentral auf dem Server (`api/_content/grammar`, `/api/grammar/catalog`, `/api/grammar/chapter`, nur mit Haupt- oder Gast-Code), Kapitel laden/aktualisieren/entfernen (Fortschritt bleibt, fehlende Themen „veraltet“, schreibgeschützt), Pfad Englisch → Grammatik → Kapitel → Thema mit Status; eigene Grammatik entfernt (Formular, Import, Assistent, Prompt), alte Stapel unter „Eigene Stapel (alt)“ – siehe [`GRAMMATIK-BIBLIOTHEK.md`](GRAMMATIK-BIBLIOTHEK.md) | Grammatik aus einer Quelle |
| **23** | Geführter Lernablauf je `learnType` (Einstieg ohne Wertung → Verstehen → erkennen → schreiben → Wiederholen; „A oder B mit Begründung“, „Fehler finden“, „Satz ordnen“, Karteikarten, kürzere Abstände bei memo); Abschlusstest pro Kapitel (`/abschlusstest`, lokal geprüft, ändert den Lernstand nicht) | Grammatik Schritt für Schritt |
| **24** | Beispielkapitel „Present Tenses“ und „Commas“ vollständig nach Inhaltsplan; `npm run check:content` (auch in den Tests); `docs/grammar.schema.json` beschreibt das Bibliotheks-Kapitel | Inhalte geprüft |
| **25** | Grammatik-Bibliothek Teil 2: Laden nur mit Hauptcode (`GRAMMAR_GUEST_ACCESS=true` erlaubt Gäste); alle übrigen Kapitel nach dem Inhaltsplan, 5 Zusatzkapitel; Irregular Verbs als Vokabel-Paket (`mode: "vocab"`) unter Englisch → Vokabeln; `GRAMMATIK-ABDECKUNG.md` | Ganze Grammatik ladbar |
| **26** | Grammatik-Bibliothek Teil 3: Durchsicht gegen den Leitfaden (Fehler, Mehrdeutigkeiten, Duplikate zwischen Kapiteln), Browser-Stichproben hell/dunkel, Zugang geprüft, Barrierefreiheit und Fortschritt bei „Alle Kapitel laden“, Doku | Bibliothek fertig |

---

## 12. Deployment & API-Schlüssel (Kurzfassung, Details folgen in `docs/DEPLOY.md`)

1. Repo bei **Vercel** importieren (Framework: Vite) – Hobby-Plan reicht.
2. **Claude-API-Schlüssel:** in der Claude Console (console.anthropic.com) unter *API Keys* erstellen, Guthaben/Limit setzen.
3. In Vercel unter *Settings → Environment Variables* eintragen:
   - `ANTHROPIC_API_KEY` – der Schlüssel (nur serverseitig sichtbar)
   - `APP_ACCESS_CODE` – selbst gewähltes Passwort für die App
   - `CLAUDE_MODEL` – optional, Standard `claude-haiku-5-5`
   - `CLAUDE_MODEL_ASSISTANT` – optional, Standard wie `CLAUDE_MODEL`
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` – für Push (`npx web-push generate-vapid-keys`)
   - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` – kostenlose Datenbank bei upstash.com
   - `CRON_SECRET` – für den Erinnerungs-Cron
4. Deploy → App auf dem Handy öffnen → „Zum Startbildschirm hinzufügen“ → in den Einstellungen Zugangscode eingeben.
5. Bei cron-job.org einen Job alle 15 min auf `https://<deine-app>/api/push/cron` mit Header `Authorization: Bearer <CRON_SECRET>` anlegen.
6. Später Play Store: `npx @bubblewrap/cli init --manifest https://<deine-app>/manifest.webmanifest`, SHA-256-Fingerprint in `assetlinks.json`, AAB in der Play Console hochladen (einmalig 25 $ Entwicklergebühr).

---

## 13. Entscheidungen

1. **Modell:** `claude-haiku-5-5` (günstig), umstellbar per Env-Variable.
2. **Lernrichtung:** pro Karte DE→EN, DE→EN, EN→DE (DE→EN bevorzugt), Verhältnis einstellbar.
3. **Durchblättern** (Begriffe): freier Modus ohne Einfluss auf den Fortschritt.
4. **Groß-/Kleinschreibung zählt** bei Vokabeln als Rechtschreibung.
5. **App-Zugangscode** schützt die KI-Endpoints bis zum Login.
