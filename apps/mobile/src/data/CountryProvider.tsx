import type { ReactNode } from "react";
import { CountryContext } from "../country/ukRules";
import { useProfile } from "./profile";

/** Hands the profile's country to everything signed in, from the one cached profile answer. */
export function CountryProvider({ children }: { children: ReactNode }) {
  // Reads the cache only: the screens that need the profile ask for it, and this follows.
  const country = useProfile({ enabled: false }).data?.country ?? null;
  return <CountryContext.Provider value={country}>{children}</CountryContext.Provider>;
}
