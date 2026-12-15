# Grammatik in Explain It

Unter **Sprachen → (Sprache) → Grammatik** lernst du Grammatikthemen, z. B. Zeitformen. Die App bringt **keine Inhalte mit**. Du lädst deine eigenen Regeln als Datei hoch, oder du legst Themen von Hand an.

## So lernst du ein Thema

Jedes Thema durchläuft vier Stufen, wie die Karten bei Vokabeln:

| Stufe | Was passiert |
|---|---|
| **1. Kennenlernen** | Du siehst den Namen (z. B. „Simple Past“) und deckst auf: wofür, wie gebildet, Signalwörter, Beispielsätze, typische Fehler und Merksatz (`note`). Mit „Verstanden – weiter“ geht es zur nächsten Stufe. Diese Stufe zählt nicht zur Trefferquote. |
| **2. Zuordnen** | Multiple Choice: Regel → Verwendung, Verwendung → Regel, Beispielsatz → Regel, Lückensatz → richtige Form, „Welcher Satz ist richtig?“ (aus `fixes`, danach siehst du das „Warum“). Nach 2× richtig in Folge geht es weiter. |
| **3. Übersetzen** | Ein deutscher Satz wird in die Fremdsprache übersetzt, mit der richtigen Zeitform bzw. Regel. Die **KI bewertet** die Übersetzung (0–10) und sagt, was falsch war. Ab und zu kommt stattdessen ein Lückensatz zum Eintippen oder ein falscher Satz zum Korrigieren bzw. Umformen (beides wird direkt geprüft). Nach 3× richtig geht es weiter. |
| **4. Wiederholen** | Spaced Repetition mit denselben Aufgaben, in wachsenden Abständen. |

Ohne Internet oder Zugangscode kannst du Übersetzungen später bewerten lassen oder dich selbst einschätzen.

Hat ein Thema keine Übungssätze, erklärst du in Stufe 3 und 4 die Regel in eigenen Worten. Die KI vergleicht deine Erklärung dann mit „Wofür“ und „Bildung“.

## Datei hochladen

1. **Sprachen → Englisch** (oder eine andere Sprache) **→ Grammatik**
2. Oben rechts auf das **Import-Symbol** tippen und die Datei auswählen.
3. In der Vorschau siehst du, wie viele Themen neu sind und welche fehlerhaft sind. Dann auf **Importieren** tippen.

Jede Datei wird ein eigener Stapel. Für ein Lehrbuch lädst du am besten **pro Kapitel eine Datei** hoch (z. B. „Present Tenses“, „Conditionals“, „Commas“).

**Zu einem bestehenden Stapel hinzufügen:** Im Import-Fenster „In bestehenden Stapel“ wählen. Themen mit gleichem Namen erkennt die App als Duplikat. Du kannst sie überspringen oder aktualisieren. Beim Aktualisieren wird der Inhalt ersetzt, der Lernfortschritt bleibt erhalten. Ein Thema muss dafür vollständig in der Datei stehen, also mit allen Übungen.

Beispieldateien kannst du direkt im Import-Fenster herunterladen: [`examples/grammatik-beispiel.json`](examples/grammatik-beispiel.json) (Zeitformen) und [`examples/grammatik-streng-beispiel.json`](examples/grammatik-streng-beispiel.json) (Kommas mit strenger Prüfung, kein Artikel). Die formale Beschreibung steht in [`grammar.schema.json`](grammar.schema.json).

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
      ],
      "fixes": [
        { "wrong": "I have seen her yesterday.", "correct": "I saw her yesterday.", "why": "finished time → past simple" },
        { "wrong": "Dan made coffee.", "correct": "Did Dan make coffee?", "task": "Make it a question" }
      ],
      "tags": ["Chapter 7"],
      "note": "Finished time in the past → past simple."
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
| `use` | ja | Wofür benutzt man es? (Deutsch oder in der Fremdsprache) |
| `form` | ja | Wie wird es gebildet? |
| `signalWords` | nein | Signalwörter |
| `examples` | nein | Beispielsätze. Auch als Text `"Satz \| Übersetzung"` möglich. |
| `gaps` | nein | Lückensätze: `sentence` mit `___`, `answer` (Lösung, mehrere als Liste), `options` (falsche Auswahl für Multiple Choice), `hint` (z. B. Grundform) |
| `translate` | nein | Übersetzungssätze: `de` (deutscher Satz), `answer` (Musterlösung(en) in der Fremdsprache) |
| `fixes` | nein | Fehler korrigieren bzw. umformen: `wrong` (falscher Satz bzw. Ausgangssatz), `correct` (richtige Fassung(en), als Liste), `why` (Begründung, wird danach gezeigt), `task` (optional: Anweisung wie „Rewrite with a possessive“ oder „Make it a question“) |
| `strict` | nein | `true` = strenge Prüfung: Groß-/Kleinschreibung und Satzzeichen zählen. Für Kommas, Großschreibung, Zahlen und Daten. |
| `tags` | nein | Schlagwörter, z. B. das Kapitel |
| `note` | nein | Merksatz, wird beim Kennenlernen und unter „Regel ansehen“ gezeigt |

**So wird geprüft (Lücken, Fehlersätze, exakte Übersetzungen):**

- Normal sind Groß-/Kleinschreibung und Satzzeichen egal.
- Mit `strict: true` zählen sie. Gleich behandelt werden nur gerade und typografische Apostrophe bzw. Anführungszeichen (’ und '), mehrfache Leerzeichen und ein fehlender Punkt am Satzende.
- Unterscheiden sich der falsche und der richtige Satz (bzw. Lösung und Auswahl) **nur** in Satzzeichen oder Groß/Klein, prüft die App automatisch streng.
- **Kein Artikel:** Als Lösung `"Ø"` eintragen. Beim Tippen gelten „Ø“, „0“, „-“ und „no article“.
- Bei Fehlersätzen ist das Eingabefeld mit dem falschen Satz vorbelegt. Ist deine Fassung auch richtig, aber nicht hinterlegt, tippst du auf „Meine Antwort stimmt auch“.

Tipps:

- Je mehr `translate`-, `gaps`- und `fixes`-Sätze, desto abwechslungsreicher die Übungen. Gut sind 3–6 pro Thema.
- `options` bei `gaps` sollten typische Verwechslungen sein, z. B. andere Zeitformen desselben Verbs.
- Die KI akzeptiert auch Übersetzungen, die von der Musterlösung abweichen, solange Regel und Bedeutung stimmen.
- Bei `fixes` alle gängigen richtigen Fassungen angeben (z. B. BrE und AmE), weil der ganze Satz verglichen wird.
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
      "translate": [{ "de": "<deutscher Satz>", "answer": ["<Übersetzung>", "<weitere korrekte Variante>"] }],
      "fixes": [{ "wrong": "<typischer falscher Satz>", "correct": ["<richtige Fassung>"], "why": "<kurze Begründung>" }]
    }
  ]
}

Regeln:
- Ein Thema pro Regel bzw. Zeitform aus den Unterlagen. Halte dich an deren Inhalt und Begriffe.
- Pro Thema 2 Beispiele, 3–5 Lückensätze, 3–5 Übersetzungssätze und 2–5 typische Fehler.
- Geht es um Kommas, Großschreibung oder Zahlen, setze beim Thema "strict": true.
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
- Fehler korrigieren: `Falscher Satz | Richtiger Satz; weitere Fassung | Warum | Aufgabe`

Mit dem Schalter **Streng prüfen** zählen Groß-/Kleinschreibung und Satzzeichen. Fehlersätze, deren Lösung selbst ein „;“ enthält, legst du am besten per Datei an.

Alternativen trennst du mit `;`.

Auch der **KI-Assistent** kann Grammatikthemen aus einer PDF oder einem Foto vorschlagen. Wähle dort „Grammatik“.
