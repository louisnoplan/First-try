import { z } from 'zod';
import { grammarCardSchema } from '../io/deckFile';
import { LEARN_TYPES } from '../types';

/**
 * Grammatik-Bibliothek: Format der Kapitel-Dateien (api/_content/grammar/<id>.json)
 * und des Katalogs. Die App prüft jedes geladene Kapitel, bevor sie es speichert.
 * Doku: docs/GRAMMATIK-BIBLIOTHEK.md
 */
export const LIBRARY_FORMAT = 'explain-it-grammar-library';
/** Die Bibliothek gibt es (vorerst) nur für Englisch */
export const LIBRARY_LANGUAGE = 'Englisch';

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slug = z.string().regex(SLUG, 'nur a–z, 0–9 und Bindestriche');

export const libraryTopicSchema = grammarCardSchema.extend({
  /** Feste id innerhalb des Kapitels – nie ändern, sonst geht der Lernstand verloren */
  id: slug,
  learnType: z.enum(LEARN_TYPES),
  /** Begründung, warum das Thema weniger Übungen als üblich hat (für check:content) */
  minimumExceptions: z.string().optional(),
});

export const libraryChapterSchema = z.object({
  format: z.literal(LIBRARY_FORMAT),
  id: slug,
  version: z.number().int().min(1),
  title: z.string().trim().min(1),
  language: z.literal(LIBRARY_LANGUAGE),
  topics: z.array(libraryTopicSchema).min(1),
});

/**
 * Vokabel-Pakete der Bibliothek (Katalog-Eintrag mit mode „vocab“), z. B. die
 * unregelmäßigen Verben. Sie werden zu schreibgeschützten Vokabel-Stapeln.
 */
export const VOCAB_LIBRARY_FORMAT = 'explain-it-vocab-library';

const textList = z.array(z.string().trim().min(1)).min(1);

export const libraryVocabCardSchema = z.object({
  /** Feste id innerhalb des Pakets – nie ändern, sonst geht der Lernstand verloren */
  id: slug,
  /** [0] = Hauptform (z. B. „go - went - gone“), weitere = ebenfalls richtig */
  en: textList,
  /** Deutsche Bedeutung(en), [0] = Hauptform */
  de: textList,
  note: z.string().trim().min(1).optional(),
  tags: z.array(z.string()).optional(),
});

export const libraryVocabChapterSchema = z.object({
  format: z.literal(VOCAB_LIBRARY_FORMAT),
  id: slug,
  version: z.number().int().min(1),
  title: z.string().trim().min(1),
  language: z.literal(LIBRARY_LANGUAGE),
  cards: z.array(libraryVocabCardSchema).min(1),
});

export type LibraryTopic = z.output<typeof libraryTopicSchema>;
export type LibraryVocabCard = z.output<typeof libraryVocabCardSchema>;
export type LibraryVocabChapter = z.output<typeof libraryVocabChapterSchema>;
export type LibraryChapter = z.output<typeof libraryChapterSchema>;

export const catalogEntrySchema = z.object({
  id: slug,
  title: z.string().trim().min(1),
  order: z.number(),
  section: z.enum(['course', 'extra']),
  mode: z.enum(['grammar', 'vocab']),
});
/** Katalog-Datei auf dem Server */
export const catalogFileSchema = z.object({ chapters: z.array(catalogEntrySchema) });
/** Antwort von GET /api/grammar/catalog */
export const catalogResponseSchema = z.object({
  chapters: z.array(catalogEntrySchema.extend({ topicCount: z.number().int(), version: z.number().int().min(1) })),
});
export type CatalogChapter = z.output<typeof catalogResponseSchema>['chapters'][number];
