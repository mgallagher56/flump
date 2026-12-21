import type { HouseholdRetirementMember } from "@flump/api-contract";
import { currencyWords, formatCurrency } from "@flump/format";

/**
 * Retirement for two on the phone (E34 C7, E33 S9): the Retirement screen's Me / Household switch
 * and its Household view, copied from web's `HouseholdViewSwitch`, `HouseholdRetirementView` and
 * the "Share my retirement estimate" switch in `WhatIShareSection`. Web's
 * `householdCopyParity.test.tsx` renders web's view and pins these words to it, through the
 * functions below (knip cannot see that test's import by path).
 *
 * The phone has no Settings household tab, so the person's own sharing switch sits in the
 * Household view, in place of web's "Manage what you share" link: the lines that name Settings on
 * web are the phone's own here. Nothing ever says whether the other person has a plan (G3), and the
 * other person's card never names a reason tied to where they live (their tax region).
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only.
 */

/** Web's `HouseholdViewSwitch`. */
export const HOUSEHOLD_SWITCH = {
  label: "Whose figures to show",
  me: "Me",
  household: "Household",
} as const;

/** The three growth cases, in web's order. */
export const HOUSEHOLD_CASES = [
  { key: "lower", label: "Lower" },
  { key: "middle", label: "Middle" },
  { key: "higher", label: "Higher" },
] as const;

/** Web's `HouseholdRetirementView` words, and the phone's own where marked. */
export const HOUSEHOLD_RETIREMENT = {
  noticeLead: "Unverified estimate.",
  emptyTitle: "No shared retirement estimates yet",
  /** Web's line without "in Settings": the switch is on this view. Phone only. */
  emptyDescription: "Each person chooses whether to share their retirement estimate.",
  estimatesTitle: "Shared estimates",
  estimatesDescription: "Estimated yearly income after tax in today's prices, shown per person.",
  alreadyRetired: "Already retired",
  statePension: "State Pension (before tax)",
  notIncluded: "Not included",
  perPersonTaxNote:
    "State Pension and income tax are worked out per person, not on a combined income.",
  laterRetirementNote:
    "You retire in different years. The combined figure starts from the later retirement age.",
  combinedTitle: "Combined estimate",
  combinedDescription:
    "Estimate of yearly income after tax in today's prices, once everyone shown has retired.",
  comparedWithTarget: "Compared with target",
  combinedUnavailable: "A combined figure could not be worked out from these estimates.",
  targetTitle: "Household target",
  targetDescription:
    "A shared yearly spending target after tax, in today's prices. Either member can set or clear it.",
  get targetLabel() {
    return `Yearly target after tax, in ${currencyWords()}`;
  },
  get targetInvalid() {
    return `Enter a yearly target of ${pounds(0)} or more.`;
  },
  saveTarget: "Save target",
  clearTarget: "Clear target",
  targetSaved: "Household target saved.",
  targetCleared: "Household target cleared.",
  /** Phone only: web shows the server's own error. */
  targetSaveFailed: "We could not save the household target. Nothing has changed. Try again.",
  /** Phone only: web's line says to reload the page. */
  loadErrorHeading: "We could not show the household retirement view",
  /** Read out while the household figures load. Phone only. */
  loading: "Loading the household retirement view",
  /** Phone only, in place of web's "Only estimates shared in Settings appear here." */
  sharedOnly: "Only estimates each person chooses to share appear here.",
} as const;

/** The person's own sharing switch, web's `WhatIShareSection` words and the phone's own line. */
export const HOUSEHOLD_SHARING = {
  title: "What you share",
  label: "Share my retirement estimate",
  /** Web's `SHARE_RETIREMENT_HINT`, word for word, then the phone's own line. */
  hint: "Shows your retirement age while it is ahead, your estimated yearly income after tax and your State Pension. The other person may be able to work out roughly how old you are from your retirement age. Never your accounts or budget. Figures only, never the details you entered. You can stop sharing at any time.",
  failed: "We could not change this. Nothing has changed. Try again.",
} as const;

const pounds = (value: number) => formatCurrency(value, undefined, { fractionDigits: 0 });

/** "£18,500 a year". */
export const yearlyPounds = (value: number) => `${pounds(value)} a year`;

/** "You", the other member's first name, else "The other person". */
export function memberName(
  addedBy: HouseholdRetirementMember["addedBy"],
  otherName: string | null,
): string {
  return addedBy === "you" ? "You" : (otherName ?? "The other person");
}

/** "Retires at 65", or "Already retired". */
export function memberAgeLine(member: HouseholdRetirementMember): string {
  return member.alreadyRetired || member.retirementAge === null
    ? HOUSEHOLD_RETIREMENT.alreadyRetired
    : `Retires at ${member.retirementAge}`;
}

/** What a member's income figures are: from when, and whether their State Pension is in them. */
export function memberIncomeBasisLine(
  member: HouseholdRetirementMember,
  singleSharer: boolean,
): string {
  const whose = member.addedBy === "you" ? "your" : "their";
  const whenPart = singleSharer ? `from ${whose} retirement` : "once both of you have retired";
  const statePensionPart = member.includesStatePension
    ? `Includes ${whose} State Pension.`
    : `Does not include ${whose} State Pension.`;
  return `Yearly income after tax ${whenPart}. ${statePensionPart}`;
}

/**
 * Why a member's income is not shown. The other person's card never names a reason tied to where
 * they live (their tax region).
 */
export function memberIncomeUnavailableLine(
  member: HouseholdRetirementMember,
  singleSharer: boolean,
): string {
  const whoseCapitalised = member.addedBy === "you" ? "Your" : "Their";
  if (member.incomeUnavailable === "taxNotWorkedOut") {
    return member.addedBy === "you"
      ? "Your income after tax could not be worked out, for example because Scottish income tax rates are not covered yet."
      : "Their income after tax could not be worked out for this plan.";
  }
  if (singleSharer) {
    const whose = member.addedBy === "you" ? "your" : "their";
    return `${whoseCapitalised} plan has ended by ${whose} retirement.`;
  }
  return `${whoseCapitalised} plan has ended by the time both of you have retired.`;
}

/** "£1,500 above target", "£5,300 below target" or "Matches target", in whole pounds. */
export function targetDifferenceLine(differenceGbp: number): string {
  if (differenceGbp === 0) {
    return "Matches target";
  }
  return differenceGbp > 0
    ? `${pounds(differenceGbp)} above target`
    : `${pounds(Math.abs(differenceGbp))} below target`;
}

/** "Current target: £40,000 a year", or "Current target: Not set". */
export function currentTargetLine(yearlyGbp: number | null): string {
  return `Current target: ${yearlyGbp === null ? "Not set" : yearlyPounds(yearlyGbp)}`;
}
