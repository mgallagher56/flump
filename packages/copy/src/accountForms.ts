/**
 * The words of adding, changing and deleting an account, read by web (`AddEditAccountsDialog`,
 * `JointOwnershipFields`, `QuickBalanceUpdate`, `AccountsContainer`, the accounts route action and
 * `route-error.server.ts`) and the phone's account forms, so one edit here changes both. Words only
 * one app shows say so on their line. The labels that change with the account type (kind, rate,
 * monthly amount) come from the engine's shared field set, not from here.
 *
 * Web's number boxes refuse a figure outside their bounds as it is typed, so web never needs the
 * field errors; the phone's boxes take any text, so its form says what to change under the field.
 */
import { currencyWords, formatCurrency, formatDate, zeroAmount } from "@flump/format";
import { CONFLICT_MESSAGE } from "./conflict.js";

/** Under a past pot's monthly amount, which takes none. */
export const PAST_POT_MONTHLY =
  "Past pots take no regular payments. Their value can still change with investment returns.";

export const ACCOUNT_FORM = {
  /** The add form's title, its save button and the button that opens it. */
  addTitle: "Add account",
  editTitle: "Edit account",
  /** The account page's way into the form. */
  edit: "Edit",
  save: "Save",
  cancel: "Cancel",
  delete: "Delete",
  name: "Name",
  accountType: "Account type",
  balance: "Balance",
  owed: "Amount owed",
  notSet: "Not set",
  repaymentPlan: "Repayment plan",
  choosePlan: "Choose a plan",
  planRequired: "Choose a repayment plan",
  typeFlipsSign:
    "This turns the debt into something you own, so net worth this month and in every past month rises by twice its balance.",
  /** An ISA is a UK account, so it is not named outside the UK. */
  becomesSole: (ukRules: boolean) =>
    `${ukRules ? "An ISA or pension" : "A pension"} is held in one name, so this account will be saved as sole.`,
  ownership: "Ownership",
  yourShare: "Your share",
  /** The switch on a savings or investment account. */
  childMoney: "This is a child's money",
  childMoneyHint: "We show it apart and leave it out of your net worth and savings totals.",
  /** Under the same switch for a Junior ISA, where it is on and cannot be changed. */
  childMoneyJuniorIsa:
    "A Junior ISA belongs to the child, so we leave it out of your net worth and savings totals.",
  repaid: "How it is repaid (optional)",
  yearsLeft: "Years left (optional)",
  months: "Months",
  fixedRateEnds: "Fixed rate ends (optional)",
  whichProperty: "Which property is this mortgage on",
  notLinked: "Not linked",
  /** The name shown for a property with none. */
  propertyFallback: "Property",
  homeValue: "What your home is worth (optional)",
  propertyValue: "What the property is worth (optional)",
  /** Web shows it behind an info tip; the phone as the field's hint. */
  homeValueHint:
    "Your own estimate. We add it as your home, so you do not need a separate property account.",
  propertyValueHint: "Your own estimate. We add it as a rental property, linked to this mortgage.",
  creditLimit: "Credit limit (optional)",
  get creditLimitHint() {
    return `Your card or overdraft limit, even if the balance is ${formatCurrency(0)}.`;
  },
  promoEnds: "0% interest period ends (optional)",
  promoEndsHint: "When any 0% promotional interest period ends.",
  mortgageNotLinked:
    "We saved the property but could not link it to your mortgage. Edit the mortgage to choose it.",
  /** Refused with 412, the saved accounts read again. */
  conflict: CONFLICT_MESSAGE,
  /** Refused with 412 in a way the open home form can never save, whatever is pressed. */
  homeConflict:
    "We did not save this because the home or its mortgage was changed somewhere else. Close this form and open it again to make your change. What you typed here will not be kept.",
  /** An earlier save whose answer was lost had landed, and this form cannot carry on from it. */
  savedEarlier:
    "An earlier save did go through after all, so we have not saved this one. Close this form and check your accounts before you add or change anything. What you typed here will not be kept.",
  /** The type of an add was changed to or from a home after a save whose answer was lost. */
  saveUnheard:
    "Your last save may have gone through before you changed the account type, so we have not saved this one. Close this form and check your accounts before you add it. What you typed here will not be kept.",
} as const;

/**
 * The switch that says whether an account's money, debt or home is new, on every form that adds or
 * edits one (owner, 24 December 2026). On: it counts in earlier months too, so net worth does not
 * move. Off: its whole balance is a change this month.
 */
const HELD_BEFORE = {
  money: {
    had: "I already had this money",
    hint: "If so, we count it in your earlier months too, so your net worth does not jump. Turn this off if the money is new, such as a bonus.",
  },
  debt: {
    had: "I already owed this",
    hint: "If so, we count it in your earlier months too, so your net worth does not drop. Turn this off if the borrowing is new.",
  },
  home: {
    had: "I already owned this",
    hint: "If so, we count it in your earlier months too, so your net worth does not jump. Turn this off if you have just bought it.",
  },
  owedToYou: {
    had: "I was already owed this",
    hint: "If so, we count it in your earlier months too, so your net worth does not jump. Turn this off if you have just lent it.",
  },
} as const;

/** The switch's label and hint: about this month when adding, about when it was added when editing. */
export const heldBeforeWords = (
  kind: keyof typeof HELD_BEFORE,
  editing: boolean,
): { label: string; hint: string } => ({
  label: `${HELD_BEFORE[kind].had} before ${editing ? "I added it" : "this month"}`,
  hint: HELD_BEFORE[kind].hint,
});

/** What a failed save says, by the kind of failure. */
export const SAVE_FAILED = {
  unavailable: "We could not reach Flump. Check your connection and try again.",
  server: "That did not work because of a problem on our side. Try again in a moment.",
  "bad-response": "That did not work because of a problem on our side. Try again in a moment.",
  "not-found": "We could not find that. It may have been deleted.",
  /** The save reached an area that is not open to this person (rollout flags). */
  "area-closed": "We did not save this because that part of Flump is not open to you yet.",
  forbidden: "Your account does not have permission to do that.",
  "rate-limited":
    "You have tried this a few times in a short while. Wait a little, then try again.",
  client: "We could not save that. Check the details and try again.",
  unauthorised: "Your session has ended. Sign in again.",
  /** Phone. A failure with no kind (no API client in a misconfigured build). */
  unknown: "That did not work because of a problem on our side. Try again in a moment.",
} as const;

/** Phone. What a failed save says for its kind; a kind this version does not know reads as unknown. */
export const saveFailedMessage = (kind: string): string =>
  (SAVE_FAILED as Readonly<Record<string, string>>)[kind] ?? SAVE_FAILED.unknown;

/** The delete confirmation: the dialog's title, its consequence and its button. */
export const DELETE_ACCOUNT = {
  title: (name: string) => `Delete ${name}?`,
  consequence:
    "Its balance history will be deleted too. This cannot be undone. To keep the history, close the account instead.",
  confirm: (name: string) => `Delete ${name}`,
  /** The name used for an account with none. */
  fallbackName: "this account",
} as const;

/**
 * Closing an account that is no longer used (a card paid off, a home sold): it leaves today's
 * figures and keeps its past months. Reopening puts it back.
 */
export const CLOSE_ACCOUNT = {
  open: "Close account",
  title: (name: string) => `Close ${name}?`,
  get consequence() {
    const zero = zeroAmount();
    return `Its balance and monthly amount go to ${zero} today. Any budget line linked to it goes to ${zero} and is unlinked. Its past months stay in your net worth history. You can reopen it later, starting from ${zero}.`;
  },
  /** The same, for an account the person shares with their household: closing ends the sharing. */
  get sharedConsequence(): string {
    return `${CLOSE_ACCOUNT.consequence} It also stops being shared with your household, and stays private if you reopen it.`;
  },
  confirm: "Close account",
  closing: "Closing…",
  /** On the closed account's page, under its figure. */
  closedLine: (closedOn: string) =>
    `Closed on ${formatDate(closedOn)}. Its past months stay in your net worth history. To delete it, reopen it first.`,
  reopen: "Reopen account",
  reopening: "Reopening…",
  /** Read out once each is done. */
  closedDone: "Account closed",
  reopenedDone: "Account reopened",
  /** The list of closed accounts, under the open ones. */
  listTitle: "Closed accounts",
  listDescription: "Their past months stay in your net worth history.",
  listSummary: (count: number) => `${count} ${count === 1 ? "account" : "accounts"}`,
  listNoun: { one: "closed account", other: "closed accounts" },
  rowDetail: (closedOn: string) => `Closed on ${formatDate(closedOn)}`,
  /** The one button on a row of that list, and its name for a screen reader. */
  rowReopen: "Reopen",
  rowReopenName: (name: string) => `Reopen ${name}`,
  rowReopened: (name: string) => `${name} reopened`,
  /** Said with it, as a reopened account does not get its old balance back. */
  get rowReopenedNext() {
    return `Its balance is ${zeroAmount()} until you update it.`;
  },
} as const;

/** Updating one balance where it is shown. */
export const QUICK_BALANCE = {
  openBalance: "Update balance",
  openOwed: "Update amount owed",
  fieldBalance: "New balance",
  fieldOwed: "Amount owed now",
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  /** Web. */
  get owedBelowZero() {
    return `Enter an amount owed of ${zeroAmount()} or more.`;
  },
} as const;

/** Phone: what to change in a field, under it, before anything is sent. */
export const FIELD_ERRORS = {
  name: "Enter a name for this account.",
  balance: "Enter the balance. Use 0 if it is empty.",
  owed: "Enter the amount owed. Use 0 if nothing is owed.",
  get amount() {
    return `Enter an amount in ${currencyWords()}, such as 250 or 250.50.`;
  },
  /** The contract's money limit, the same as the backend's. */
  get tooLarge() {
    return `Enter an amount below ${formatCurrency(10_000_000_000)}.`;
  },
  get owedBelowZero() {
    return `An amount owed cannot be below ${formatCurrency(0)}. Enter it without a minus sign.`;
  },
  get belowZero() {
    return `This amount cannot be below ${formatCurrency(0)}. Enter it without a minus sign.`;
  },
  rate: "Enter a percentage from 0 to 100.",
  share: "Enter your share as a whole percentage from 1 to 99.",
  years: "Enter a number of years from 0 to 50.",
  months: "Enter a number of months from 0 to 11.",
  date: "Enter a real date, such as 31 3 2027.",
} as const;

/** Phone: the line at the top of the form when a field needs changing. */
export const FIX_FIELDS = "Some details need changing. Each one says what to change.";
