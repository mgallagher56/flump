import { DATES } from "@flump/copy/budget";
import { DUE_MONTHS, ONCE_OPTION } from "@flump/copy/budgetBills";
import { PAYMENT_DAY } from "@flump/copy/budgetPayments";
import { deviceNoun, thisDevice } from "@flump/copy/device";
import { TAX_POT } from "@flump/copy/taxPot";

/**
 * The words around saved figures shown offline (E12 S7). Neutral, en-GB, and true: the time is
 * when Flump last sent them, never when the app opened.
 */
export const SAVED_FIGURES = {
  /** `when` from `formatRelativeTime`: "just now", "2 hours ago", "yesterday". */
  lastUpdated: (when: string) => `You are offline. These figures were last updated ${when}.`,
  changes: "Changes need a connection.",
  tryAgain: "Try again",
} as const;

/**
 * On a form left open when the connection drops (E12 S7 follow-up): what was typed stays, and Save
 * works again once Flump answers. "Reconnect", as the copy guide says it. No blame and no alarm.
 */
export const SAVE_NEEDS_CONNECTION =
  "Saving needs a connection. What you typed stays here, so you can save it once you reconnect.";

/**
 * Edits kept on the phone while offline and sent once Flump answers (11 December 2026). Never
 * "sync" (copy guide 6.2): the change is "not sent yet", then "sent".
 */
export const OFFLINE_EDITS = {
  /** In the saved figures notice, replacing "Changes need a connection." on pages that keep them. */
  get someKept() {
    return `Some changes need a connection. Others are kept on ${thisDevice()} until you reconnect.`;
  },
  /** How many edits wait, in the same notice. */
  waiting: (count: number) =>
    count === 1
      ? "1 change is not sent yet. It is sent when you reconnect."
      : `${count} changes are not sent yet. They are sent when you reconnect.`,
  /** In place of an account's name: it may be deleted, or too new for this phone to have it. */
  get accountNotListed() {
    return `An account not listed on ${thisDevice()}`;
  },
  /** On a form opened offline: Save works and keeps the change here. */
  get formNote() {
    return `You are offline. Saving keeps this change on your ${deviceNoun()} and sends it when you reconnect.`;
  },
  /**
   * On the check-in opened offline. Its own words: it saves several answers, and "keep" is already
   * the check-in's word for leaving a figure as it is.
   */
  get checkInNote() {
    return `You are offline. Your answers are saved on ${thisDevice()} and sent when you reconnect.`;
  },
  /** On the finished check-in while its answers are still on this phone. */
  get checkInWaiting() {
    return `Your answers are saved on ${thisDevice()}. They are sent once Flump can be reached.`;
  },
  /** Beside a row with a change not sent yet. */
  notSent: "Not sent yet",
  /** After a save kept here: offline, or online while Flump does not answer, so true in both. */
  get kept() {
    return `Saved on ${thisDevice()}. It is sent once Flump can be reached.`;
  },
  /** Above the changes that need the person, online or offline. */
  checkTitle: "Changes to check",
  /**
   * The messages below take a row's name, or one of the `this...` names, always mid-sentence and
   * never as the subject of a verb, so a lower-case name or a plural one reads correctly.
   */
  clash: (what: string) => `Another device also saved a change to ${what}. Choose which to keep.`,
  get onThisPhone() {
    return `On ${thisDevice()}`;
  },
  savedElsewhere: "Saved on another device",
  get keepMine() {
    return `Keep the version on ${thisDevice()}`;
  },
  keepTheirs: "Keep the version from the other device",
  gone: (what: string) => `Another device deleted ${what}, so this change cannot be sent.`,
  /** A cost kept for a Split costs group the person is no longer in. */
  groupGone: (what: string) =>
    `Flump could not add ${what}, because its group was deleted or you have left it.`,
  costRefused: (what: string, amount: string) =>
    `Flump could not add ${what} (${amount}), because the group changed after you typed it. Open the group to see what is there now. You can then add it again.`,
  costMaybeAdded: (what: string) =>
    `We cannot tell if Flump added ${what} to its group. Check the group, then choose.`,
  refused: (what: string) =>
    `Flump could not save this change to ${what}. Nothing has changed. Make the change again to fix it.`,
  maybeSaved: (what: string) =>
    `We cannot tell if Flump added ${what} before the connection dropped. Check the list, then choose.`,
  /** A later change to a row whose add the person said was already there. */
  unmatched: (what: string) =>
    `Flump already has ${what}, so this later change cannot be sent. Remove it here, then make the change again in the list.`,
  addAgain: "Add it again",
  alreadyThere: "It is already there",
  discard: "Remove this change",
  /** Above the page: how many changes wait for the person's choice. */
  toCheck: (count: number) =>
    count === 1
      ? `1 change made on ${thisDevice()} needs you to choose what happens to it.`
      : `${count} changes made on ${thisDevice()} need you to choose what happens to them.`,
  checkThem: "Choose now",
  closeCheck: "Close",
  /**
   * What a change is to, when its row has no name on this phone: lower case, as the messages above
   * always put the name mid-sentence.
   */
  thisEntry: "this budget entry",
  thisAccount: "this account",
  thisProfile: "your pay and profile details",
  thisPlan: "your retirement plan",
  thisWorkLog: "this work log entry",
  thisCost: "this cost",
  /** `month` as "November 2026". */
  thisCheckIn: (month: string | null) => (month ? `your ${month} check-in` : "your check-in"),
  thisEarlierMonth: (month: string) => `your ${month} balances`,
  /** The accounts left out of the retirement plan, as a clash shows them: how many. */
  accountsLeftOut: (count: number) => (count === 1 ? "1 account" : `${count} accounts`),
  /** A list or group of values a clash cannot spell out. */
  otherValue: "Other values",
  /** The retirement plan's target when it comes from budget lines. */
  targetFromBudget: "From budget lines",
  /** Any other field. */
  otherField: "Other details",
  none: "None",
  essential: "Essential",
  flexible: "Flexible",
  moneyIn: "Money in",
  moneyOut: "Money out",
  on: "On",
  off: "Off",
  sole: "Sole",
  joint: "Joint",
  /** The sign-out confirmation, when edits wait. */
  signOutLoses: (count: number) =>
    count === 1
      ? `1 change on ${thisDevice()} is not sent yet. Signing out deletes it.`
      : `${count} changes on ${thisDevice()} are not sent yet. Signing out deletes them.`,
} as const;

/** The sign-out confirmation's words, led by what is lost when changes wait on this phone. */
/**
 * A row's short notes on one line, such as a linked source and "Not sent yet": the parts carry no
 * full stop, so they are joined by " · ", which a reader speaks as a comma. Null when none.
 */
export function rowNotes(parts: ReadonlyArray<string | null | undefined>): string | null {
  const shown = parts.filter((part): part is string => typeof part === "string" && part !== "");
  return shown.length > 0 ? shown.join(" · ") : null;
}

export const signOutWithWaiting = (waiting: number, message: string): string =>
  waiting > 0 ? `${OFFLINE_EDITS.signOutLoses(waiting)} ${message}` : message;

/** A clash's field names, as the forms name them. */
export const EDIT_FIELD_LABELS: ReadonlyMap<string, string> = new Map([
  ["name", "Name"],
  ["amount", "Amount"],
  ["frequency", "How often"],
  ["category", "Category"],
  ["startMonth", DATES.starts],
  ["endMonth", DATES.ends],
  ["amountChanges", DATES.changes],
  ["dueMonths", DUE_MONTHS.label],
  ["oneOff", ONCE_OPTION.label],
  ["paymentDay", PAYMENT_DAY.label],
  ["isEssential", "Essential spending"],
  ["isIncome", "Money in"],
  ["notes", "Notes"],
  ["childMoney", "A child's money"],
  ["heldBefore", "You had it before you added it"],
  ["balance", "Balance"],
  ["interestRate", "Interest rate"],
  ["monthlyContribution", "Monthly payment in"],
  ["creditLimit", "Credit limit"],
  ["promoZeroPercentUntil", "0% interest period ends"],
  ["termMonths", "Months left"],
  ["fixedRateEndDate", "Fixed rate ends"],
  ["ownership", "Ownership"],
  ["sharePercent", "Your share"],
  // Pay and profile details.
  ["firstName", "First name"],
  ["lastName", "Last name"],
  ["birthYear", "Year of birth"],
  ["annualSalary", "Yearly salary before tax"],
  ["payFrequency", "How often you are paid"],
  ["paidTwiceAMonth", "Paid twice a month"],
  ["payBasis", "Your pay is set by"],
  ["payDayAmount", "Pay each pay day before tax"],
  ["usualHoursAWeek", "Usual hours a week"],
  ["employmentType", "Employment type"],
  ["taxRegion", "Where you pay tax"],
  ["studentLoanPlans", "Student loan plan"],
  ["breathingRoomTargetMonths", "Breathing room target"],
  ["childBenefitChildren", "Children you get Child Benefit for"],
  ["taxPotAccountId", TAX_POT.account],
  ["taxPotPaymentsOnAccount", TAX_POT.paymentsIncluded],
  ["pensionPercent", "Your pension contribution"],
  ["pensionEmployerPercent", "Employer pension contribution"],
  ["isSalarySacrifice", "Salary sacrifice"],
  ["isSalarySacrificeEmployerNi", "Employer adds its National Insurance"],
  // The retirement plan.
  ["retirementAge", "Retirement age"],
  ["planToAge", "Plan until age"],
  ["target", "Your yearly target"],
  ["statePensionAge", "State Pension age"],
  ["statePensionAnnualForecastGbp", "State Pension forecast"],
  ["statePensionQualifyingYears", "National Insurance qualifying years"],
  ["growthRates", "Growth band"],
  ["inflationRate", "Inflation"],
  ["excludedAccountIds", "Accounts left out of the plan"],
  ["spendingSteps", "Spending that changes with age"],
  ["finalSalaryPensions", "Final salary or career average pensions"],
  // A work log entry.
  ["date", "Date worked"],
  ["description", "Work description"],
  ["hoursWorked", "Hours worked"],
  ["hourlyRate", "Hourly rate"],
  ["clientName", "Client name"],
]);
