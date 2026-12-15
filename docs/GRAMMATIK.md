# Grammatik in Explain It

Unter **Sprachen → (Sprache) → Grammatik** lernst du Grammatikthemen, z. B. Zeitformen. Die App bringt **keine Inhalte mit**. Du lädst deine eigenen Regeln als Datei hoch, oder du legst Themen von Hand an.

## So lernst du ein Thema

Jedes Thema durchläuft vier Stufen, wie die Karten bei Vokabeln:

| Stufe | Was passiert |
|---|---|
| **1. Kennenlernen** | Du siehst den Namen (z. B. „Simple Past“) und deckst auf: wofür, wie gebildet, Signalwörter, Beispielsätze. Mit „Verstanden – weiter“ geht es zur nächsten Stufe. Diese Stufe zählt nicht zur Trefferquote. |
| **2. Zuordnen** | Multiple Choice: Regel → Verwendung, Verwendung → Regel, Beispielsatz → Regel, Lückensatz → richtige Form. Nach 2× richtig in Folge geht es weiter. |
| **3. Übersetzen** | Ein deutscher Satz wird in die Fremdsprache übersetzt, mit der richtigen Zeitform bzw. Regel. Die **KI bewertet** die Übersetzung (0–10) und sagt, was falsch war. Ab und zu kommt stattdessen ein Lückensatz zum Eintippen (wird direkt geprüft). Nach 3× richtig geht es weiter. |
| **4. Wiederholen** | Spaced Repetition mit denselben Aufgaben, in wachsenden Abständen. |

Ohne Internet oder Zugangscode kannst du Übersetzungen später bewerten lassen oder dich selbst einschätzen.

Hat ein Thema keine Übungssätze, erklärst du in Stufe 3 und 4 die Regel in eigenen Worten. Die KI vergleicht deine Erklärung dann mit „Wofür“ und „Bildung“.

## Datei hochladen

1. **Sprachen → Englisch** (oder eine andere Sprache) **→ Grammatik**
2. Oben rechts auf das **Import-Symbol** tippen und die Datei auswählen.
3. In der Vorschau siehst du, wie viele Themen neu sind und welche fehlerhaft sind. Dann auf **Importieren** tippen.

Eine Beispieldatei kannst du direkt im Import-Fenster herunterladen. Sie liegt auch unter [`examples/grammatik-beispiel.json`](examples/grammatik-beispiel.json). Die formale Beschreibung steht in [`grammar.schema.json`](grammar.schema.json).

## Aufbau der Datei

```json
{
  "format": "explain-it-grammar",
  "version": 1,
  "deck": { "name": "Zeitformen", "language": "Englisch" },
  "topics": [
    {
      "name": "Simple Past",
      "use": "Abgeschlossene Handlungen in der Vergangenheit, oft mit Zeitangabe",
      "form": "Verb + -ed; unregelmäßige Verben: 2. Form (go → went). Verneinung/Frage mit did",
      "signalWords": ["yesterday", "last week", "ago", "in 2010"],
      "examples": [
        { "sentence": "I visited my aunt last weekend.", "translation": "Ich habe letztes Wochenende meine Tante besucht." }
      ],
      "gaps": [
        { "sentence": "She ___ to Paris two years ago.", "hint": "(go)", "answer": "went", "options": ["has gone", "goes", "was going"] }
      ],
      "translate": [
        { "de": "Wir haben gestern Fußball gespielt.", "answer": ["We played football yesterday.", "We played soccer yesterday."] }
      ]
    }
  ]
}
```

| Feld | Pflicht | Beschreibung |
|---|---|---|
| `format` | nein | `"explain-it-grammar"` |
| `deck.name` | ja | Name des Stapels, z. B. „Zeitformen“ |
| `deck.language` | nein | Sprache, z. B. „Englisch“. Fehlt sie, gilt die Sprache, in der du importierst. |
| `topics` | ja | Liste der Themen |
| `name` | ja | Name des Themas |
| `use` | ja | Wofür benutzt man es? (Deutsch) |
| `form` | ja | Wie wird es gebildet? |
| `signalWords` | nein | Signalwörter |
| `examples` | nein | Beispielsätze. Auch als Text `"Satz \| Übersetzung"` möglich. |
| `gaps` | nein | Lückensätze: `sentence` mit `___`, `answer` (Lösung, mehrere als Liste), `options` (falsche Auswahl für Multiple Choice), `hint` (z. B. Grundform) |
| `translate` | nein | Übersetzungssätze: `de` (deutscher Satz), `answer` (Musterlösung(en) in der Fremdsprache) |

Tipps:

- Je mehr `translate`- und `gaps`-Sätze, desto abwechslungsreicher die Übungen. Gut sind 3–6 pro Thema.
- `options` bei `gaps` sollten typische Verwechslungen sein, z. B. andere Zeitformen desselben Verbs.
- Die KI akzeptiert auch Übersetzungen, die von der Musterlösung abweichen, solange Regel und Bedeutung stimmen.
- Themen mit gleichem Namen erkennt die App beim erneuten Import als Duplikat. Du kannst sie überspringen oder aktualisieren.

## Datei von Claude erstellen lassen

Lade deine Grammatik-Unterlagen (PDF, Fotos, Notizen) in Claude hoch und nutze diesen Prompt:

```text
Erstelle aus den angehängten Unterlagen eine Grammatik-Lerndatei als JSON in genau diesem Format:

{
  "format": "explain-it-grammar",
  "version": 1,
  "deck": { "name": "<passender Name>", "language": "<Sprache auf Deutsch, z. B. Englisch>" },
  "topics": [
    {
      "name": "<Name der Regel/Zeitform>",
      "use": "<wofür man sie benutzt, auf Deutsch, 1–2 Sätze>",
      "form": "<wie sie gebildet wird, kurz>",
      "signalWords": ["<Signalwort>"],
      "examples": [{ "sentence": "<Beispielsatz>", "translation": "<deutsche Übersetzung>" }],
      "gaps": [{ "sentence": "<Satz mit ___>", "hint": "(<Grundform>)", "answer": "<richtige Form>", "options": ["<falsche Form>", "<falsche Form>", "<falsche Form>"] }],
      "translate": [{ "de": "<deutscher Satz>", "answer": ["<Übersetzung>", "<weitere korrekte Variante>"] }]
    }
  ]
}

Regeln:
- Ein Thema pro Regel bzw. Zeitform aus den Unterlagen. Halte dich an deren Inhalt und Begriffe.
- Pro Thema 2 Beispiele, 3–5 Lückensätze und 3–5 Übersetzungssätze.
- Die deutschen Sätze bei "translate" müssen eindeutig die Regel des Themas verlangen
  (z. B. durch Signalwörter), damit die richtige Zeitform klar ist.
- "options" sind typische Verwechslungen, nie die richtige Lösung.
- Gib nur das JSON aus, ohne weiteren Text.
```

## Themen von Hand anlegen

Im Grammatik-Stapel auf **+ Thema** tippen. Beispiele und Übungen schreibst du zeilenweise:

- Beispiele: `Satz | Übersetzung`
- Lückensätze: `Satz mit ___ | Lösung | falsche Auswahl; falsche Auswahl | Hinweis`
- Übersetzen: `Deutscher Satz | Übersetzung; weitere Übersetzung`

Alternativen trennst du mit `;`.

Auch der **KI-Assistent** kann Grammatikthemen aus einer PDF oder einem Foto vorschlagen. Wähle dort „Grammatik“.
