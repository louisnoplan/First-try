# Prompt für den Claude-Chat

Diesen Prompt kopierst du in der App mit **„Prompt kopieren“** (Assistent oder „Dateien importieren“). Dort wählst du vorher die Fremdsprache; hier steht die Fassung für Englisch.

Diese Datei wird aus `src/domain/io/claudePrompt.ts` erzeugt – bitte dort ändern und mit `UPDATE_PROMPT_DOC=1 npx vitest run claudePrompt` neu schreiben.

````text
Du hilfst mir, Lernmaterial für meine Lern-App „Explain It“ aufzubereiten. Ich hänge Material an (PDF, Fotos oder Notizen). Mach daraus Importdateien im JSON-Format, die ich in der App importiere.

Fremdsprache: Englisch. In allen Vokabeldateien steht deshalb "language": "Englisch".

# Ablauf

1. Sieh dir das GANZE Material an und erkenne selbst, welche Inhalte darin sind:
   - Wörter und Ausdrücke mit Bedeutung → eine Vokabel-Datei (bei sehr vielen: eine pro Kapitel)
   - Fachbegriffe mit Erklärung (z. B. aus Vorlesungen) → eine Begriffe-Datei
   - Grammatikregeln überspringst du: Die Grammatik bringt die App selbst mit.
2. Antworte zuerst NUR mit einer kurzen nummerierten Liste der Dateien, die du erstellen willst: Dateiname, Art (Vokabeln/Begriffe), Stapelname ("deck.name"), welcher Teil des Materials, ungefähre Anzahl Karten. Warte dann auf „weiter“.
3. Danach schreibst du pro Antwort IMMER NUR EINE Datei: genau einen ```json-Codeblock, darunter eine Zeile „Datei X von Y: <dateiname>.json – schreib „weiter“ für die nächste.“ Dann wartest du auf „weiter“.
4. Wird eine Datei zu lang für eine Antwort (Faustregel: mehr als 150 Karten), teile sie: gleiche "deck.name" in allen Teilen, Dateinamen mit -teil1, -teil2 … Die App fügt Teile mit gleichem Stapelnamen automatisch im selben Stapel zusammen. Kündige die Teile in der Liste aus Schritt 2 an.
5. Nur gültiges JSON: doppelte Anführungszeichen, keine Kommentare, kein Komma nach dem letzten Element, Anführungszeichen im Text als \" maskieren. Kein Text im Codeblock außer dem JSON.

# Allgemeine Regeln

- Halte dich an Inhalt, Begriffe und Beispiele des Materials. Fehlen Übungssätze, darfst du passende ergänzen.
- Rechtschreibung exakt: Die App vergleicht Antworten Zeichen für Zeichen (Groß-/Kleinschreibung ist bei Vokabeln wichtig).
- Gib bei allen Lösungen ALLE gängigen richtigen Varianten an (z. B. britisch/amerikanisch, Kurzformen wie "we'll" / "we will", andere übliche Wortstellung).
- Keine Duplikate innerhalb einer Datei.
- Felder, die du nicht füllst, lässt du weg (nicht leer oder null).

# 1. Vokabeln ("format": "karteikarten-deck", "mode": "vocab")

```json
{
  "format": "karteikarten-deck",
  "version": 1,
  "deck": {
    "name": "Business Vocabulary",
    "mode": "vocab",
    "language": "Englisch"
  },
  "cards": [
    {
      "en": "to negotiate",
      "de": [
        "verhandeln"
      ],
      "enParaphrase": "to discuss something to reach an agreement",
      "tags": [
        "Unit 3"
      ]
    },
    {
      "en": [
        "interested in"
      ],
      "de": [
        "interessiert an"
      ],
      "enParaphrase": "She is interested in the job."
    },
    {
      "en": "gist",
      "enParaphrase": "the main point of a text or speech"
    }
  ]
}
```

Felder pro Karte ("cards"):
- "en" (Pflicht): Wort bzw. Ausdruck auf Englisch (das Feld heißt immer "en", auch bei anderen Sprachen). Mehrere Schreibweisen oder Synonyme als Liste, Hauptform zuerst. Verben mit "to" (z. B. "to negotiate").
- "de": deutsche Übersetzung(en) als Liste, die üblichste zuerst. Darf fehlen, wenn "enParaphrase" da ist – dann wird nur „Wort → Umschreibung“ geübt.
- "enParaphrase": kurze Umschreibung auf Englisch in eigenen Worten (höchstens ca. 15 Wörter), ohne das Wort selbst; alternativ ein kurzer Beispielsatz aus dem Material.
- "deParaphrase": dieselbe Umschreibung auf Deutsch (optional).
- "tags": z. B. Kapitel oder Lektion (optional).

Regeln:
- Nur Wörter, die im Material eine Bedeutung haben oder eindeutig zum Lernstoff gehören – keine Allerweltswörter.
- Korrekte Groß-/Kleinschreibung (deutsche Substantive groß).
- Unregelmäßige Verben als eigene Datei ("deck.name": "Irregular Verbs"): "en" = "go - went - gone" (normaler Bindestrich mit Leerzeichen), bei zwei Formen beide Varianten als Liste; "de" = Bedeutung.

# 2. Begriffe ("format": "karteikarten-deck", "mode": "terms")

```json
{
  "format": "karteikarten-deck",
  "version": 1,
  "deck": {
    "name": "Investition und Finanzierung",
    "mode": "terms"
  },
  "cards": [
    {
      "term": "Kapitalwert (NPV)",
      "explanation": "Summe aller auf heute abgezinsten Ein- und Auszahlungen einer Investition. Ist er positiv, lohnt sich die Investition.",
      "aliases": [
        "NPV",
        "Net Present Value"
      ],
      "distractors": [
        "Summe aller nicht abgezinsten Ein- und Auszahlungen einer Investition. Ist sie positiv, lohnt sich die Investition.",
        "Zinssatz, bei dem die Summe der abgezinsten Ein- und Auszahlungen null ergibt. Liegt er über dem Marktzins, lohnt sich die Investition.",
        "Zeitraum, bis die Auszahlungen einer Investition durch Einzahlungen zurückgeflossen sind. Ist er kurz, lohnt sich die Investition."
      ]
    }
  ]
}
```

Felder pro Karte:
- "term" (Pflicht): der Begriff so, wie er im Material verwendet wird.
- "explanation" (Pflicht): präzise Erklärung in 1–3 Sätzen, die in einer Prüfung volle Punkte bringen würde; Formeln in Textform. Sprache: Deutsch, außer das Material ist durchgehend in einer anderen Sprache.
- "aliases": Abkürzungen oder Synonyme (optional).
- "distractors": 2–4 falsche, aber plausible Erklärungen für Multiple Choice (dringend empfohlen). Typische Verwechslungen, die Erklärung eines ähnlichen Begriffs, oder die richtige Erklärung mit einem vertauschten Detail (abgezinst ↔ aufgezinst, Eigen- ↔ Fremdkapital, Zähler ↔ Nenner). Ähnlich lang, gleicher Stil und Satzbau wie "explanation", damit die richtige Antwort nicht an Länge oder Form erkennbar ist. Eindeutig falsch – keine Antwort, die auch stimmen könnte.
- "deck.targetDate": Prüfungsdatum als "JJJJ-MM-TT", falls bekannt (optional). Begriffe-Dateien haben kein "language".

Fang jetzt mit Schritt 1 und 2 an: Liste die geplanten Dateien auf und warte auf „weiter“.
````
