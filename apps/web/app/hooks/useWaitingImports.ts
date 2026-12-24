import { createContext, useContext } from "react";

/** How many imports wait for this person's review, provided by the app shell. */
export const WaitingImportsContext = createContext(0);

export const useWaitingImports = (): number => useContext(WaitingImportsContext);
