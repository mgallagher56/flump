import { DEFAULT_CURRENCY } from "@flump/format";

/**
 * The countries Flump knows (plan "Opening Flump beyond the UK", owner 21 Dec 2026). Each person has
 * one country, and their currency follows from it: one currency per person. A person's own
 * amounts are never converted; only what a household shares is (`household-currency.ts`).
 * Knowing a country does not open it: the backend's OPEN_COUNTRIES says which ones a person may
 * choose (GB always). Ireland is the first country after the UK; it stays closed until the owner
 * opens it after the UK launch.
 *
 * The table lives here, the lowest package that reads it (the take-home selector does), and
 * `@flump/api-contract` exports the same names for everything above.
 */
export const COUNTRY_CODES = ["GB", "IE"] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];

export interface CountryFacts {
  /** The name as Flump says it. */
  name: string;
  /** The ISO 4217 currency every amount of a person in this country is in. */
  currency: string;
  /** Whether Flump's UK tax, pension and property rules apply to people here. */
  ukRules: boolean;
}

export const COUNTRIES: Readonly<Record<CountryCode, CountryFacts>> = {
  GB: { name: "United Kingdom", currency: DEFAULT_CURRENCY, ukRules: true },
  IE: { name: "Ireland", currency: "EUR", ukRules: false },
};

/** The country of every person who has not chosen one, and of everyone before 21 Dec 2026. */
export const DEFAULT_COUNTRY: CountryCode = "GB";

export function isCountryCode(value: unknown): value is CountryCode {
  return typeof value === "string" && (COUNTRY_CODES as ReadonlyArray<string>).includes(value);
}

/**
 * Whether Flump's UK rules apply to a person in `country`. A country not saved or not known counts
 * as the UK, so a profile that has not been read yet never hides anything.
 */
export function usesUkRules(country: string | null | undefined): boolean {
  return COUNTRIES[isCountryCode(country) ? country : DEFAULT_COUNTRY].ukRules;
}
