import { displayCurrency, setDisplayCurrency } from "@flump/format";
import { Fragment, useEffect } from "react";
import type { ReactNode } from "react";
import { useProfile } from "../../data/profile";

/**
 * Writes every amount in the signed-in app in the person's own currency, from the cached profile
 * (it sends no read of its own). Set while rendering, before any screen below renders, and the
 * screens are keyed on it, so a change of country draws every figure again. Leaving the signed-in
 * app goes back to the default, so the next person on this phone never sees the last one's.
 */
export function DisplayCurrencyProvider({ children }: { children: ReactNode }) {
  const profile = useProfile({ enabled: false }).data;
  setDisplayCurrency(profile?.currency);
  const currency = displayCurrency();
  useEffect(() => {
    setDisplayCurrency(currency);
    return () => setDisplayCurrency(null);
  }, [currency]);
  return <Fragment key={currency}>{children}</Fragment>;
}
