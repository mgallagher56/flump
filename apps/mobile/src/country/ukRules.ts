import { usesUkRules } from "@flump/api-contract";
import { createContext, useContext } from "react";

/**
 * The saved profile's country, as web's `CountryContext`. Null while it is not read, or outside the
 * signed-in app (the calculators, the gallery, component tests), which then reads as the UK. It
 * imports no saved data, so the signed-out calculators can reach it; `CountryProvider` fills it.
 */
export const CountryContext = createContext<string | null>(null);

/**
 * Whether the UK parts of shared pages show for this person (web's `useUkRules`): worked-out
 * take-home pay, ISAs, student loans, the UK debt links and tax year lines. Decided by the profile's
 * country alone. What a person saved while in the UK is kept, only not shown.
 */
export function useUkRules(): boolean {
  return usesUkRules(useContext(CountryContext));
}
