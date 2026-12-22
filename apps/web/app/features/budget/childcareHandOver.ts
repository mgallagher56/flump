/**
 * The childcare calculator's hand-over to Budget: its cost a month, held in this tab's memory until
 * Budget opens and takes it, once. An amount never travels in the address, where it would be kept in
 * the browser's history, and nothing is saved until the person saves the form Budget opens.
 */

/** Budget's own link to its add form, so a lost hand-over (a reload) still opens somewhere useful. */
const BUDGET_ADD_PATH = "/app/budget?add=1";

/** How long a hand-over waits for Budget to open before it is dropped, in milliseconds. */
export const CHILDCARE_HAND_OVER_MS = 60_000;

let pending: { monthly: number; at: number } | undefined;

/** Leaves the monthly cost for Budget, then opens Budget. Runs in the browser only, on a press. */
export function openBudgetWithChildcare(
  navigate: (to: string) => void | Promise<void>,
  monthly: number,
): void {
  pending = { monthly, at: Date.now() };
  void navigate(BUDGET_ADD_PATH);
}

/** The cost left for Budget, if any, without taking it (an effect may run twice). */
export function peekChildcareHandOver(): number | undefined {
  if (pending && Date.now() - pending.at > CHILDCARE_HAND_OVER_MS) {
    pending = undefined;
  }
  return pending?.monthly;
}

/** Budget has taken it: the next visit finds nothing. */
export function clearChildcareHandOver(): void {
  pending = undefined;
}
