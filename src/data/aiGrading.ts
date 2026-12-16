import type {
  GrammarGradeRequest,
  GrammarGradeResponse,
  TermGradeRequest,
  TermGradeResponse,
  VocabGradeRequest,
  VocabGradeResponse,
} from '../../api/_lib/schemas';
import { callAi } from '@/lib/aiClient';
import { getAppSetting, useAppSetting } from './appSettings';
import { useOnline } from '@/lib/useOnline';
import { isGuestCode } from '../../api/_lib/guestCode';

export type { GrammarGradeRequest, GrammarGradeResponse, TermGradeRequest, TermGradeResponse, VocabGradeRequest, VocabGradeResponse };

/** ready = KI kann bewerten; off = abgeschaltet oder kein Code ⇒ Selbsteinschätzung */
export type AiAvailability = 'ready' | 'offline' | 'off';

export function useAiAvailability(): AiAvailability {
  const code = useAppSetting('accessCode');
  const enabled = useAppSetting('aiGrading');
  const online = useOnline();
  if (!enabled || !code) return 'off';
  return online ? 'ready' : 'offline';
}

/** Gast-Code gespeichert? Dann ist die KI-Erstellung (Assistent, Vorschläge) gesperrt – der Server lehnt sie ohnehin ab. */
export function useGuestAccess(): boolean {
  const code = useAppSetting('accessCode');
  return !!code && isGuestCode(code);
}

export const gradeVocab = async (r: VocabGradeRequest) => callAi<VocabGradeResponse>('/api/grade/vocab', await getAppSetting('accessCode'), r);
export const gradeTerm = async (r: TermGradeRequest) => callAi<TermGradeResponse>('/api/grade/term', await getAppSetting('accessCode'), r);
export const gradeGrammar = async (r: GrammarGradeRequest) =>
  callAi<GrammarGradeResponse>('/api/grade/grammar', await getAppSetting('accessCode'), r);
export const pingAi = (code: string) => callAi<{ ok: true }>('/api/ping', code, undefined, 10_000);
