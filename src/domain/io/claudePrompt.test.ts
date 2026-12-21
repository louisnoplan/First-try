import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { buildClaudePrompt, promptExamples } from './claudePrompt';
import { parseDeckFile } from './deckFile';

const docUrl = new URL('../../../docs/PROMPT.md', import.meta.url);
const read = (p: string) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateDeck = ajv.compile(read('docs/deck.schema.json'));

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
        expect(validateDeck(file), `${kind}: ${JSON.stringify(validateDeck.errors)}`).toBe(true);
        const r = parseDeckFile(JSON.stringify(file));
        expect(r.ok, kind).toBe(true);
        if (!r.ok) return;
        expect(r.file.errors, kind).toEqual([]);
        expect(r.file.warnings, kind).toEqual([]);
        expect(r.file.cards.length, kind).toBe(file.cards.length);
        if (kind !== 'terms') expect(r.file.deck.language).toBe(language);
      }
    });
  }

  it('enthält die Beispiele, die Sprache und die wichtigen Regeln – aber keine Grammatik-Dateien', () => {
    const p = buildClaudePrompt('Französisch');
    for (const file of Object.values(promptExamples('Französisch'))) expect(p).toContain(JSON.stringify(file, null, 2));
    expect(p).toContain('"language": "Französisch"');
    for (const s of ['IMMER NUR EINE Datei', 'warte auf „weiter“', 'Grammatikregeln überspringst du', '"distractors"', 'enParaphrase', '"de": deutsche Übersetzung', 'gleiche "deck.name"', 'gültiges JSON', 'auf Französisch'])
      expect(p, s).toContain(s);
    expect(p).not.toContain('explain-it-grammar');
    expect(p).not.toContain('"topics"');
    // Verben mit „to“ nur bei Englisch
    expect(p).not.toContain('Verben mit "to"');
    expect(buildClaudePrompt('Englisch')).toContain('Verben mit "to"');
  });

  it('docs/PROMPT.md ist aktuell', () => {
    if (process.env.UPDATE_PROMPT_DOC) writeFileSync(docUrl, promptDoc());
    expect(readFileSync(docUrl, 'utf8')).toBe(promptDoc());
  });
});
