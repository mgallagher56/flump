import { COUNTRY_CODES, DEFAULT_COUNTRY, isCountryCode } from "@flump/api-contract";
import type { CountryCode } from "@flump/api-contract";

type Env = Record<string, string | undefined>;

/**
 * The countries a person may choose (plan "Opening Flump beyond the UK", owner 21 Dec 2026).
 * OPEN_COUNTRIES is a comma-separated list of COUNTRY_CODES; the UK is always open, so unset means
 * the UK only. Opening a country is the owner's call, after its legal pages, prices and store
 * listings exist. A code Flump does not know is refused at boot (env.schema.ts).
 */
export function openCountries(env: Env): ReadonlyArray<CountryCode> {
  const listed = new Set<string>(
    (env.OPEN_COUNTRIES ?? "")
      .split(",")
      .map((code) => code.trim().toUpperCase())
      .filter((code) => code !== ""),
  );
  listed.add(DEFAULT_COUNTRY);
  return COUNTRY_CODES.filter((code) => listed.has(code));
}

/** Whether OPEN_COUNTRIES names only codes Flump knows (blank and unset are fine). */
export function isValidOpenCountries(raw: string): boolean {
  return raw
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter((code) => code !== "")
    .every(isCountryCode);
}
