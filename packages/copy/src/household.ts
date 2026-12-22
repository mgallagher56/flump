import type { HouseholdRetirementMember } from "@flump/api-contract";
import { currencyWords, formatCurrency } from "@flump/format";

/**
 * Retirement for two (E34 C7, E33 S9), shown by web and the phone: the Me / Household switch, the
 * Household view on Retirement and the "Share my retirement estimate" switch. Words only one app
 * shows say "Web." or "Phone." on their line.
 *
 * The phone has no Settings household tab, so the person's own sharing switch sits in the
 * Household view, in place of web's "Manage what you share" link: the lines that name Settings are
 * web's own. Nothing ever says whether the other person has a plan (G3), and the other person's
 * card never names a reason tied to where they live (their tax region).
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only.
 */

/** The "Me / Household" switch. */
export const HOUSEHOLD_SWITCH = {
  label: "Whose figures to show",
  me: "Me",
  household: "Household",
} as const;

/**
 * A household works in one currency: the two people's amounts are added together and never
 * converted. Joining across two currencies is refused, and so is a change of country that would
 * split a household. Should a household be mixed all the same, its figures are not shown.
 */
export const HOUSEHOLD_CURRENCY = {
  /** Web. Opening or accepting an invitation link; the phone opens these links on the website. */
  joinTitle: "You use different currencies",
  joinDescription:
    "A household works in one currency, and the person who invited you uses a different one. Nothing has been shared, and your own figures stay as they are.",
  /** A change of country, refused. */
  countryRefused:
    "Your household works in one currency. To change to a country with a different one, leave the household first.",
  /** In place of the figures of a household in two currencies. */
  mixedTitle: "Household figures are not shown",
  mixedDescription: (otherName: string | null) =>
    `You and ${otherName ?? "the other person"} use different currencies, so your amounts cannot be added together. Your own figures stay as they are.`,
  /** Web, on the pages outside Settings. */
  manageHousehold: "Manage your household",
  /** Phone, which has no household settings. */
  leaveOnWebsite: "You can leave the household in Settings on the Flump website.",
} as const;

/** The three growth cases, in order. */
export const HOUSEHOLD_CASES = [
  { key: "lower", label: "Lower" },
  { key: "middle", label: "Middle" },
  { key: "higher", label: "Higher" },
] as const;

/** The Household view on Retirement. */
export const HOUSEHOLD_RETIREMENT = {
  noticeLead: "Unverified estimate.",
  emptyTitle: "No shared retirement estimates yet",
  /** Phone. The switch is on this view, so no "in Settings". */
  emptyDescription: "Each person chooses whether to share their retirement estimate.",
  /** Web. */
  emptyDescriptionWeb:
    "Each person chooses whether to share their retirement estimate in Settings.",
  /** Web. */
  manageSharing: "Manage what you share",
  estimatesTitle: "Shared estimates",
  estimatesDescription: "Estimated yearly income after tax in today's prices, shown per person.",
  alreadyRetired: "Already retired",
  /** After a yearly amount. */
  aYear: "a year",
  /** After the amount over or under the household target. */
  aboveTarget: "above target",
  belowTarget: "below target",
  matchesTarget: "Matches target",
  /** Before the saved target, and what follows when there is none. */
  currentTarget: "Current target:",
  targetNotSet: "Not set",
  statePension: "State Pension (before tax)",
  notIncluded: "Not included",
  perPersonTaxNote:
    "State Pension and income tax are worked out per person, not on a combined income.",
  pensionAccessNote:
    "Each person's pensions are counted only from the usual minimum age for taking them.",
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
  /** Phone. Web shows the server's own error. */
  targetSaveFailed: "We could not save the household target. Nothing has changed. Try again.",
  /** Phone. */
  loadErrorHeading: "We could not show the household retirement view",
  /** Web. */
  loadErrorWeb: "We could not load the household retirement view. Reload the page to try again.",
  /** Phone. Read out while the household figures load. */
  loading: "Loading the household retirement view",
  /** Phone. */
  sharedOnly: "Only estimates each person chooses to share appear here.",
  /** Web. */
  sharedOnlyWeb: "Only estimates shared in Settings appear here.",
} as const;

const SHARE_HINT =
  "Shows your retirement age while it is ahead, your estimated yearly income after tax and your State Pension. The other person may be able to work out roughly how old you are from your retirement age. Never your accounts or budget.";

/** The person's own sharing switch. */
export const HOUSEHOLD_SHARING = {
  /** Phone. */
  title: "What you share",
  label: "Share my retirement estimate",
  /** Web. */
  hintWeb: SHARE_HINT,
  /** Phone. Web's hint, then a line of its own. */
  hint: `${SHARE_HINT} Figures only, never the details you entered. You can stop sharing at any time.`,
  /** Phone. */
  failed: "We could not change this. Nothing has changed. Try again.",
  /** Phone. The save got no clear answer, so it may or may not have landed. */
  unconfirmed: "We could not check whether this changed. Try again.",
} as const;

const COMPARISON_HINT =
  "Flump tells each of you only who has the higher income, checked at most once every 30 days. The other member can tell whether your income is higher or lower than theirs. Over many months, they could narrow yours down by changing their own saved salary. No amounts are shown.";

/**
 * The person's own "compare my income" switch (E34 C6): web's Settings, and the phone's pay rise
 * calculator. The hint says what the other member can learn, before it is switched on.
 */
export const HOUSEHOLD_INCOME_COMPARISON = {
  label: "Compare my income for the Child Benefit charge",
  /** Web, under "What I share". */
  hintWeb: COMPARISON_HINT,
  /**
   * Phone. The calculator has no household heading, so web's hint is wrapped in who it is about,
   * which income it uses, and that it can be switched off (signed by fable-decider, 22 December
   * 2026).
   */
  hint: `Compares your income with the other member of your household, using the pay details each of you has saved, never the figures you try in this calculator. Nothing is compared until you have both switched this on. ${COMPARISON_HINT} You can switch this off at any time.`,
} as const;

const pounds = (value: number) => formatCurrency(value, undefined, { fractionDigits: 0 });

/** "£18,500 a year". */
export const yearlyPounds = (value: number) => `${pounds(value)} ${HOUSEHOLD_RETIREMENT.aYear}`;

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
    return HOUSEHOLD_RETIREMENT.matchesTarget;
  }
  return differenceGbp > 0
    ? `${pounds(differenceGbp)} ${HOUSEHOLD_RETIREMENT.aboveTarget}`
    : `${pounds(Math.abs(differenceGbp))} ${HOUSEHOLD_RETIREMENT.belowTarget}`;
}

/** "Current target: £40,000 a year", or "Current target: Not set". */
export function currentTargetLine(yearlyGbp: number | null): string {
  const { currentTarget, targetNotSet } = HOUSEHOLD_RETIREMENT;
  return `${currentTarget} ${yearlyGbp === null ? targetNotSet : yearlyPounds(yearlyGbp)}`;
}
