import {
  COUNTRIES,
  COUNTRY_CODES,
  DEFAULT_COUNTRY,
  isCountryCode,
  usesUkRules,
} from "@flump/finance-engine/countries";
import type { CountryFacts } from "@flump/finance-engine/countries";
import { z } from "zod";
import type { FeatureKey } from "./features.js";
import type { SettingsSwitchKey } from "./intro.js";

// The country table is the engine's (its take-home selector reads it); this package adds the wire
// schema and the areas each country leaves out, and is where the apps import all of it from.
export { COUNTRIES, COUNTRY_CODES, DEFAULT_COUNTRY, isCountryCode, usesUkRules };
export type { CountryFacts };

export const CountryCode = z.enum(COUNTRY_CODES);
export type CountryCode = z.infer<typeof CountryCode>;

/**
 * The areas closed to anyone whose country does not use UK rules, whatever their rollout state.
 * - Built on UK rules for good: selfAssessment, pension, retirement, mortgageEstimates,
 *   calculators, parentalLeave (UK statutory pay), bankSync (its providers are UK ones), receiptReading
 *   (it fills in Self Assessment expenses), taxPot (it rests on the Self Assessment bill),
 *   helpSignposts (GOV.UK links), overpayBesidePension (UK pension tax relief) and allowances (UK tax
 *   allowances).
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
  "parentalLeave",
  "receiptReading",
  "taxPot",
  "helpSignposts",
  "overpayBesidePension",
  "allowances",
];

/** Whether an area can be on for a person in `country` (an unknown country counts as the UK). */
export function featureAllowedInCountry(
  key: FeatureKey,
  country: string | null | undefined,
): boolean {
  return usesUkRules(country) || !UK_ONLY_FEATURES.includes(key);
}

/**
 * The section switches built on UK rules: Pension and retirement, Self Assessment, and buy to let,
 * whose rent and yield come from Self Assessment records. Cards and loans, and Property and
 * mortgage, work anywhere, so they stay.
 */
export const UK_ONLY_SECTION_SWITCHES: ReadonlyArray<SettingsSwitchKey> = [
  "pension",
  "tax",
  "landlord",
];

/** Whether a section switch is offered to a person in `country`. */
export function sectionSwitchAllowedInCountry(
  key: SettingsSwitchKey,
  country: string | null | undefined,
): boolean {
  return usesUkRules(country) || !UK_ONLY_SECTION_SWITCHES.includes(key);
}
