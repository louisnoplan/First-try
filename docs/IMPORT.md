# Karten importieren und exportieren (JSON)

Jeder Stapel lässt sich als JSON-Datei exportieren und wieder importieren – zum Sichern, um Karten auf ein anderes Gerät zu übertragen, oder um Karten extern erstellen zu lassen (z. B. von Claude aus Vorlesungsfolien).

- **Mehrere Dateien auf einmal (empfohlen):** Startseite oder *Einstellungen → Importieren* → **Dateien importieren**. Siehe unten.
- **Exportieren:** Stapel öffnen → `⋯` → *Exportieren (JSON)*. Optional mit Lernfortschritt.
- **Importieren als neuer Stapel:** *Sprachen → (Sprache) → Vokabeln* bzw. *Begriffe* öffnen → Import-Symbol oben rechts.
- **Grammatik:** lässt sich nicht importieren. Die englische Grammatik lädst du in der App unter *Englisch → Grammatik* – siehe [`GRAMMATIK.md`](GRAMMATIK.md). Ebenso die **Irregular Verbs**: kein Import nötig, sie kommen als fertiger Stapel unter *Englisch → Vokabeln* (automatisch geladen).
- **Importieren in einen bestehenden Stapel:** Stapel öffnen → `⋯` → *Karten importieren (JSON)*.

Vor dem Import zeigt die App eine Vorschau: wie viele Karten neu sind, welche es schon gibt (überspringen oder aktualisieren) und welche fehlerhaft sind. Fehlerhafte Karten werden übersprungen, der Rest wird importiert.

## Dateien importieren (zentral)

Unter **Dateien importieren** (Startseite oder *Einstellungen*) wählst du eine oder mehrere Dateien auf einmal. Die Art ist egal, die App sortiert jede Datei selbst ein:

| Datei | Ziel |
|---|---|
| `"karteikarten-deck"` / `"explain-it-deck"` mit `"mode": "vocab"` | *Sprachen → (deck.language) → Vokabeln* |
| `"mode": "terms"` | *Begriffe* |
| `"format": "explain-it-grammar"` oder `"mode": "grammar"` | wird abgelehnt (Grammatik kommt aus der Bibliothek) |
| Sicherung (`"karteikarten-backup"`) | wird nicht still eingespielt; du kannst sie einzeln **wiederherstellen** (ersetzt alle Daten) |

- Fehlt die Sprache in der App, wird sie angelegt. Fehlt `deck.language` in der Datei, nimmt die App Englisch an und zeigt einen Hinweis.
- Gibt es im selben Bereich schon einen Stapel mit gleichem Namen (Groß/Klein egal), kommen die Karten dort hinzu. Duplikate werden übersprungen, der Lernfortschritt bleibt. Sonst entsteht ein neuer Stapel.
- Mehrere Dateien mit gleichem Stapelnamen (z. B. `-teil1`, `-teil2`) landen im selben Stapel.
- In der Vorschau siehst du pro Datei das Ziel (z. B. „Englisch → Vokabeln → Business (neu)“), wie viele Einträge neu sind, übersprungen werden oder fehlerhaft sind. Du kannst Dateien abwählen und unter **Ziel ändern** Sprache, Stapel oder Namen anpassen.
- Danach führt eine Zusammenfassung mit Links zu den Stapeln.

Die Import-Knöpfe in den einzelnen Stapeln gibt es weiterhin (dort auch mit „Duplikate aktualisieren“).

Formale Beschreibung: [`deck.schema.json`](deck.schema.json) (JSON Schema, Draft 2020-12) · Beispiele: [`examples/`](examples/)

---

## Aufbau

```json
{
  "format": "karteikarten-deck",
  "version": 1,
  "deck": { "name": "Name des Stapels", "mode": "vocab" },
  "cards": [ … ]
}
```

| Feld | Pflicht | Beschreibung |
|---|---|---|
| `format` | ja | `"karteikarten-deck"` (auch `"explain-it-deck"` wird akzeptiert) |
| `version` | ja | immer `1` |
| `deck.name` | ja | Name des Stapels (max. 100 Zeichen) |
| `deck.mode` | ja | `"vocab"` = Vokabeln (Fremdsprache–Deutsch), `"terms"` = Begriffe mit Erklärung |
| `deck.language` | nein | nur bei Vokabeln: Sprache, z. B. `"Französisch"`. Fehlt sie, gilt die Sprache, in die du importierst (sonst Englisch). |
| `deck.description` | nein | Beschreibung |
| `deck.targetDate` | nein | Zieldatum, z. B. Klausurtermin, Format `JJJJ-MM-TT` |
| `deck.newPerDay` | nein | neue Karten pro Tag (1–200, Standard 15) |
| `cards` | ja | Liste der Karten (siehe unten) |

### Vokabel-Karten (`"mode": "vocab"`)

| Feld | Pflicht | Beschreibung |
|---|---|---|
| `en` | ja | Wort in der Fremdsprache (heißt aus Kompatibilitätsgründen immer `en`, auch bei Französisch usw.) |
| `de` | ja* | Deutsche Übersetzung. *Darf fehlen, wenn `enParaphrase` gesetzt ist – dann wird nur „Wort → Umschreibung“ abgefragt. |
| `enParaphrase` | nein | Umschreibung in der Fremdsprache – wird abgefragt: Wort → Umschreibung (Auswahl und Schreiben), Deutsch → Wort + Umschreibung (beides anklicken bzw. beides schreiben) |
| `deParaphrase` | nein | Deutsche Paraphrase – wird vorerst nicht abgefragt |

**Nur Wort und Umschreibung (ohne Deutsch):**

```json
{ "en": "gist", "enParaphrase": "the main point or general meaning of something" }
```

**Mehrere richtige Antworten:** `en` und `de` dürfen ein String oder eine Liste sein. Der erste Eintrag ist die Hauptform (wird angezeigt), alle weiteren werden beim Abfragen ebenfalls als richtig akzeptiert:

```json
{ "en": "contract", "de": ["Vertrag", "Kontrakt"] }
{ "en": "deadline", "de": "Frist; Abgabetermin" }
```

Innerhalb eines Strings trennt `;` Alternativen. **Groß-/Kleinschreibung zählt beim Abfragen** – also deutsche Substantive großschreiben, englische Wörter klein (außer Eigennamen, Wochentage usw.). Verben am besten mit `to`: `"to negotiate"`.

### Begriffe-Karten (`"mode": "terms"`)

| Feld | Pflicht | Beschreibung |
|---|---|---|
| `term` | ja | Begriff (Deutsch oder Englisch) |
| `explanation` | ja | Erklärung (meist Deutsch) |
| `aliases` | nein | Synonyme oder Abkürzungen, String oder Liste |
| `distractors` | nein | 2–4 falsche, aber plausible Erklärungen für Multiple Choice (typische Verwechslungen, ähnlich lang wie `explanation`). Liste oder String mit „;“. Fehlen sie, nimmt die App Erklärungen anderer Karten – bevorzugt ähnlich lange. |

### Für alle Karten optional

| Feld | Beschreibung |
|---|---|
| `tags` | Schlagwörter (String oder Liste) |
| `note` | Notiz |
| `id` | Wird beim Export gesetzt. Beim Import in einen bestehenden Stapel werden Karten mit gleicher ID erkannt. |
| `progress` | Lernfortschritt, nur bei Export mit Fortschritt. Wird beim Import auf Wunsch übernommen. |

**Toleranz:** Optionale Felder dürfen fehlen, `null` oder `""` sein. Unbekannte Felder werden ignoriert. Leerzeichen am Anfang/Ende werden entfernt, doppelte Alternativen zusammengefasst.

**Duplikate:** Eine Karte gilt als schon vorhanden, wenn ihre `id` übereinstimmt oder – bei Vokabeln – das erste englische *und* das erste deutsche Wort gleich sind bzw. – bei Begriffen – der Begriff gleich ist (jeweils ohne Groß-/Kleinschreibung).

---

## Karten von Claude erstellen lassen

Am einfachsten geht das mit **„Prompt kopieren“** in der App (unter *Assistent* oder *Dateien importieren*):

1. Fremdsprache wählen, auf **Prompt kopieren** tippen.
2. In einem normalen Claude-Chat einfügen und dein Material anhängen (PDF, Fotos, Notizen).
3. Claude listet zuerst die geplanten Dateien auf (Vokabeln, Begriffe; Grammatik überspringt er) und schreibt dann **eine Datei pro Antwort**. Mit „weiter“ kommt die nächste.
4. Die Dateien speichern und in der App unter **Dateien importieren** alle auf einmal auswählen.

Der Prompt enthält beide Formate mit Beispielen und Regeln. Den vollständigen Text (Fassung für Englisch) findest du in [`PROMPT.md`](PROMPT.md). Er wird aus dem App-Code erzeugt und ist deshalb immer aktuell.
