import type { CardsFromSourceRequest, CardsFromSourceResponse, GeneratedCard, SuggestRequest, SuggestResponse } from '../../api/_lib/schemas';
import { callAi } from '@/lib/aiClient';
import { getAppSetting } from './appSettings';

export type { CardsFromSourceRequest, CardsFromSourceResponse, GeneratedCard, SuggestRequest, SuggestResponse };

export const suggestFields = async (r: SuggestRequest) => callAi<SuggestResponse>('/api/assistant/suggest', await getAppSetting('accessCode'), r, 30_000);

/** Karten erstellen dauert bei langen Unterlagen etwas – großzügiges Zeitlimit. */
export const cardsFromSource = async (r: CardsFromSourceRequest) =>
  callAi<CardsFromSourceResponse>('/api/assistant/cards', await getAppSetting('accessCode'), r, 280_000);
