/** Zufallszahlen-Generator-Typ: liefert Werte in [0, 1). In Tests deterministisch. */
export type Rng = () => number;

/** Deterministischer Generator (Mulberry32) – für reproduzierbare Tests. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates-Mischen (gibt eine neue Liste zurück). */
export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const randomInt = (min: number, max: number, rng: Rng = Math.random) => min + Math.floor(rng() * (max - min + 1));

/** Zufälliges Element (undefined bei leerer Liste). */
export const pickOne = <T>(list: readonly T[], rng: Rng = Math.random): T | undefined =>
  list.length ? list[Math.floor(rng() * list.length)] : undefined;
