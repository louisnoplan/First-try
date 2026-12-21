/** Stellschrauben der Lernlogik (siehe docs/PLAN.md, Abschnitt 5). */
export const SRS = {
  /** Richtige MC-Antworten in Folge bis zur Stufe „Schreiben“ */
  mcToWrite: 2,
  /** Richtige Schreib-Antworten bis zur Wiederholungsphase */
  writeToReview: 3,
  /** Falsche Schreib-Antworten in Folge ⇒ zurück zu MC */
  writeFailsToDemote: 2,
  /** Ab diesem Score gilt eine Schreib-Antwort als richtig */
  writeCorrectScore: 7,
  /** Score < 3 so oft in Folge in der Wiederholung ⇒ zurück zu „Schreiben“ */
  reviewFailsToDemote: 2,
  reviewBadScore: 3,
  /** Unter diesem Score kommt die Karte in derselben Runde nochmal */
  requeueBelow: 5,
  /** Ab diesem Score wachsen die Abstände */
  goodScore: 8,
  /** Feste Abstände der ersten erfolgreichen Wiederholungen (Tage) */
  ladder: [3, 7, 14],
  /** Auswendig-Themen (Grammatik „memo“): kürzere Abstände, langsameres Wachstum, Obergrenze */
  memoLadder: [2, 4, 8],
  memoMaxGrowth: 1.8,
  memoMaxIntervalDays: 60,
  initialEase: 2.3,
  minEase: 1.3,
  maxEase: 3.0,
  maxIntervalDays: 180,
  /** ±10 % Zufallsstreuung ab 7 Tagen, damit nicht alles am selben Tag fällig wird */
  fuzzFrom: 7,
  fuzz: 0.1,
  /** Vokabeln: so viele DE→EN-Abfragen je EN→DE-Abfrage (2 ⇒ DE→EN, DE→EN, EN→DE, …) */
  deToEnPerCycle: 2,
} as const;
