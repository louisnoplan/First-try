import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { buildClaudePrompt, promptExamples } from './claudePrompt';
import { parseDeckFile } from './deckFile';

const docUrl = new URL('../../../docs/PROMPT.md', import.meta.url);
const read = (p: string) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const schemas = { deck: ajv.compile(read('docs/deck.schema.json')), grammar: ajv.compile(read('docs/grammar.schema.json')) };

/** docs/PROMPT.md wird aus dem Code erzeugt: UPDATE_PROMPT_DOC=1 npx vitest run claudePrompt */
const promptDoc = () =>
  `# Prompt für den Claude-Chat\n\n` +
  `Diesen Prompt kopierst du in der App mit **„Prompt kopieren“** (Assistent oder „Dateien importieren“). Dort wählst du vorher die Fremdsprache; hier steht die Fassung für Englisch.\n\n` +
  `Diese Datei wird aus \`src/domain/io/claudePrompt.ts\` erzeugt – bitte dort ändern und mit \`UPDATE_PROMPT_DOC=1 npx vitest run claudePrompt\` neu schreiben.\n\n` +
  '````text\n' +
  buildClaudePrompt('Englisch') +
  '\n````\n';

describe('Prompt für den Claude-Chat', () => {
  for (const language of ['Englisch', 'Französisch']) {
    it(`Beispiele sind fehlerfrei importierbar und passen zum Schema (${language})`, () => {
      const ex = promptExamples(language);
      for (const [kind, file] of Object.entries(ex)) {
        const validate = kind === 'grammar' ? schemas.grammar : schemas.deck;
        expect(validate(file), `${kind}: ${JSON.stringify(validate.errors)}`).toBe(true);
        const r = parseDeckFile(JSON.stringify(file));
        expect(r.ok, kind).toBe(true);
        if (!r.ok) return;
        expect(r.file.errors, kind).toEqual([]);
        expect(r.file.warnings, kind).toEqual([]);
        const items = (file as { topics?: unknown[]; cards?: unknown[] }).topics ?? (file as { cards?: unknown[] }).cards ?? [];
        expect(r.file.cards.length, kind).toBe(items.length);
        if (kind !== 'terms') expect(r.file.deck.language).toBe(language);
      }
      // alle Abfragearten kommen im Grammatik-Beispiel vor
      const g = parseDeckFile(JSON.stringify(ex.grammar));
      const topics = g.ok ? g.file.cards : [];
      expect(topics.some((t) => t.kind === 'grammar' && t.strict)).toBe(true);
      expect(topics.some((t) => t.kind === 'grammar' && t.fixes?.some((f) => f.task))).toBe(true);
      expect(topics.some((t) => t.kind === 'grammar' && t.gaps?.some((x) => x.answer.includes('Ø')))).toBe(true);
    });
  }

  it('enthält die Beispiele, die Sprache und die wichtigen Regeln', () => {
    const p = buildClaudePrompt('Französisch');
    for (const file of Object.values(promptExamples('Französisch'))) expect(p).toContain(JSON.stringify(file, null, 2));
    expect(p).toContain('"language": "Französisch"');
    for (const s of ['IMMER NUR EINE Datei', 'warte auf „weiter“', 'EINE PRO KAPITEL', '"strict": true', '"Ø"', '"fixes"', '"task"', 'enParaphrase', '"de": deutsche Übersetzung', 'gleiche "deck.name"', 'gültiges JSON', 'auf Französisch'])
      expect(p, s).toContain(s);
    // Verben mit „to“ nur bei Englisch
    expect(p).not.toContain('Verben mit "to"');
    expect(buildClaudePrompt('Englisch')).toContain('Verben mit "to"');
  });

  it('docs/PROMPT.md ist aktuell', () => {
    if (process.env.UPDATE_PROMPT_DOC) writeFileSync(docUrl, promptDoc());
    expect(readFileSync(docUrl, 'utf8')).toBe(promptDoc());
  });
});
