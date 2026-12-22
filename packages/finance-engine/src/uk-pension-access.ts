/**
 * The normal minimum pension age: the usual minimum age for taking a personal or workplace pension.
 * The one home for the ages, the date they change and how a birth year maps to one. No State
 * Pension age here: that is the age the user types.
 *
 * Finance Act 2004 s.279(1), as substituted by Finance Act 2022 s.10: 55 before 6 April 2028, 57 on
 * and after it. Protected pension ages, ill health and the police, fire and armed forces schemes
 * are exceptions this estimate cannot see, so every surface says "usual". Working and sources:
 * `packages/finance-engine/docs/tax-sources/pension-access-age.md`.
 */
export interface UkPensionAccessRules {
  /** The minimum age before `risesOn`. */
  ageBefore: number;
  /** The minimum age on and after `risesOn`. */
  ageFrom: number;
  /** ISO date the age rises. */
  risesOn: string;
  /** When an independent decider last read the sources (ISO date), and who. */
  checkedOn: string;
  checkedBy: string;
}

export const UK_PENSION_ACCESS_RULES: UkPensionAccessRules = {
  ageBefore: 55,
  ageFrom: 57,
  risesOn: "2028-04-06",
  checkedOn: "2026-12-22",
  checkedBy: "fable-decider",
};

const RISE_YEAR = Number(UK_PENSION_ACCESS_RULES.risesOn.slice(0, 4));

/**
 * The age a whole-year estimate counts pensions from, for a birth year.
 *
 * Someone who turns 57 in or before the year the age rises (born 1971 or earlier) can take a
 * pension from 55. Anyone born later gets 57: a person born in 1972 can take one from 55 for some
 * months, then not again until 57, so 57 is the age from which access does not stop.
 */
export function pensionAccessAgeForBirthYear(birthYear: number): number {
  const { ageBefore, ageFrom } = UK_PENSION_ACCESS_RULES;
  return birthYear + ageFrom <= RISE_YEAR ? ageBefore : ageFrom;
}

/**
 * What a whole-year estimate cannot show for people whose 55th to 57th birthdays fall around the
 * change: "gapBefore57" (counted from 55, may be stopped for some months), "windowAt55" (counted
 * from 57, may be able to take one before the change), or null for everyone else.
 */
export function pensionAccessChangeNote(birthYear: number): "gapBefore57" | "windowAt55" | null {
  const { ageBefore, ageFrom } = UK_PENSION_ACCESS_RULES;
  if (birthYear + ageFrom === RISE_YEAR) {
    return "gapBefore57";
  }
  return birthYear + ageFrom > RISE_YEAR && birthYear + ageBefore <= RISE_YEAR
    ? "windowAt55"
    : null;
}
