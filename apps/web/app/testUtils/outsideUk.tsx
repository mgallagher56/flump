import type { FC, ReactNode } from "react";
import { CountryContext } from "~/hooks/useUkRules";

/** A render wrapper for a person outside the UK (Ireland). With no wrapper a test reads as the UK. */
export const OutsideUk: FC<{ children: ReactNode }> = ({ children }) => (
  <CountryContext.Provider value="IE">{children}</CountryContext.Provider>
);
