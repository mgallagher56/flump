/**
 * The words of the Income page's Child Benefit section (UK) and of the public Child Benefit
 * calculator, read by web and the phone, so one edit here changes them all. The calculator's list
 * title and line are in `toolCatalog.ts`.
 *
 * Owner, 22 December 2026: Flump may estimate Child Benefit and save the number of children it is
 * paid for, with no names or ages. The advice policy's "Benefits" section sets what these words
 * may say: amounts and rules for the number and income the person gives, never whether they can get
 * Child Benefit and never what to do about the charge. The figures come from the engine
 * (`selectChildBenefit`, `childBenefitRules`); nothing here works one out.
 */
import { formatTaxYearLabel, MAX_CHILD_BENEFIT_CHILDREN } from "@flump/finance-engine/pay";
import type { ChildBenefitEstimate, ChildBenefitRules } from "@flump/finance-engine/pay";
import { formatCurrency } from "@flump/format";

/** Whole pounds: "£2,382". */
const pounds = (value: number) => formatCurrency(value);
/** The published weekly rates, exact to the penny: "£27.05". */
const rate = (value: number) => formatCurrency(value, undefined, { fractionDigits: 2 });
const childrenWords = (children: number) => (children === 1 ? "1 child" : `${children} children`);

export const CHILD_BENEFIT = {
  title: "Child Benefit",
  description: "Estimate what it pays and the charge on higher incomes.",
  children: "Children you get Child Benefit for",
  /** What Flump keeps, said before anything is saved. */
  childrenHint: "Flump saves this number only when you choose Save, and never names or ages.",
  none: "None",
  save: "Save number",
  /** The same button once "None" is chosen over a saved number. */
  remove: "Remove saved number",
  saved: "Number saved",
  removed: "Number removed",
  income: "Higher income a year before tax",
  incomeHint:
    "Use the higher of yours and your partner's after pension contributions. Flump does not save it.",
  /** Under the income while it still holds the figure Flump started it with. */
  incomeFromPay:
    "This starts from your saved salary, after pension contributions. Add other taxable income, such as interest or rent.",
  /** The same for a self-employed person, whose pension payments are on their pots. */
  incomeBeforePension:
    "This starts from your saved income before any pension payments. Take off what goes into your pension in a year and include the top-up. Add other taxable income, such as interest or rent.",
  /**
   * The household comparison says the other member's saved income is higher (E34 C6). They need not
   * be the person's partner, and the answer can be 30 days old, so it says both.
   */
  incomeIsOthers:
    "Based on both saved incomes, the other member of your household has the higher income. If they are your partner, any charge falls on them. Enter their income to see it. Flump checks this at most once every 30 days.",
  /** While the household is being asked: no charge is shown until it answers. */
  incomeChecking: "Checking whose saved income is higher in your household.",
  /** Children chosen, no income yet: the charge is not known, never £0. */
  incomeNeeded: "Add the higher income to see whether there is a charge.",
  /** Beside the figures, always in view (advice policy R3). */
  notChecked: "Flump does not check whether you can get Child Benefit.",
  resultsLabel: "Child Benefit estimate",
  working: "How this is worked out",
  guidance: "Child Benefit on GOV.UK",
  guidanceUrl: "https://www.gov.uk/child-benefit",
} as const;

/** The list of numbers offered: "None", then 1 to the most the profile saves. */
export const CHILDREN_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "0", label: CHILD_BENEFIT.none },
  ...Array.from({ length: MAX_CHILD_BENEFIT_CHILDREN }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  })),
];

/** The words only the public calculator has. It has no "None" and saves nothing. */
export const CHILD_BENEFIT_TOOL = {
  title: "Child Benefit calculator",
  intro: "Estimate what Child Benefit pays a year and the charge on higher incomes.",
  controlsLabel: "Children and income",
  contentLabel: "Estimated Child Benefit",
  /** Beside the figures, always in view (advice policy R3). */
  notChecked: `The starting figures are an example. ${CHILD_BENEFIT.notChecked}`,
  /** The one notice's first sentence (advice policy v1.3, R6). */
  noticeLead: "Unverified estimate.",
  newTab: "(opens in a new tab)",
} as const;

/** The calculator's numbers of children: 1 to the most the section offers. */
export const CHILD_BENEFIT_TOOL_CHILDREN = CHILDREN_OPTIONS.slice(1);

/** The closed section's line once a number is saved. */
export const childBenefitSummary = (children: number) => `Saved for ${childrenWords(children)}`;

export interface ChildBenefitRow {
  id: "benefit" | "charge" | "left";
  label: string;
  /** "£1,191", or "None" for a charge that is nothing. */
  figure: string;
  /** The same figure in pounds; null where a word stands in its place. */
  amount: number | null;
  note?: string;
  /** The row that is the rows above it taken together. */
  total: boolean;
}

/** The estimate's rows, in order: what it pays, the charge once known, and what is left. */
export function childBenefitRows(
  estimate: ChildBenefitEstimate,
  rules: ChildBenefitRules,
): Array<ChildBenefitRow> {
  const { charge } = estimate;
  const rows: Array<ChildBenefitRow> = [
    {
      id: "benefit",
      label: "Child Benefit a year",
      figure: pounds(estimate.annual),
      amount: estimate.annual,
      note: `${rate(estimate.weekly)} a week for ${estimate.weeks} weeks`,
      total: false,
    },
  ];
  if (charge === null) {
    return rows;
  }
  if (charge.amount === 0) {
    return [
      ...rows,
      {
        id: "charge",
        label: "Child Benefit charge a year",
        figure: CHILD_BENEFIT.none,
        amount: null,
        note: `1% for each full ${pounds(rules.chargeStep)} of income over ${pounds(rules.chargeStartsAbove)}`,
        total: false,
      },
    ];
  }
  return [
    ...rows,
    {
      id: "charge",
      label: "Child Benefit charge a year",
      figure: pounds(charge.amount),
      amount: charge.amount,
      note: `${charge.percent}% of Child Benefit, about ${pounds(charge.monthly)} a month`,
      total: false,
    },
    {
      id: "left",
      label: "Left after the charge each year",
      figure: pounds(charge.left),
      amount: charge.left,
      total: true,
    },
  ];
}

/** Read out once the person changes the children or the income. */
export function childBenefitAnnouncement(estimate: ChildBenefitEstimate): string {
  const benefit = `Child Benefit for ${childrenWords(estimate.children)}: ${pounds(estimate.annual)} a year.`;
  const { charge } = estimate;
  if (charge === null) {
    return benefit;
  }
  return charge.amount === 0
    ? `${benefit} No charge.`
    : `${benefit} Charge: ${pounds(charge.amount)} a year.`;
}

/** The same on the public calculator, which also says what is missing while no income is given. */
export const childBenefitToolAnnouncement = (estimate: ChildBenefitEstimate): string =>
  estimate.charge === null
    ? `${childBenefitAnnouncement(estimate)} ${CHILD_BENEFIT.incomeNeeded}`
    : childBenefitAnnouncement(estimate);

/**
 * "How this is worked out": the year's rates, the charge's rules and what is left out. The public
 * calculator has no take-home pay or Self Assessment estimate beside it, so it leaves that line out.
 */
export function childBenefitWorking(
  estimate: Pick<ChildBenefitEstimate, "taxYear" | "weeks">,
  rules: ChildBenefitRules,
  place: "income" | "calculator" = "income",
): Array<string> {
  const paid = "The charge is paid through PAYE or Self Assessment.";
  return [
    `From ${formatTaxYearLabel(estimate.taxYear, true)} the rates are ${rate(rules.eldestWeekly)} a week for the eldest or only child and ${rate(rules.otherWeekly)} for each other child.`,
    `Each week that starts on a Monday in the tax year counts: ${estimate.weeks} this tax year.`,
    `The High Income Child Benefit Charge is 1% of Child Benefit for each full ${pounds(rules.chargeStep)} of income over ${pounds(rules.chargeStartsAbove)}. From ${pounds(rules.fullChargeFrom)} it is all of it.`,
    "The partner with the higher income pays the charge, whoever claims. If both incomes are the same, the partner who claims pays it.",
    "Income here means adjusted net income. That is taxable income before the Personal Allowance, with pension contributions and Gift Aid donations taken off.",
    place === "income"
      ? `${paid} Flump does not take it off your take-home pay or add it to your Self Assessment estimate.`
      : paid,
    "A person can claim and choose not to be paid. There is then no Child Benefit and no charge, and any National Insurance credits still count.",
    "The estimate takes the number of children, the couple and the income to be the same all tax year.",
  ];
}

/** How each tax year's Child Benefit in a plan is worked out, with the rules they share once. */
export function planBenefitWorking(
  runs: ReadonlyArray<Pick<ChildBenefitEstimate, "taxYear" | "weeks">>,
  rulesOf: (taxYear: ChildBenefitEstimate["taxYear"]) => ChildBenefitRules,
): Array<string> {
  const years = runs.map((run) => childBenefitWorking(run, rulesOf(run.taxYear)));
  return [...years.flatMap((lines) => lines.slice(0, 2)), ...(years[0]?.slice(2) ?? [])];
}
