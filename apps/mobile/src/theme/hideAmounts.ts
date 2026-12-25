/**
 * Hide amounts (E12 S18 rulings 1 and 3), as plain React contexts with no store behind them, so
 * `Money` and every component that draws a figure can read them and the signed-out calculators
 * reach no storage through them.
 *
 * - `HideAmountsContext`: whether amounts are hidden where this is read. Only Home,
 *   Clear view in its place and the Accounts list set it, from the choice below, so every other page, the check-in and every field
 *   being edited stay readable. Default: shown.
 * - `HideAmountsChoiceContext`: the switch on This phone. Provided inside `app/(app)` by
 *   `HideAmountsProvider`, which keeps it in the secure store; null anywhere else.
 */
import { createContext, useContext } from "react";

export interface HideAmountsValue {
  hidden: boolean;
}

export interface HideAmountsChoice {
  on: boolean;
  setOn: (next: boolean) => void;
}

const SHOWN: HideAmountsValue = { hidden: false };
const HIDDEN: HideAmountsValue = { hidden: true };

export const HideAmountsContext = createContext<HideAmountsValue>(SHOWN);

export const HideAmountsChoiceContext = createContext<HideAmountsChoice | null>(null);

/** True where amounts are drawn as the mask. */
export function useAmountsHidden(): boolean {
  return useContext(HideAmountsContext).hidden;
}

/** The switch on This phone, or null outside the signed-in shell. */
export function useHideAmountsChoice(): HideAmountsChoice | null {
  return useContext(HideAmountsChoiceContext);
}

/**
 * The value a screen that hides amounts (Home, the Accounts list) gives `HideAmountsContext`: the
 * person's choice, shown when there is none.
 */
export function useHideAmountsHere(): HideAmountsValue {
  return useContext(HideAmountsChoiceContext)?.on ? HIDDEN : SHOWN;
}
