/**
 * The shared check-in (E34 C5): a joint account's step in the monthly check-in, web and phone. Says
 * nothing of whether or when the other person checked in (G4), and never suggests which account is
 * the same one.
 */
export const HOUSEHOLD_CHECK_IN = {
  /** Opens the choice; the account's name follows for a screen reader. */
  match: "Match a shared account",
  changeMatch: "Change match",
  label: "Same account as",
  hint: "Choose the joint account shared with you that is the same one as this. Only you can see the match. Your balance changes only when you save it.",
  none: "Not matched",
  save: "Save match",
  matchedTo: (name: string): string => `Matched to ${name}`,
  /** `money` as the check-in writes it: "Use £212,000 from your household". */
  takeBalance: (money: string): string => `Use ${money} from your household`,
  failed: "We could not save the match. Nothing has changed. Try again.",
  unconfirmed: "We could not confirm the match was saved. Check it, then try again if needed.",
  /** The save failed and nothing is left to match, so there is no control to try again with. */
  nothingToMatch:
    "We could not confirm the match. Open the check-in again to see the accounts shared with you.",
} as const;
