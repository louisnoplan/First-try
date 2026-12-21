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

export type LibraryTopic = z.output<typeof libraryTopicSchema>;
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
