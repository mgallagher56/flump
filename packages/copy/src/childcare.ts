/**
 * The childcare cost calculator's words, read by web (`@repo/ui/calculators`) and the phone, so one
 * edit here changes both. Its list title and line are in `toolCatalog.ts`.
 *
 * Facts only (advice policy R1, R2): the conditions are the same words for everyone and never say
 * whether the reader qualifies. Each figure comes from `@flump/finance-engine/calculators`.
 */
import { penceDigits, TAX_TRAP_CHILDCARE_LIMIT } from "@flump/finance-engine/calculators";
import type {
  ChildcareNation,
  ChildcareSupportRules,
  ChildcareTool,
} from "@flump/finance-engine/calculators";
import { formatCurrency } from "@flump/format";

const money = (n: number) => formatCurrency(n, undefined, { fractionDigits: 0 });
const percent = (share: number) => `${Math.round(share * 100)}%`;
const HOURS = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const hours = (n: number) => HOURS.format(n);

export const CHILDCARE = {
  title: "Childcare cost calculator",
  intro:
    "Estimate what childcare for one child costs a month after funded hours and Tax-Free Childcare.",
  controlsLabel: "Childcare details",
  contentLabel: "Estimated childcare cost",
  /** The group of support choices, open to start with since they are part of the estimate. */
  supportTitle: "Funded hours and other support",
  nation: "Where the child lives",
  hoursPerWeek: "Hours of childcare a week",
  weeksPerYear: "Weeks of childcare a year",
  hourlyRate: "Cost an hour",
  hourlyRateHelp: "For a daily price, divide it by the hours in the day.",
  fundedHours: "Funded hours a year (0 if none)",
  taxFree: "Include Tax-Free Childcare",
  higherLimit: "Use the limit for a disabled child",
  niSubsidy: "Include the Northern Ireland subsidy",
  kpiMonth: "Estimated cost a month",
  kpiYear: "Estimated cost a year",
  noEstimate: "No estimate yet",
  nothingEntered: "Enter hours, weeks and a cost an hour to see an estimate.",
  fullyFunded: "Funded hours cover all the hours entered.",
  monthCaption: "For one child, spread evenly over the year.",
  /** Beside the figures, always in view (advice policy v1.3). */
  notChecked:
    "The starting figures are an example. Flump does not check whether a family can get this support.",
  /** The one notice's first sentence (advice policy v1.3, R6). */
  noticeLead: "Unverified estimate.",
  /** Signed in: opens a filled-in budget entry, which the person saves or cancels. */
  addToBudget: "Add to budget",
  /** On that entry's form. */
  budgetNote:
    "This is the calculator's estimate for one child. Change it to what is paid, then save.",
  workingTitle: "How this is worked out",
  workingCaption: "Estimated childcare cost for a year, step by step",
  stepColumn: "Step",
  amountColumn: "Amount a year",
  stepFull: "Full cost",
  stepFunded: "Less funded hours",
  stepNiSubsidy: "Less Northern Ireland subsidy",
  stepTaxFree: "Less Tax-Free Childcare",
  stepCost: "Estimated cost",
  assumptions: [
    "Each child has their own limits, so work out one child at a time.",
    "The estimate spreads the cost evenly. A limit can be reached sooner if some months cost more.",
    "Providers may charge extra for meals, nappies and trips. These are not included.",
    "Some providers spread funded hours over more weeks and give fewer hours each week.",
  ],
  conditionsTitle: "Who the support is for",
  conditionsIntro: "These are the main conditions. The official pages have the full rules.",
  taxFreeHeading: "Tax-Free Childcare",
  fundedHeading: "Funded hours",
  niSubsidyHeading: "Northern Ireland Childcare Subsidy Scheme",
  universalCredit:
    "Universal Credit has its own help with childcare costs. It is not part of this estimate.",
  newTab: "(opens in a new tab)",
} as const;

export const CHILDCARE_NATION_LABELS = {
  england: "England",
  scotland: "Scotland",
  wales: "Wales",
  northernIreland: "Northern Ireland",
} as const satisfies Record<ChildcareNation, string>;

/** Beside the funded hours field: what the nation publishes, so the person can type their own. */
export function childcareFundedHint(nation: ChildcareNation, rules: ChildcareSupportRules): string {
  const most = hours(rules.fundedHours[nation]);
  const smaller = rules.smallerFundedHours;
  switch (nation) {
    case "england":
      return `Up to ${most} for working parents, or ${hours(smaller.england)} for every child aged 3 or 4.`;
    case "scotland":
      return `Up to ${most} for children aged 3 to 5 who have not started school.`;
    case "wales":
      return `Up to ${most} for working parents of children aged 3 and 4. This includes nursery education.`;
    default:
      return `About ${most} for a full-time pre-school place, or ${hours(smaller.northernIreland)} for part-time.`;
  }
}

/** On the budget entry's form: the note, and what is there already so nothing is counted twice. */
export function childcareBudgetNote(alreadyMonthly: number): string {
  return alreadyMonthly > 0
    ? `${CHILDCARE.budgetNote} Your budget already has ${money(alreadyMonthly)} a month for childcare. Saving adds another entry.`
    : CHILDCARE.budgetNote;
}

/** The main conditions for funded hours in a nation. */
export function childcareFundedConditions(nation: ChildcareNation): ReadonlyArray<string> {
  switch (nation) {
    case "england":
      return [
        "Working parents can get 30 hours a week, for 38 weeks a year, from 9 months until school.",
        "The work and income conditions are the same as for Tax-Free Childcare.",
        "Every child aged 3 or 4 can get 15 hours a week, whatever their parents earn.",
        "Hours start the term after the child reaches the age.",
      ];
    case "scotland":
      return [
        "Every child aged 3 to 5 who has not started school can get funded hours, whatever their parents earn.",
        "Some children aged 2 can get them too.",
        "The start date depends on the child's birthday.",
      ];
    case "wales":
      return [
        "Every child can get at least 10 hours a week of nursery education from the term after they turn 3.",
        "Working parents of children aged 3 and 4 can get up to 30 hours a week in total.",
        "This is for up to 48 weeks a year, and some parents who study can get it too.",
        `For the 30 hours, each parent's income before tax must be ${money(TAX_TRAP_CHILDCARE_LIMIT)} or less.`,
        "Each parent usually needs to earn at least the minimum wage for 16 hours a week.",
      ];
    default:
      return [
        "A pre-school place is for the year before a child starts primary school, whatever their parents earn.",
        "Places are usually at least 12.5 hours a week, or 22.5 full time.",
        "They run for 38 weeks a year.",
      ];
  }
}

export const childcareTaxFreeConditions = (rules: ChildcareSupportRules): ReadonlyArray<string> => [
  `The government pays ${percent(rules.taxFree.topUpShare)} of the bill, up to ${money(rules.taxFree.quarterlyLimit)} every 3 months for each child.`,
  `The limit is ${money(rules.taxFree.quarterlyLimitDisabled)} every 3 months for a disabled child.`,
  "Each parent usually needs to work and earn at least the minimum wage for 16 hours a week.",
  `Neither parent can expect adjusted net income over ${money(TAX_TRAP_CHILDCARE_LIMIT)} in the tax year.`,
  "It lasts until 1 September after the child turns 11, or 16 if they are disabled.",
  "It cannot be used with Universal Credit or childcare vouchers.",
  "The childcare provider must be signed up to the scheme.",
];

export const childcareNiSubsidyConditions = (
  rules: ChildcareSupportRules,
): ReadonlyArray<string> => [
  `The provider takes ${percent(rules.niSubsidy.share)} off the bill, up to ${money(rules.niSubsidy.monthlyLimit)} a month for each child.`,
  `The limit is ${money(rules.niSubsidy.monthlyLimitDisabled)} a month for a child who gets the higher Tax-Free Childcare limit.`,
  "Parents need to be using Tax-Free Childcare, and the provider must offer the scheme.",
];

export const CHILDCARE_TAX_FREE_LINK = {
  label: "Tax-Free Childcare on GOV.UK",
  url: "https://www.gov.uk/tax-free-childcare",
} as const;

export const CHILDCARE_NI_SUBSIDY_LINK = {
  label: "Help paying for childcare on nidirect",
  url: "https://www.nidirect.gov.uk/articles/help-paying-approved-childcare",
} as const;

export const CHILDCARE_FUNDED_LINKS = {
  england: {
    label: "Free childcare if you are working on GOV.UK",
    url: "https://www.gov.uk/free-childcare-if-working",
  },
  scotland: {
    label: "Funded early learning and childcare on mygov.scot",
    url: "https://www.mygov.scot/childcare-costs-help/funded-early-learning-and-childcare",
  },
  wales: {
    label: "Childcare Offer for Wales on GOV.WALES",
    url: "https://www.gov.wales/childcare-offer-for-wales-campaign",
  },
  northernIreland: {
    label: "Pre-school education places on nidirect",
    url: "https://www.nidirect.gov.uk/articles/pre-school-education-places",
  },
} as const satisfies Record<ChildcareNation, { label: string; url: string }>;

/** The tax year of the support rules, over the outcome. */
export const childcareRulesYear = (year: string) => `Support rules for ${year}`;

/** Shown once the calendar has passed the rules held. */
export const childcareRulesOutOfDate = (rulesYear: string, calendarYear: string) =>
  `This uses the ${rulesYear} rules. The ${calendarYear} rules are not in Flump yet, so the estimate may be out of date.`;

/** Under a support that stopped at its limit, in the working. */
export const childcareTaxFreeAtLimit = (limit: number) =>
  `Tax-Free Childcare is at its limit of ${money(limit)} every 3 months.`;
export const childcareNiSubsidyAtLimit = (limit: number) =>
  `The Northern Ireland subsidy is at its limit of ${money(limit)} a month.`;

/** "1,140 of 2,000 hours are funded." */
export const childcareHoursLine = (tool: Pick<ChildcareTool, "fundedHoursUsed" | "hoursPerYear">) =>
  `${hours(tool.fundedHoursUsed)} of ${hours(tool.hoursPerYear)} hours a year are funded.`;

export const childcareMonthCaption = (outcome: ChildcareTool["outcome"]): string =>
  outcome === "nothingEntered"
    ? CHILDCARE.nothingEntered
    : outcome === "fullyFunded"
      ? CHILDCARE.fullyFunded
      : CHILDCARE.monthCaption;

/** Spoken once typing settles. */
export const childcareAnnouncement = (tool: Pick<ChildcareTool, "monthlyCost" | "outcome">) => {
  if (tool.outcome === "nothingEntered") {
    return CHILDCARE.nothingEntered;
  }
  const estimate = `Illustration: estimated childcare cost ${money(tool.monthlyCost)} a month`;
  return tool.outcome === "fullyFunded" ? `${estimate}. ${CHILDCARE.fullyFunded}` : estimate;
};

export interface ChildcareStep {
  id: "full" | "funded" | "niSubsidy" | "taxFree" | "cost";
  label: string;
  /** Whole pounds, or pence in every row when one has them, so the rows always add up. */
  figure: string;
  /** Under a support that stopped at its limit. */
  note: string | null;
  total: boolean;
}

/** The estimate step by step. A support that is left out has no row. */
export function childcareSteps(tool: ChildcareTool, higherLimit: boolean): Array<ChildcareStep> {
  const { taxFree, niSubsidy } = tool.context.rules;
  const fractionDigits = penceDigits([
    tool.fullCost,
    tool.fundedValue,
    tool.niSubsidy,
    tool.taxFreeTopUp,
    tool.annualCost,
  ]);
  const step = (
    id: ChildcareStep["id"],
    label: string,
    amount: number,
    note: string | null = null,
  ): ChildcareStep => ({
    id,
    label,
    figure: formatCurrency(amount, undefined, { fractionDigits }),
    note,
    total: id === "cost",
  });
  return [
    step("full", CHILDCARE.stepFull, tool.fullCost),
    step("funded", CHILDCARE.stepFunded, tool.fundedValue),
    ...(tool.showNiSubsidyRow
      ? [
          step(
            "niSubsidy",
            CHILDCARE.stepNiSubsidy,
            tool.niSubsidy,
            tool.niSubsidyAtLimit
              ? childcareNiSubsidyAtLimit(
                  higherLimit ? niSubsidy.monthlyLimitDisabled : niSubsidy.monthlyLimit,
                )
              : null,
          ),
        ]
      : []),
    ...(tool.showTaxFreeRow
      ? [
          step(
            "taxFree",
            CHILDCARE.stepTaxFree,
            tool.taxFreeTopUp,
            tool.taxFreeAtLimit
              ? childcareTaxFreeAtLimit(
                  higherLimit ? taxFree.quarterlyLimitDisabled : taxFree.quarterlyLimit,
                )
              : null,
          ),
        ]
      : []),
    step("cost", CHILDCARE.stepCost, tool.annualCost),
  ];
}
