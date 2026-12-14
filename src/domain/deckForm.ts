import { z } from 'zod';
import { isValidDateString } from './dates';

export const NEW_PER_DAY_MIN = 1;
export const NEW_PER_DAY_MAX = 200;

/** Validierung des Stapel-Formulars (Anlegen und Bearbeiten). */
export const deckFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Bitte gib einen Namen ein.')
    .max(100, 'Der Name darf höchstens 100 Zeichen lang sein.'),
  description: z.string().trim().max(500, 'Die Beschreibung darf höchstens 500 Zeichen lang sein.'),
  targetDate: z
    .string()
    .refine((s) => s === '' || isValidDateString(s), 'Bitte ein gültiges Datum wählen.'),
  newPerDay: z
    .number({ error: 'Bitte eine Zahl eingeben.' })
    .int('Bitte eine ganze Zahl eingeben.')
    .min(NEW_PER_DAY_MIN, `Mindestens ${NEW_PER_DAY_MIN}.`)
    .max(NEW_PER_DAY_MAX, `Höchstens ${NEW_PER_DAY_MAX}.`),
});

export type DeckFormValues = z.input<typeof deckFormSchema>;
export type DeckFormErrors = Partial<Record<keyof DeckFormValues, string>>;

export function validateDeckForm(
  values: DeckFormValues,
): { ok: true; data: z.output<typeof deckFormSchema> } | { ok: false; errors: DeckFormErrors } {
  const r = deckFormSchema.safeParse(values);
  if (r.success) return { ok: true, data: r.data };
  const errors: DeckFormErrors = {};
  for (const issue of r.error.issues) {
    const key = issue.path[0] as keyof DeckFormValues;
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}
