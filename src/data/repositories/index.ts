import { db } from '../db';
import {
  createCardRepository,
  createDeckRepository,
  createProgressRepository,
  createSettingsRepository,
} from './dexie';

export const decks = createDeckRepository(db);
export const cards = createCardRepository(db);
export const progress = createProgressRepository(db);
export const settings = createSettingsRepository(db);

export type * from './types';
