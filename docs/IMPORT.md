# Karten importieren und exportieren (JSON)

Jeder Stapel lässt sich als JSON-Datei exportieren und wieder importieren – zum Sichern, um Karten auf ein anderes Gerät zu übertragen, oder um Karten extern erstellen zu lassen (z. B. von Claude aus Vorlesungsfolien).

- **Exportieren:** Stapel öffnen → `⋯` → *Exportieren (JSON)*. Optional mit Lernfortschritt.
- **Importieren als neuer Stapel:** *Sprachen → (Sprache) → Vokabeln* bzw. *Begriffe* öffnen → Import-Symbol oben rechts.
- **Grammatik:** eigenes Format mit Themen statt Karten – siehe [`GRAMMATIK.md`](GRAMMATIK.md).
- **Importieren in einen bestehenden Stapel:** Stapel öffnen → `⋯` → *Karten importieren (JSON)*.

Vor dem Import zeigt die App eine Vorschau: wie viele Karten neu sind, welche es schon gibt (überspringen oder aktualisieren) und welche fehlerhaft sind. Fehlerhafte Karten werden übersprungen, der Rest wird importiert.

Formale Beschreibung: [`deck.schema.json`](deck.schema.json), für Grammatik [`grammar.schema.json`](grammar.schema.json) (JSON Schema, Draft 2020-12) · Beispiele: [`examples/`](examples/)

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

Lade die PDF / Folien in Claude hoch und verwende diesen Prompt. Die erzeugte Datei kannst du direkt importieren.

### Vokabeln

```text
Erstelle aus dem angehängten Dokument Vokabel-Karteikarten (Englisch–Deutsch;
bei einer anderen Sprache "language" anpassen und "en" ist dann das Wort in dieser Sprache)
als JSON-Datei in genau diesem Format:

{
  "format": "karteikarten-deck",
  "version": 1,
  "deck": { "name": "<passender Name>", "mode": "vocab", "language": "Englisch" },
  "cards": [
    { "en": "contract", "de": ["Vertrag", "Kontrakt"], "enParaphrase": "a legally binding agreement between two or more parties" }
  ]
}

Regeln:
- "en": englisches Wort bzw. Ausdruck; Verben mit "to" (z. B. "to negotiate").
- "de": deutsche Übersetzung; mehrere gängige Übersetzungen als Liste, die üblichste zuerst.
- Korrekte Groß-/Kleinschreibung (deutsche Substantive groß, englische Wörter klein).
- "enParaphrase": kurze englische Erklärung in eigenen Worten (max. ca. 15 Wörter),
  nur wenn sie beim Lernen hilft – sonst weglassen.
- Keine Duplikate. Nur relevante Fachvokabeln, keine Allerweltswörter.
- Gib nur das JSON aus, ohne weiteren Text.
```

### Begriffe

```text
Erstelle aus dem angehängten Dokument Karteikarten zu den wichtigsten Fachbegriffen
als JSON-Datei in genau diesem Format:

{
  "format": "karteikarten-deck",
  "version": 1,
  "deck": { "name": "<passender Name>", "mode": "terms", "targetDate": "<Klausurdatum JJJJ-MM-TT oder weglassen>" },
  "cards": [
    { "term": "Kapitalwert (NPV)", "explanation": "Summe aller auf heute abgezinsten Zahlungen einer Investition …", "aliases": ["NPV"] }
  ]
}

Regeln:
- "term": der Begriff so, wie er in der Vorlesung verwendet wird.
- "explanation": präzise Erklärung auf Deutsch in 1–3 Sätzen, die in einer Klausur
  volle Punkte bringen würde; Formeln in Textform.
- "aliases": Abkürzungen oder Synonyme, falls vorhanden – sonst weglassen.
- Keine Duplikate. Gib nur das JSON aus, ohne weiteren Text.
```
