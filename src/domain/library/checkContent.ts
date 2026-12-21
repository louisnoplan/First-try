import { catalogFileSchema, libraryChapterSchema, libraryVocabChapterSchema, type LibraryTopic } from './chapter';
import type { Bi, TaskHelp } from '../types';
import { strictSentence } from '../grammar/tasks';

/**
 * Prüft die Inhalte der Grammatik-Bibliothek (api/_content/grammar) – läuft mit `npm run check:content`
 * und in den Tests. Regeln: docs/GRAMMATIK-BIBLIOTHEK.md („Umfang pro Thema“, „Qualität“).
 */

/** Mindestmengen pro Thema; weniger nur mit Begründung in `minimumExceptions` (Feldname nennen) */
export const MINIMUM = { examples: 4, gaps: 6, translate: 4, fixes: 3 } as const;

type Raw = Record<string, unknown>;
const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : typeof v === 'string' ? [v] : []);
const TYPOGRAPHIC = /[‘’‚′´`]/;
const GAP = /_{2,}/g;

function allStrings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => allStrings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => allStrings(x, out));
  return out;
}

/** Lektion in kleinen Schritten: höchstens so viele Zeichen je Text (wenig Text pro Bildschirm) */
export const LESSON_LIMITS = { intro: 240, build: 220, stepTitle: 60, stepText: 220, why: 200, summary: 140, tip: 140 } as const;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Kommt `word` als eigenes Wort/eigene Wortgruppe in `text` vor (ohne Groß/Klein)? */
const mentions = (text: string, word: string) => {
  const w = word.trim();
  return w.length > 0 && new RegExp(`(^|[^\\p{L}'])${escape(w)}($|[^\\p{L}'])`, 'iu').test(text);
};

/** Neue Felder der Lektion: vorhanden, kurz, Markierungen im Satz, Tipps ohne Lösung */
function lessonErrors(topic: LibraryTopic, where: string): string[] {
  const errors: string[] = [];
  const bi = (b: Bi | undefined, label: string, max: number) => {
    if (!b) return errors.push(`${where}: „${label}“ fehlt`);
    for (const lang of ['en', 'de'] as const) if (b[lang].length > max) errors.push(`${where}: „${label}“ (${lang}) ist zu lang (${b[lang].length} > ${max} Zeichen)`);
  };
  bi(topic.intro, 'intro', LESSON_LIMITS.intro);
  bi(topic.build?.text, 'build.text', LESSON_LIMITS.build);
  const steps = topic.steps ?? [];
  if (steps.length < 2 || steps.length > 4) errors.push(`${where}: „steps“ braucht 2–4 Karten (${steps.length})`);
  steps.forEach((s, i) => {
    bi(s.title, `steps[${i}].title`, LESSON_LIMITS.stepTitle);
    bi(s.text, `steps[${i}].text`, LESSON_LIMITS.stepText);
  });
  if (!topic.contrast) errors.push(`${where}: „contrast“ fehlt (richtiger und falscher Satz)`);
  else {
    const { right, wrong } = topic.contrast;
    if (strictSentence(right.sentence) === strictSentence(wrong.sentence)) errors.push(`${where}: contrast – richtiger und falscher Satz sind gleich`);
    for (const [side, label] of [[right, 'right'], [wrong, 'wrong']] as const) {
      for (const m of side.mark) if (!side.sentence.includes(m)) errors.push(`${where}: contrast.${label} – Markierung „${m}“ steht nicht im Satz`);
      bi(side.why, `contrast.${label}.why`, LESSON_LIMITS.why);
    }
  }
  if ((topic.summary?.length ?? 0) !== 3) errors.push(`${where}: „summary“ braucht genau 3 Stichpunkte (${topic.summary?.length ?? 0})`);
  topic.summary?.forEach((s, i) => bi(s, `summary[${i}]`, LESSON_LIMITS.summary));

  // Jede Aufgabe: Tipp (verrät die Lösung nicht) und gültiger Verweis auf eine Regel-Karte
  const task = (kind: string, label: string, h: TaskHelp, reveals: (tip: string) => boolean) => {
    const at = `${where}: ${kind} „${label}“`;
    if (!h.tip) return errors.push(`${at} – Tipp fehlt`);
    bi(h.tip, `${kind}.tip`, LESSON_LIMITS.tip);
    for (const lang of ['en', 'de'] as const) if (reveals(h.tip[lang])) errors.push(`${at} – Tipp (${lang}) verrät die Lösung`);
    if (h.step !== undefined && h.step >= steps.length) errors.push(`${at} – Regel-Karte ${h.step} gibt es nicht`);
  };
  /** Antwort genannt, aber keine falsche Möglichkeit daneben ⇒ verrät die Lösung */
  const revealsAmong = (answers: string[], wrong: string[]) => (tip: string) =>
    answers.some((a) => mentions(tip, a)) && !wrong.some((w) => mentions(tip, w));
  const contains = (solutions: string[]) => (tip: string) => solutions.some((s) => s.length > 12 && tip.toLocaleLowerCase().includes(strictSentence(s).toLocaleLowerCase()));

  for (const g of topic.gaps ?? []) task('Lücke', g.sentence, g, revealsAmong(g.answer.filter((a) => a.length > 2), g.options ?? []));
  for (const t of topic.translate ?? []) task('Übersetzung', t.de, t, contains(t.answer));
  for (const f of topic.fixes ?? []) {
    task('Fehlersatz', f.wrong, f, contains(f.correct));
    if (f.why && !f.whyDe) errors.push(`${where}: Fehlersatz „${f.wrong}“ – „whyDe“ fehlt`);
  }
  for (const c of topic.choices ?? []) {
    task('A oder B', c.sentence, c, revealsAmong([c.answer], c.options.filter((o) => o !== c.answer)));
    if (!c.whyDe) errors.push(`${where}: A oder B „${c.sentence}“ – „whyDe“ fehlt`);
    if ((c.reasons?.length ?? 0) !== (c.reasonsDe?.length ?? 0)) errors.push(`${where}: A oder B „${c.sentence}“ – „reasonsDe“ passt nicht zu „reasons“`);
  }
  for (const o of topic.order ?? []) task('Satz ordnen', o.sentence, o, contains([o.sentence]));
  for (const p of topic.pairs ?? []) task('Karteikarte', p.front, p, revealsAmong(p.back.length > 2 ? [p.back] : [], []));
  return errors;
}

/** Prüft eine Kapitel-Datei; `fileId` ist der Dateiname ohne .json. */
export function checkChapter(raw: unknown, fileId: string): string[] {
  const errors: string[] = [];
  const parsed = libraryChapterSchema.safeParse(raw);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => `${fileId}: Schema – ${i.path.join('.')}: ${i.message}`);
  }
  const chapter = parsed.data;
  if (chapter.id !== fileId) errors.push(`${fileId}: id „${chapter.id}“ passt nicht zum Dateinamen`);

  for (const s of allStrings(raw)) if (TYPOGRAPHIC.test(s)) errors.push(`${fileId}: typografischer Apostroph in „${s}“`);

  const rawTopics = list((raw as Raw).topics);
  const ids = new Set<string>();
  const sentences = new Map<string, string>();
  const seen = (topicId: string, kind: string, s: string) => {
    const key = strictSentence(s).toLocaleLowerCase();
    const prev = sentences.get(key);
    if (prev) errors.push(`${fileId}/${topicId}: Satz doppelt (${kind}, schon in ${prev}): „${s}“`);
    else sentences.set(key, `${topicId}/${kind}`);
  };

  chapter.topics.forEach((topic, i) => {
    const rt = rawTopics[i] ?? {};
    const where = `${fileId}/${topic.id}`;
    if (ids.has(topic.id)) errors.push(`${where}: Themen-id doppelt`);
    ids.add(topic.id);

    // Nichts darf beim Einlesen still wegfallen
    for (const field of ['examples', 'gaps', 'translate', 'fixes', 'choices', 'order', 'pairs', 'groups'] as const) {
      const before = list(rt[field]).length;
      const after = (topic[field] as unknown[] | undefined)?.length ?? 0;
      if (before !== after) errors.push(`${where}: ${before - after} ungültige Einträge in „${field}“`);
    }

    // Lücken: genau eine Lücke, keine richtige Antwort unter den falschen Optionen
    for (const g of list(rt.gaps)) {
      const sentence = String(g.sentence ?? '');
      const count = sentence.match(GAP)?.length ?? 0;
      if (count !== 1) errors.push(`${where}: Lücke braucht genau ein „___“ (${count}): „${sentence}“`);
      const answers = strings(g.answer).map(strictSentence);
      for (const o of strings(g.options)) if (answers.includes(strictSentence(o))) errors.push(`${where}: richtige Antwort „${o}“ steht unter den Optionen: „${sentence}“`);
      seen(topic.id, 'gaps', sentence);
    }
    // Fehler: falsch ≠ richtig
    for (const f of list(rt.fixes)) {
      const wrong = String(f.wrong ?? '');
      for (const c of strings(f.correct)) if (strictSentence(c) === strictSentence(wrong)) errors.push(`${where}: Fehlersatz gleich der Lösung: „${wrong}“`);
      if (!f.why) errors.push(`${where}: Fehlersatz ohne „why“: „${wrong}“`);
      seen(topic.id, 'fixes', wrong);
    }
    for (const e of topic.examples ?? []) seen(topic.id, 'examples', e.sentence);
    for (const t of topic.translate ?? []) seen(topic.id, 'translate', t.de);
    for (const c of topic.choices ?? []) seen(topic.id, 'choices', c.sentence);
    for (const o of topic.order ?? []) seen(topic.id, 'order', o.sentence);

    // Mindestmengen (Ausnahmen nur mit Begründung)
    const exceptions = topic.minimumExceptions ?? '';
    for (const [field, min] of Object.entries(MINIMUM)) {
      const n = (topic[field as keyof typeof MINIMUM] as unknown[] | undefined)?.length ?? 0;
      if (n < min && !new RegExp(`\\b${field}\\b`).test(exceptions)) errors.push(`${where}: nur ${n} „${field}“ (mindestens ${min}) – oder Begründung in minimumExceptions`);
    }
    // Was der Lerntyp braucht
    if (topic.learnType === 'compare') {
      if (!topic.compare) errors.push(`${where}: compare braucht „compare“ (zwei Sätze und den Unterschied)`);
      if ((topic.choices?.length ?? 0) < 2) errors.push(`${where}: compare braucht mindestens 2 „choices“`);
    }
    if (topic.learnType === 'memo') {
      if ((topic.pairs?.length ?? 0) < 4) errors.push(`${where}: memo braucht mindestens 4 „pairs“`);
      if (!topic.groups?.length) errors.push(`${where}: memo braucht „groups“`);
    }
    if (topic.learnType === 'rule' && (topic.fixes?.filter((f) => !f.task).length ?? 0) < 3) errors.push(`${where}: rule braucht mindestens 3 Fehlersätze`);
    errors.push(...lessonErrors(topic, where));
  });
  return errors;
}

/** Prüft ein Vokabel-Paket (Katalog-mode „vocab“); `fileId` ist der Dateiname ohne .json. */
export function checkVocabChapter(raw: unknown, fileId: string): string[] {
  const parsed = libraryVocabChapterSchema.safeParse(raw);
  if (!parsed.success) return parsed.error.issues.map((i) => `${fileId}: Schema – ${i.path.join('.')}: ${i.message}`);
  const errors: string[] = [];
  const chapter = parsed.data;
  if (chapter.id !== fileId) errors.push(`${fileId}: id „${chapter.id}“ passt nicht zum Dateinamen`);
  for (const s of allStrings(raw)) if (TYPOGRAPHIC.test(s)) errors.push(`${fileId}: typografischer Apostroph in „${s}“`);
  const ids = new Set<string>();
  const forms = new Map<string, string>();
  for (const c of chapter.cards) {
    if (ids.has(c.id)) errors.push(`${fileId}/${c.id}: Karten-id doppelt`);
    ids.add(c.id);
    const key = strictSentence(c.en[0]!).toLocaleLowerCase();
    const prev = forms.get(key);
    if (prev) errors.push(`${fileId}/${c.id}: Hauptform doppelt (schon in ${prev}): „${c.en[0]}“`);
    else forms.set(key, c.id);
    if (new Set(c.en.map((e) => strictSentence(e).toLocaleLowerCase())).size !== c.en.length) errors.push(`${fileId}/${c.id}: Form doppelt in „en“`);
  }
  return errors;
}

/** Prüft Katalog und alle Kapitel-Dateien. `files`: Dateiname ohne .json → Inhalt */
export function checkContent(catalogRaw: unknown, files: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const catalog = catalogFileSchema.safeParse(catalogRaw);
  if (!catalog.success) return catalog.error.issues.map((i) => `catalog: ${i.path.join('.')}: ${i.message}`);
  const entries = catalog.data.chapters;
  const ids = new Set<string>();
  for (const e of entries) {
    if (ids.has(e.id)) errors.push(`catalog: id „${e.id}“ doppelt`);
    ids.add(e.id);
    const file = files[e.id];
    if (file === undefined) {
      errors.push(`catalog: Datei ${e.id}.json fehlt`);
      continue;
    }
    errors.push(...(e.mode === 'grammar' ? checkChapter(file, e.id) : checkVocabChapter(file, e.id)));
    const title = (file as Raw).title;
    if (title !== e.title) errors.push(`${e.id}: Titel „${String(title)}“ ≠ Katalog „${e.title}“`);
  }
  for (const id of Object.keys(files)) if (!ids.has(id)) errors.push(`${id}.json steht nicht im Katalog`);
  return errors;
}
