import { createContext } from "react";
import type { ReactElement } from "react";

/**
 * The iOS app switcher cover while it is on, else null (E12 S18 security review). `SessionGate`
 * draws it over the signed-in shell and provides it here, because an open React Native `Modal` is a
 * window of its own above the shell: `SheetModal` draws the same cover inside the sheet, so a
 * sheet's figures never show in the app switcher snapshot.
 */
export const SwitcherCoverContext = createContext<ReactElement | null>(null);
