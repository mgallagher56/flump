/** The countries Flump knows that do not use UK tax, pension and property rules. */
const COUNTRIES_WITHOUT_UK_RULES: ReadonlySet<string> = new Set(["IE"]);

/**
 * Whether UK rules and UK names (council tax, ISA tax rates) apply to a person in `country`. An
 * unknown or missing country counts as the UK, as every person was before 21 December 2026.
 */
export function usesUkRules(country: string | null | undefined): boolean {
  return !COUNTRIES_WITHOUT_UK_RULES.has(country ?? "");
}
