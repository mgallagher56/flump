import { usesUkRules } from "@flump/finance-engine/uk-rules";
import { z } from "zod";
import type { FeatureKey } from "./features.js";

/**
 * The countries Flump knows (plan "Opening Flump beyond the UK", owner 21 Dec 2026). Each person has
 * one country, and their currency follows from it: one currency per person, never converted.
 * Knowing a country does not open it: the backend's OPEN_COUNTRIES says which ones a person may
 * choose (GB always). Ireland is the first country after the UK; it stays closed until the owner
 * opens it after the UK launch.
 */
export const COUNTRY_CODES = ["GB", "IE"] as const;

export const CountryCode = z.enum(COUNTRY_CODES);
export type CountryCode = z.infer<typeof CountryCode>;

export interface CountryFacts {
  /** The name as Flump says it. */
  name: string;
  /** The ISO 4217 currency every amount of a person in this country is in. */
  currency: string;
  /** Whether Flump's UK tax, pension and property rules apply to people here. */
  ukRules: boolean;
}

export const COUNTRIES: Readonly<Record<CountryCode, CountryFacts>> = {
  GB: { name: "United Kingdom", currency: "GBP", ukRules: usesUkRules("GB") },
  IE: { name: "Ireland", currency: "EUR", ukRules: usesUkRules("IE") },
};

export { usesUkRules };

/** The country of every person who has not chosen one, and of everyone before 21 Dec 2026. */
export const DEFAULT_COUNTRY: CountryCode = "GB";

export function isCountryCode(value: unknown): value is CountryCode {
  return typeof value === "string" && (COUNTRY_CODES as ReadonlyArray<string>).includes(value);
}

/**
 * The areas closed to anyone whose country does not use UK rules, whatever their rollout state.
 * - Built on UK rules for good: selfAssessment, pension, retirement, mortgageEstimates,
 *   calculators, and bankSync (its providers are UK ones).
 * - Closed until someone decides to open it: ask. Its prompts and word list fit every country, but
 *   three things must be done first: the paid `eval:ask` re-run on them, a solicitor view that
 *   covers the country, and a DPIA that does (docs/legal/dpia-ask.md rests on UK GDPR).
 * `plus` is never listed: a closed `plus` area means the free limits are not enforced
 * (PlanService), so closing it would lift the paywall rather than close Flump Plus. Prices and VAT
 * for a country (step 8) must exist before that country opens.
 * Money guides have no rollout area; they are signed-out pages for the UK.
 */
export const UK_ONLY_FEATURES: ReadonlyArray<FeatureKey> = [
  "calculators",
  "mortgageEstimates",
  "pension",
  "retirement",
  "selfAssessment",
  "bankSync",
  "ask",
];

/** Whether an area can be on for a person in `country` (an unknown country counts as the UK). */
export function featureAllowedInCountry(key: FeatureKey, country: string): boolean {
  const facts = isCountryCode(country) ? COUNTRIES[country] : COUNTRIES[DEFAULT_COUNTRY];
  return facts.ukRules || !UK_ONLY_FEATURES.includes(key);
}
