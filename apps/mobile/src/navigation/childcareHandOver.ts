/**
 * The childcare calculator's hand-over to Budget: its cost a month, held in memory until Budget's
 * add sheet opens and takes it, once (as `payRiseHandOver.ts`). An amount never travels in the
 * route, since a `flump://budget` link can carry anything. Nothing is stored or sent until the
 * person saves the sheet.
 */

/** How long a hand-over waits for Budget to open before it is dropped, in milliseconds. */
export const CHILDCARE_HAND_OVER_MS = 60_000;

let pending: { monthly: number; at: number } | undefined;

/** The calculator leaves its cost a month, right before it opens Budget's add sheet. */
export function leaveChildcareHandOver(monthly: number): void {
  pending = { monthly, at: Date.now() };
}

/** The cost left for Budget, if any, without taking it: React may render the page more than once. */
export function peekChildcareHandOver(): number | undefined {
  if (pending && Date.now() - pending.at > CHILDCARE_HAND_OVER_MS) {
    pending = undefined;
  }
  return pending?.monthly;
}

/** Budget has taken it, or dropped the request: the next one finds nothing. */
export function clearChildcareHandOver(): void {
  pending = undefined;
}
