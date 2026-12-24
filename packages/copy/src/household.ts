import type { HouseholdRetirementBeforeBoth, HouseholdRetirementMember } from "@flump/api-contract";
import { currencyWords, formatCurrency, formatDate } from "@flump/format";

/**
 * Retirement for two (E34 C7, E33 S9), shown by web and the phone: the Me / Household switch, the
 * Household view on Retirement and the "Share my retirement estimate" switch. Words only one app
 * shows say "Web." or "Phone." on their line.
 *
 * The phone's Settings, Household page has no sharing switches, so the person's own sits in the
 * Household view, in place of web's "Manage what you share" link: the lines that name Settings are
 * web's own. Nothing ever says whether the other person has a plan (G3), and the other person's
 * card never names a reason tied to where they live (their tax region).
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only.
 */

const otherPerson = (otherName: string | null) => otherName ?? "the other person";

/**
 * A household whose two people use different currencies. Each sees shared accounts, the household
 * net worth and shared costs in their own, converted at one day's rates and said to be approximate. Retirement for
 * two and the Child Benefit comparison work from UK rules, so they are not shown to these two.
 */
export const HOUSEHOLD_CURRENCY = {
  /** Web, in Settings, above what each person shares. */
  settingsTitle: "You use different currencies",
  settingsDescription: (otherName: string | null) =>
    `You and ${otherPerson(otherName)} each see shared accounts and costs in your own currency. Converted amounts are approximate.`,
  /** In place of a figure that works from UK rules. */
  ukOnlyTitle: "Household retirement is not shown",
  ukOnlyDescription: (otherName: string | null) =>
    `You and ${otherPerson(otherName)} use different currencies. Retirement for two works only when you both live in the UK. Your own figures stay as they are.`,
  /** In place of the figures when there is no recent rate to convert with. */
  noRatesTitle: "Exchange rates are not available",
  noRatesDescription:
    "Some shared items are in another currency, and there is no recent exchange rate to convert with. Your own figures stay as they are. Try again later.",
  /** Web, on the pages outside Settings. */
  manageHousehold: "Manage your household",
  /** Web. After the converted figures on net worth history. */
  historyRate:
    "Every month uses the same day's rates, so changes between months do not come from exchange rates.",
} as const;

/** Who the household is with, and leaving it: web's Settings Household tab and the phone's page. */
export const HOUSEHOLD_LEAVE = {
  withLine: (otherName: string | null) => `You share a household with ${otherPerson(otherName)}.`,
  line: "Leave now. Nothing of yours is deleted. Flump does not tell the other person.",
  button: "Leave household",
  dialogTitle: "Leave the household?",
  dialogDescription:
    "You leave straight away. Nothing of yours is deleted, and Flump does not tell the other person.",
  stay: "Stay",
  leaving: "Leaving…",
  /** Phone, once it is done. */
  left: "You have left the household.",
  /** Phone. */
  none: "There is no household to show here.",
  /** Phone. The household could not be read, so nobody can say whether there is one. */
  unread: "We could not load your household. Try again.",
  /** Phone. Under `unread`, and under `unconfirmed` when the household cannot be read either. */
  tryAgain: "Try again",
  /** Phone. */
  loading: "Loading your household…",
  /** Phone. The household is not read without a connection. */
  offline: "Connect to the internet to see or leave your household.",
  /** Phone. */
  shareOnWebsite: "To share another account, open Settings on the Flump website.",
  /** Phone. The server refused, so the person is still in the household. */
  failed: "We could not take you out of the household. Try again.",
  /** Phone. No reply came, so nobody can say; the server gives the same answer to a second try. */
  unconfirmed: "We could not check whether you have left. Try again.",
} as const;

/** Phone. Settings, Household: the person's own shared accounts, each of which they can stop sharing. */
export const HOUSEHOLD_STOP_SHARING = {
  title: "Accounts you share",
  description:
    "You can stop sharing any of these. It takes effect straight away, and Flump does not tell the other person.",
  none: "You do not share any accounts.",
  button: "Stop sharing",
  /** The button read out on its own. */
  buttonFor: (name: string) => `Stop sharing ${name}`,
  stopping: "Stopping…",
  /**
   * A shared account whose name this phone has not read: still listed, as stopping never waits for a
   * name. Numbered, so that two of them can be told apart.
   */
  unnamed: (number: number) => `Account ${number}`,
  stopped: (name: string) => `You have stopped sharing ${name}.`,
  /** Above the list, while the names are on their way. */
  loading: "Loading the names of these accounts…",
  /** The names could not be read. */
  unread: "We could not load the names of these accounts. You can still stop sharing them.",
  /** The server refused, so it is still shared. */
  failed: (name: string) => `We could not stop sharing ${name}. Try again.`,
  /** No reply came, so nobody can say. */
  unconfirmed: (name: string) => `We could not check whether you still share ${name}. Try again.`,
} as const;

/** Web. The join page, before anything is joined; `leaveAnyTime` is by the invitation button too. */
export const HOUSEHOLD_JOIN = {
  nothingShared:
    "You will see the name of the other person, and they will see yours. Joining shares none of your figures: you choose what to share afterwards.",
  leaveAnyTime:
    "Either of you can stop sharing or leave at any time. Flump does not tell the other person.",
  directLink: "Only accept a link given to you directly.",
} as const;

/** Web. Sharing single accounts: What I share in Settings, and the household view. */
export const HOUSEHOLD_ACCOUNT_SHARING = {
  /** Under "Your accounts" in What I share, above the account switches. */
  pastBalances:
    "Sharing an account shares its balance now, and its monthly balances from the month you share it. Earlier months stay private unless you include them.",
  /** The second switch, under an account that is shared. Off each time sharing starts. */
  includePast: "Include past balances",
  includePastHint: "Also shows its monthly balances from before you shared it.",
  /** What the second switch is called when read out on its own. */
  includePastFor: (name: string) => `Include past balances of ${name}`,
  /** Under the household's figures when a shared account is joint. */
  sameAccountTwice: "If you have both added the same account, it appears twice.",
} as const;

/** One converted currency: how much of the person's own one unit of it buys. */
export interface HouseholdRateLine {
  currency: string;
  rate: number;
}

const RATE_DIGITS = { minimumFractionDigits: 2, maximumFractionDigits: 4 } as const;

const rateWords = (conversion: { currency: string; rates: ReadonlyArray<HouseholdRateLine> }) =>
  conversion.rates
    .map(({ currency, rate }) => {
      const one = new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(1);
      const buys = new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: conversion.currency,
        ...RATE_DIGITS,
      }).format(rate);
      return `${one} is ${buys}`;
    })
    .join(", ");

/** "Converted amounts are approximate. €1 is £0.87, the rate for 22 Dec 2026." */
export function householdConversionLine(conversion: {
  currency: string;
  rateDate: string;
  rates: ReadonlyArray<HouseholdRateLine>;
}): string {
  const which = conversion.rates.length === 1 ? "the rate" : "the rates";
  return `Converted amounts are approximate. ${rateWords(conversion)}, ${which} for ${formatDate(conversion.rateDate)}.`;
}

/** Before the amount a balance or cost was converted from: "Converted from €1,000.00". */
export const CONVERTED_FROM = "Converted from";

/** Phone. The whole line, for a row whose note is one text. */
export const convertedFromLine = (original: { amount: number; currency: string }): string =>
  `${CONVERTED_FROM} ${formatCurrency(original.amount, original.currency, { fractionDigits: 2 })}`;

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
    "Each person's pension pots are counted only from the usual minimum age for taking them, and any Lifetime ISA only from age 60.",
  /** In its place while final salary pensions are open, whoever has one. */
  pensionAccessNoteFinalSalary:
    "Each person's pension pots are counted only from the usual minimum age for taking them, and any Lifetime ISA only from age 60. A final salary or career average pension is counted from the age it is paid from, or from retirement if that is later.",
  /** Each member's figures are kept for 30 days (DPIA 12F), so they can differ from their own page. */
  keptFiguresNote:
    "Each person's figures here are worked out at most once every 30 days, so a recent change may not show yet.",
  beforeBothTitle: "Until both of you have retired",
  notComparedWithTarget: "This figure is not compared with the household target.",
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
  "Shows your retirement age while it is ahead, your State Pension and your estimated yearly income after tax, as on your own Retirement page. The income can be shown for two different years. One is the first year of your retirement, or this year if you have already retired. The other is the first year both of you have retired. The second year can move, at most once every 30 days, when the other person changes their own retirement age. Over many months, they may see other years too. From these, they may be able to work out how old you are. They may also work out roughly what income of yours starts, or how your planned spending changes, between those years. Each person's figures are worked out at most once every 30 days. So they can be up to 30 days behind your own Retirement page. Your accounts and budget are never shown.";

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
  /** Phone. Signed in again after a choice was refused; nothing is shared until they choose again. */
  signedInAgain: "You signed in again. Make your choice again to share this.",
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

/** "Added by you", "Added by Sam" or "Added by the other person". */
export const addedByLine = (addedBy: "you" | "other", otherName: string | null): string =>
  `Added by ${addedBy === "you" ? "you" : (otherName ?? "the other person")}`;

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

/** The words around the first to retire's income, for the years before both have. */
export function beforeBothRetiredWords(
  { retiredFirst, includesStatePension, yearlyIncomeAfterTaxGbp }: HouseholdRetirementBeforeBoth,
  members: ReadonlyArray<HouseholdRetirementMember>,
  otherName: string | null,
): {
  description: string;
  statePension: string;
  pay: string;
  /** Said when nothing counted is paid in that year, so a zero is not read as a mistake. */
  zero: string | null;
  canChange: string;
} {
  const others = `${memberName("other", otherName)}'s`;
  const isYou = retiredFirst === "you";
  const alreadyRetired = members.some((m) => m.addedBy === retiredFirst && m.alreadyRetired);
  const whose = isYou ? "Your" : others;
  const midSentence = isYou ? "your" : otherName ? others : "the other person's";
  const firstYear = isYou
    ? "in the first year of your retirement"
    : "in the first year of their retirement";
  const when = alreadyRetired ? "this year" : firstYear;
  const includes = includesStatePension ? "Includes" : "Does not include";
  const whosePay = isYou ? others : "Your";
  return {
    description: `${whose} estimated yearly income after tax ${when}, in today's prices.`,
    statePension: `${includes} ${midSentence} State Pension.`,
    pay: `${whosePay} pay from work is not counted, because pay is not shared here. This is ${midSentence} income only, not your household's.`,
    zero: HOUSEHOLD_CASES.every(({ key }) => yearlyIncomeAfterTaxGbp[key] === 0)
      ? `${pounds(0)} means no income counted here is paid in that year.`
      : null,
    canChange: `This figure is for one year. It can change in later years, for example when a pension, a Lifetime ISA or the State Pension starts, or when planned spending changes.${isYou ? " Your own Retirement page shows each year." : ""}`,
  };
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
