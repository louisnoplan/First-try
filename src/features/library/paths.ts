import { languagePath } from '@/domain/languages';
import { LIBRARY_LANGUAGE } from '@/domain/library/chapter';

/** Englisch → Grammatik (Kapitelliste) */
export const libraryPath = (): string => `${languagePath(LIBRARY_LANGUAGE)}/grammatik`;
export const chapterPath = (chapterId: string): string => `${libraryPath()}/${chapterId}`;
export const topicPath = (chapterId: string, topicId: string): string => `${chapterPath(chapterId)}/${topicId}`;
export const finalTestPath = (chapterId: string): string => `/abschlusstest?kapitel=${chapterId}`;
