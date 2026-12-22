import { usesUkRules } from "@flump/api-contract";
import { createContext, useContext } from "react";

/**
 * The saved profile's country, provided by the app shell from the root loader (null when signed
 * out, or outside the shell such as in stories and component tests, which then read as the UK).
 */
export const CountryContext = createContext<string | null>(null);

/** The person's country, or null when not known. */
export function useCountry(): string | null {
  return useContext(CountryContext);
}

/**
 * Whether the UK parts of shared pages show for this person: worked-out take-home pay, ISAs,
 * student loans, the UK debt calculators and tax year lines. Decided by the profile's country
 * alone (`COUNTRIES[country].ukRules`). What a person saved while in the UK is kept, only not shown.
 */
export function useUkRules(): boolean {
  return usesUkRules(useCountry());
}
