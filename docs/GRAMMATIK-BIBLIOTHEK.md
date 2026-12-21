# Grammatik-Bibliothek

Die englische Grammatik liegt zentral auf dem Server. In der App lädt man sie kapitelweise herunter und lernt sie offline. Eigene Grammatik anlegen oder importieren gibt es nicht mehr; Vokabeln und Begriffe bleiben wie bisher.

Grundlage der Inhalte ist der eigene Kurs-Guide „English Grammar – Complete Study Guide“ (PDF). Die PDF kommt nie ins Repository.

Der Auftrag ist in drei Teile gegliedert:

| Teil | Inhalt | Stand |
|---|---|---|
| 1 | Technik (Server, Laden/Speichern, Oberfläche, eigene Grammatik entfernen, geführter Lernablauf) und 2 Beispielkapitel: „Present Tenses“, „Commas“ | umgesetzt |
| 2 | Zugang nur mit Hauptcode; alle übrigen Kapitel nach dem Inhaltsplan unten, Irregular Verbs als Vokabelstapel | umgesetzt |
| 3 | Abschluss (Durchsicht, Feinschliff, Doku) | umgesetzt |

## Ziel

1. Die englische Grammatik liegt zentral auf dem Server. In der App lädt man Kapitel als Pakete herunter.
2. Laden darf der Hauptcode; Gast-Codes nur mit `GRAMMAR_GUEST_ACCESS=true` (Teil 2, vorher: beide). Ohne oder mit falschem Code gibt es nichts.
3. Eigene Grammatik hinzufügen fällt weg. Selbst anlegen und importieren geht nur noch bei Vokabeln und Begriffen.
4. Jedes Thema hat einen geführten Lernablauf passend zu seiner Art.

## Arbeitsweise

- Bestehende Muster nutzen (Repositories, `jsonEndpoint`, `dispatch`, Zod, UI-Bausteine). App-Texte Deutsch, mobile first, hell/dunkel.
- Ein Commit pro Phase; nach jeder Phase laufen `npm test` und `npm run build`.
- Das Repository ist bewusst öffentlich (Entscheidung des Eigentümers). Die Code-Sperre soll nur verhindern, dass Leute mit der App ohne gültigen Code an die Grammatik kommen.

## Technik (Teil 1)

### Server

- Inhalte als JSON unter `api/_content/grammar/`: `catalog.json` plus eine Datei pro Kapitel. Nie in `public/`, im Client-Bundle oder im Service-Worker-Precache.
- `api/grammar/[name].ts` mit `dispatch` (Vercel-Limit 12 Functions):
  - `GET /api/grammar/catalog` – Kapitel mit `id`, `title`, `order`, `section` (`course` | `extra`), `mode`, Themenzahl, `version`
  - `GET /api/grammar/chapter?id=…` – ein ganzes Kapitel
- `checkLibraryAccess` (`api/_lib/grammarAccess.ts`, einzige Stelle für die Regel): Hauptcode bekommt Daten; Gast-Code 403 „Die Grammatik-Bibliothek ist nur mit dem Hauptcode verfügbar.“, außer `GRAMMAR_GUEST_ACCESS=true`; kein/falscher/abgelaufener Code 401. Ein späteres Bezahlmodell würde hier andocken. Kein `ANTHROPIC_API_KEY` nötig.
- Die Kapitel-id wird nur im Katalog nachgeschlagen, nie als Dateipfad benutzt. Unbekannt → 404.
- Die Function liest die JSON-Dateien zur Laufzeit; Vercel bündelt sie über `includeFiles` in `vercel.json` mit.
- Neues Kapitel: Datei anlegen und in `catalog.json` eintragen (kein Code nötig), `version` erhöhen bei Änderungen. `npm run check:content` prüft alles.

### Laden und Speichern

- Jedes Kapitel ist intern ein Grammatik-Stapel mit `libraryId` und `libraryVersion`; jedes Thema hat eine feste `libraryTopicId`.
- Laden pro Kapitel und „Alle Kapitel laden“; jedes Kapitel wird in einer eigenen Transaktion gespeichert, fertige Kapitel bleiben bei Abbruch erhalten.
- Neuere Server-Version → „Aktualisieren“. Fortschritt bleibt über `libraryTopicId` erhalten.
- Fällt ein Thema weg, wird es als „veraltet“ (`obsolete`) markiert und behalten, bis man es löscht.
- Bibliotheks-Themen sind schreibgeschützt und nicht exportierbar. Sicherungen enthalten sie (damit die Wiederherstellung offline geht).

### Vokabel-Pakete (Teil 2)

- Katalog-Einträge mit `mode: "vocab"` sind Vokabel-Pakete (bisher: **Irregular Verbs**, Anhang A). Datei-Format `explain-it-vocab-library`: `{ format, id, version, title, language: "Englisch", cards: [{ id, en: [...], de: [...], note? }] }`. `en[0]` ist die Hauptform („go - went - gone“), weitere Einträge gelten ebenfalls (z. B. „burn - burned - burned“).
- Gleicher Server-Endpunkt und damit dieselbe Zugangsregel wie die Grammatik (`checkLibraryAccess`).
- In der App: Englisch → Vokabeln → „Aus der Bibliothek“ → Laden / Aktualisieren. Es entsteht ein normaler Vokabel-Stapel mit `libraryId`; jede Karte hat eine feste `libraryCardId`. Update behält den Lernstand, weggefallene Karten werden „veraltet“ und nicht mehr neu eingeführt.
- Schreibgeschützt: keine neuen Karten, kein Bearbeiten, kein Import, kein Export; Karten lassen sich nur ansehen. Den ganzen Stapel kann man löschen und neu laden.
- Code: `installVocabChapter` und `downloadChapter` in `src/data/library.ts`, `VocabLibrarySection`, `LibraryCardSheet`.

### Oberfläche

Englisch → Grammatik → Kapitel → Thema.

- Status eines Themas: **neu** = nicht begonnen; **in Arbeit** = Stufe mc/write oder review mit weniger als 2 erfolgreichen Wiederholungen; **sicher** = review mit mindestens 2 erfolgreichen Wiederholungen.

### Geführter Lernablauf

Seit Auftrag D läuft jedes Thema mit `learnType` als **Lektion in kleinen Schritten** (`src/domain/grammar/lesson.ts`, Oberfläche `src/features/study/lesson/`):

- **Lektion:** Worum geht's (`intro`) → Bildung (`build`) → Erklärung (`steps`, 2–4 Karten) → Beispiele (`contrast` + 2 Beispiele) → Auswahl (5 MC, Varianten passend zum `learnType`) → 2 eigene Sätze → Abschluss (`summary`, 3 Stichpunkte, „Auffrischen in …“). Danach Stufe `review`.
- **Auffrischen:** 3 eigene Sätze, Knopf „Regel ansehen“. Erste Auffrischung nach 2 Tagen (1 Tag, wenn ein eigener Satz nicht bestanden war), danach wachsende Abstände. Zwei nicht bestandene Auffrischungen in Folge → kurze Lektion (ohne Erklär-Bildschirme).
- **Hilfe:** Tipp (`tip` je Aufgabe) → Regel-Karte (`step`, 0-basierter Index in `steps`; ohne `step` die Bildungs-Karte). Wertung: MC ohne Abzug; Schreiben mit Tipp schwächer, mit Regel-Karte nicht bestanden. Abschlusstest ohne Hilfe.
- Höchstens eine neue Lektion pro Runde. Der frühere „Einstieg“ (Vortest) entfällt.
- **Sprache:** Erklärtexte sind zweisprachig (`{ en, de }`); Einstellung `grammarExplainDe` („Erklärungen auf Deutsch“, Einstellungen → Grammatik), Standard Englisch. Beispielsätze bleiben englisch, die Oberfläche deutsch.

Lernfortschritt bleibt erhalten: Themen-ids unverändert, Felder nur ergänzt. Themen ohne `learnType` (alte eigene Stapel) lernen wie bisher.

| `learnType` | MC in der Lektion (bevorzugt) |
|---|---|
| `form` | Lücke, Fehlersatz korrigieren |
| `compare` | „A oder B – und warum?“, Lücke |
| `rule` | Fehler finden, Fehlersatz korrigieren |
| `memo` | Karteikarten-Paare, Lücke |

Felder der Lektion je Thema (alle `Bi` = `{ en, de }`):

| Feld | Inhalt | Grenze |
|---|---|---|
| `intro` | Worum geht's | 240 Zeichen |
| `build` | `{ text: Bi, example }` | 220 |
| `steps` | 2–4 × `{ title: Bi, text: Bi, example? }` | Titel 60, Text 220 |
| `contrast` | `{ right, wrong }` je `{ sentence, mark: [], why: Bi }` | why 200 |
| `summary` | genau 3 × `Bi` | 140 |
| `tip`, `step` an jeder Aufgabe (`gaps`, `translate`, `fixes`, `choices`, `order`, `pairs`) | Tipp + Verweis auf Regel-Karte | Tipp 140 |
| `whyDe` (fixes, choices), `reasonsDe` (choices) | deutsche Begründungen | – |

Neue, optionale Felder je Thema:

| Feld | Inhalt | genutzt für |
|---|---|---|
| `choices` | `{ sentence, options: [A, B], answer, why, reasons? }` | „A oder B?“ mit „Warum?“ als zweiter Auswahl, Lektion, Abschlusstest |
| `order` | `{ sentence, alternatives?, de? }` (mind. 3 Wörter) | Satz ordnen |
| `pairs` | `{ front, back }` (mind. 2) | Karteikarten (memo) |
| `compare` | `{ a: { label, sentence, translation? }, b: {…}, difference }` | Verstehen (compare) |
| `exceptions` | Liste | Verstehen (rule) |
| `groups` | `{ title, items }` | Verstehen (memo) |

Abschlusstest pro Kapitel (`/abschlusstest?kapitel=<id>`, `src/domain/library/finalTest.ts`): ca. 15 gemischte Aufgaben ohne Regelhinweis, nur lokal prüfbar (offline); am Ende Ergebnis, Fehler mit Begründung, schwächste Themen zum Üben. Der Test ändert den Lernstand nicht.

## Inhaltsplan (umgesetzt in Teil 2)

### Kurs (`section: "course"`)

1. **Nouns** – mass nouns, unit words, number/amount und fewer/less, singular nouns ending in -s, countable vs. uncountable meaning, collective nouns, plural-only nouns, amounts and sums, plural forms | compare, Plural form
2. **Articles** – a/an, a/an use, the, zero article, general vs. specific, places with a purpose, geographical names, institutions and groups, few/a few, little/a little, fixed expressions | compare, Namen/Wendungen memo
3. **Pronouns and Possessives** – subject/object case, who/whom, reflexives, agreement, possessive apostrophe, its/it's u. ä. | rule
4. **Adjectives and Adverbs** – adjective or adverb, linking verbs, adverb forms, hard/hardly u. ä., adverb position, comparison, comparison structures, adjective order, negative prefixes | rule, Steigerung form, Präfixe memo
5. **Questions and Negatives** – auxiliary, do/does/did, subject questions, short answers and question tags, indirect questions | form
6. **Present Tenses** – present simple, present progressive, simple vs. progressive, state verbs, state vs. action meaning | form, Vergleiche compare *(Beispielkapitel, Teil 1)*
7. **Past Tenses** – past simple, past progressive, past perfect, used to/would, mixed | form, gemischt compare
8. **Present Perfect** – form, done deals, past simple vs. present perfect, since/for, simple vs. progressive | form, Vergleiche compare
9. **Future** – will, going to, present progressive, present simple, future progressive/perfect, choosing | form, Auswahl compare
10. **Conditionals** – zero/first, second, third, mixed, alternatives to if, wish/if only, choosing | form, Auswahl compare
11. **Gerund and Infinitive** – verbs + gerund, after prepositions, verbs + infinitive, bare infinitive, different meaning, used to/be used to, suggest/recommend | memo, Bedeutung compare
12. **Prepositions** – verb + prep, adjective + prep, English vs. German, time, by/until, ago/before/since/for, place, transport, near/nearby | memo, Zeit/Ort compare
13. **Word Order and Relative Clauses** – S-V-O-M-P-T, relative pronouns, defining vs. non-defining | rule
14. **Commas** – lists and FANBOYS, introductory elements, extra information, relative clauses, no comma (that, second verb, following clause), quotes, dates and letters | rule, strict *(Beispielkapitel, Teil 1)*
15. **Capitalization** – always, usually lowercase, titles and jobs, regions and directions, headings and colons | rule, strict
16. **Spelling, Numbers and Dates** – numbers, dates, double letters, silent letters, ie/ei and endings, compounds | rule, strict
17. **Commonly Confused Words** – time and order, similar adjectives, similar verbs and nouns, small grammar words | compare

**Irregular Verbs** (Anhang A): kein Grammatik-Kapitel, sondern ein fertiger Vokabelstapel (`en` = „go - went - gone“, `de` = Bedeutung), ebenfalls zentral ladbar unter Englisch → Vokabeln (`mode: "vocab"` im Katalog).

### Zusatz (`section: "extra"`)

- **Passive** – all tenses, with modals, is said to/it is said that, have something done | form
- **Reported Speech** – statements, questions, requests and commands, reporting verbs | form
- **Modal Verbs** – can/could/be able to, must/have to/mustn't/needn't, should/ought to/may/might, should/must/could have | compare
- **Linking Words** – contrast, reason and result, purpose and sequence | compare
- **Advanced Structures (C1)** – inversion, cleft sentences, participle clauses | rule

Themen sind Richtwerte (10–15 Minuten pro Thema); keine Regel aus dem Guide darf verloren gehen.

### Umfang pro Thema

- `name`/`use`/`form`/`note` auf Englisch, `signalWords` wo sinnvoll
- 4–6 `examples` mit deutscher Übersetzung
- 6–10 `gaps` (genau eine Lücke, alle richtigen Antworten, 2–3 typische falsche Optionen)
- 4–6 `translate` DE→EN mit allen Varianten
- 3–5 `fixes` mit `why`
- `strict: true` nur bei Kommas, Großschreibung, Rechtschreibung/Zahlen. Bei memo/strict lieber weniger, aber sinnvolle Übungen (begründete Ausnahmen stehen in `minimumExceptions` des Themas).

### Qualität

- Alle „Common mistakes“-Zeilen und „When NOT to use a comma“ sowie Anhang-B-Aufgaben übernehmen (nicht aus dem Workbook).
- StepUp-Workbook- und Kurssätze nicht wörtlich übernehmen, eigene Sätze mit derselben Regel.
- Wo der Guide „for the course test“ vorgibt, gilt das; Alternativen in `note`.
- Jede Aufgabe eindeutig lösbar (alle Antworten in `answer`, oder `hint` legt die Form fest).
- Britisch UND amerikanisch, Kurz- und Langformen akzeptieren, nur gerade Apostrophe.
- Beispiele aus Beruf, Studium, Alltag, B1–C1.

## Inhalte pflegen

1. Kapitel als `api/_content/grammar/<id>.json` anlegen (Format: [`grammar.schema.json`](grammar.schema.json)), im Katalog `catalog.json` eintragen (`id`, `title`, `order`, `section`, `mode`).
2. Themen-ids nie ändern – sonst verlieren Lernende ihren Fortschritt. Bei jeder Änderung `version` erhöhen; die App bietet dann ein Update an.
3. `npm run check:content` prüft: Schema (Grammatik und Vokabel-Pakete), Titel = Katalog, eindeutige ids, Katalog = Dateien, genau ein `___` pro Lücke, keine richtige Antwort unter den Optionen, Fehlersatz ≠ Lösung (mit `why`), keine doppelten Sätze, keine typografischen Apostrophe, Mindestmengen (Ausnahme nur mit Begründung in `minimumExceptions`, Feldname nennen) und was der Lerntyp braucht (compare: `compare` + 2 `choices`; memo: 4 `pairs` + `groups`; rule: 3 Fehlersätze). Für Lektionen zusätzlich: alle Felder oben vorhanden und zweisprachig, Längengrenzen, Markierungen stehen im Satz, richtiger ≠ falscher Satz, genau 3 Stichpunkte, jede Aufgabe mit Tipp und gültigem `step`, `whyDe` bei Fehlersätzen und A-oder-B, `reasonsDe` so lang wie `reasons` – und **kein Tipp verrät die Lösung** (Lücke/Auswahl: Lösung nur zusammen mit einer falschen Option erwähnt; Übersetzen/Korrigieren/Ordnen: ganze Lösung nicht enthalten; Paare: Rückseite nicht erwähnt). Bei Vokabel-Paketen zusätzlich: eindeutige Karten-ids und Hauptformen, keine doppelte Form in einer Karte. Läuft auch in `npm test`.

Abdeckung des Leitfadens pro Kapitel: [`GRAMMATIK-ABDECKUNG.md`](GRAMMATIK-ABDECKUNG.md).

Stand Auftrag D – Lernablauf in kleinen Schritten:

- Alle 22 Kapitel haben die Lektionsfelder (EN + DE), `version` erhöht, Themen-ids unverändert – die App bietet ein Update an, der Lernfortschritt bleibt.
- Browser-Stichproben (Playwright, Handygröße, hell und dunkel): je ein Thema pro Lerntyp komplett mit Hilfe-Knopf (compare: Present Perfect, form: Passive, rule: Capitalization, memo: Commonly Confused Words), danach Auffrischen; zusätzlich einmal „Erklärungen auf Deutsch“; Abschlusstest ohne Hilfe-Knopf.

Stand Teil 3 – Abschluss:

- **Durchsicht** aller 22 Kapitel gegen den Leitfaden: falsche oder mehrdeutige Aufgaben korrigiert, fehlende Antwortvarianten ergänzt, Sätze, die in zwei Kapiteln vorkamen, ersetzt; Hinweise, die die Lösung verrieten, umformuliert. Geänderte Kapitel haben `version` 2 (die App bietet ein Update an). Themen-ids unverändert.
- **Browser-Stichproben** (Playwright, Handygröße, hell und dunkel): je ein Thema pro Lerntyp bis „Runde geschafft“, Abschlusstest für alle 22 Kapitel, ein Abschlusstest offline, eine Lernrunde Irregular Verbs.
- **Zugang** gegen den echten Handler geprüft: Hauptcode 200; Gast 403; falscher/kein Code 401; Gast mit `GRAMMAR_GUEST_ACCESS=true` 200.
- **Feinschliff:** „Alle Kapitel laden“ zählt auch fehlgeschlagene Kapitel weiter; Fortschrittsbalken und Lade-Buttons haben sprechende Bezeichnungen für Screenreader, „Lade Kapitel …“ wird angesagt.
- **Irregular Verbs** stehen bewusst nicht im Grammatik-Teil, sondern unter *Englisch → Vokabeln* (Vokabel-Paket).

| Kapitel | Themen | Aufgaben |
|---|---|---|
| Nouns | 9 | 165 |
| Articles | 10 | 194 |
| Pronouns and Possessives | 7 | 132 |
| Adjectives and Adverbs | 8 | 156 |
| Questions and Negatives | 6 | 102 |
| Present Tenses | 5 | 113 |
| Past Tenses | 6 | 88 |
| Present Perfect | 6 | 96 |
| Future | 6 | 84 |
| Conditionals | 7 | 98 |
| Gerund and Infinitive | 8 | 141 |
| Prepositions | 7 | 147 |
| Word Order and Relative Clauses | 3 | 51 |
| Commas | 7 | 85 |
| Capitalization | 6 | 93 |
| Spelling, Numbers and Dates | 7 | 128 |
| Commonly Confused Words | 7 | 151 |
| *Zusatz:* Passive | 5 | 74 |
| *Zusatz:* Reported Speech | 4 | 74 |
| *Zusatz:* Modal Verbs | 4 | 63 |
| *Zusatz:* Linking Words | 3 | 46 |
| *Zusatz:* Advanced Structures (C1) | 3 | 44 |
| **Summe** | **134** | **2325** |

„Aufgaben“ zählt Lücken, Übersetzungen, Fehlersätze, A-oder-B, Satz ordnen, Paare und Gruppen.

Getrennt davon, unter *Englisch → Vokabeln*: **Irregular Verbs** (Vokabel-Paket, 119 Verben).

Stand Teil 2 – fertig: Nouns, Articles, Pronouns and Possessives, Adjectives and Adverbs, Questions and Negatives (Paket 1); Past Tenses, Present Perfect, Future, Conditionals (Paket 2); Gerund and Infinitive, Prepositions, Word Order and Relative Clauses (Paket 3); Capitalization, Spelling, Numbers and Dates, Commonly Confused Words (Paket 4); Irregular Verbs als Vokabel-Paket mit 119 Verben (Paket 5); Zusatzkapitel Passive, Reported Speech, Modal Verbs, Linking Words, Advanced Structures (C1) aus allgemeinem Grammatikwissen, nicht aus dem Leitfaden (Paket 6). Teil 2 ist abgeschlossen.

Stand Teil 1: **Present Tenses** (5 Themen: present simple, present progressive, simple or progressive, state verbs, state or action) und **Commas** (7 Themen, alle `rule` + `strict`; Lücken bewusst ersetzt durch Fehlersätze und A-oder-B).

## Fertig, wenn (Teil 1)

- Hauptcode und Gast-Code laden die 2 Beispielkapitel und lernen offline; ohne/falscher Code bekommt nichts.
- Kein Grammatikinhalt in `dist/`.
- Nirgends mehr eigene Grammatik anlegen/importieren, bei Vokabeln/Begriffen schon.
- Alte Grammatik-Stapel und Lernstand noch da.
- Kapitel-Update behält Fortschritt, weggefallene Themen sind „veraltet“.
- Tests, `check:content`, Build laufen; Doku aktuell.
