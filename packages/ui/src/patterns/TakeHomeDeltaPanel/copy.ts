/**
 * Every user-facing string of the take-home delta panel and the marginal-rate explorer (E25 T9/T10).
 * Kept in one place so the explorer and the web app reuse it, and so the copy guard test can check
 * all of it against the advice lexicon. No engine import here: patterns stay presentational.
 */

export type DeltaComponentKey =
  | "incomeTax"
  | "nationalInsurance"
  | "studentLoan"
  | "hicbc"
  | "pension";

/** Breakdown table row labels, in order. */
export const DELTA_TABLE_ROWS: ReadonlyArray<{ key: DeltaComponentKey; label: string }> = [
  { key: "incomeTax", label: "Income Tax" },
  { key: "nationalInsurance", label: "National Insurance" },
  { key: "studentLoan", label: "Student loan" },
  { key: "hicbc", label: "Child Benefit charge" },
  { key: "pension", label: "Pension" },
];

export const ASSUMPTION_COPY = {
  annualMethod: "Worked out on a full year's pay, not pay period by pay period.",
  regionAssumed: "Uses England, Wales and Northern Ireland rates because no region is set.",
  childBenefitExcluded: "Take-home does not include the Child Benefit you receive.",
  hicbcIndividualBasis:
    "The Child Benefit charge assumes you are the higher earner in your household.",
  hicbcFallsOnYou: "Any Child Benefit charge falls on you, so it is included.",
  hicbcPartnerNotModelled:
    "The Child Benefit charge would fall on your partner, so it is not included.",
  childBenefitWeeks:
    "Child Benefit is counted for each week that starts in the tax year, 52 or 53.",
  pensionPctOfSalary: "A pension percentage is taken from salary, not bonus.",
  pensionCappedAtEarnings: "The pension contribution is limited to your pay.",
  pensionMethodAssumed: "The pension contribution is modelled as salary sacrifice.",
  reliefAtSourceBandExtension:
    "Relief at source widens the basic rate band by the contribution plus its tax relief.",
  reliefAtSourceScotland: "Relief at source for Scottish rates is not yet confirmed.",
  multipleUndergraduatePlans:
    "With more than one undergraduate plan, repayments are worked out once, on the lowest threshold.",
  scheduledRuleIllustration:
    "Illustration: Parliament has passed an Act for the April 2029 change, but the regulations that apply it are not made yet. The details may change.",
  studentLoanUnderScheduledCap:
    "How student loans work under the April 2029 change is not yet known.",
} as const;

export type AssumptionCode = keyof typeof ASSUMPTION_COPY;

export const STUDENT_LOAN_PLAN_LABELS = {
  plan1: "Plan 1",
  plan2: "Plan 2",
  plan4: "Plan 4",
  plan5: "Plan 5",
  postgrad: "Postgraduate loan",
} as const;

export type StudentLoanPlanLabelKey = keyof typeof STUDENT_LOAN_PLAN_LABELS;

export const DELTA_PANEL_COPY = {
  heading: "The next £1,000 of pay",
  tableCaption: "Where the next £1,000 goes",
  amountColumn: "Amount",
  partColumn: "Part",
  estimateBadge: "Estimate",
  unverifiedBadge: "Unverified estimate",
  /**
   * The Take-home pay hero's tag (owner, 20 December 2026: "'Unverified estimate' tag ->
   * 'Estimated'"). A fixed-wording change (copy guide 7.3) for that hero only; the full
   * `unverifiedBanner` sentence still leads the page's one notice.
   */
  takeHomeEstimateBadge: "Estimated",
  unverifiedBanner:
    "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.",
  assumptionsHeading: "How this is worked out",
  notConfirmed: "(not yet confirmed)",
} as const;

export const asAtTaxYear = (year: string): string => `As at tax year ${year}`;

export function pensionPreviewSentence(
  contribution: string,
  takeHomeChange: string,
  reachesPension: string,
): string {
  return `An extra ${contribution} a year into your pension would lower take-home by an estimated ${takeHomeChange}, and ${reachesPension} would reach your pension.`;
}

export const EXPLORER_COPY = {
  controlsLabel: "Your pay details",
  contentLabel: "The next £1,000",
  grossPay: "Pay before tax a year",
  bonus: "Bonus a year",
  region: "Where you pay tax",
  regionOptions: {
    ENGLAND_NI_WALES: "England, Wales or N. Ireland",
    SCOTLAND: "Scotland",
  },
  pensionMethod: "Pension contribution type",
  pensionMethodOptions: {
    none: "None",
    "salary-sacrifice": "Salary sacrifice",
    "net-pay": "Net pay arrangement",
    "relief-at-source": "Relief at source",
  },
  pensionAmount: "Pension contribution a year",
  /** Relief at source: the amount is what the person pays; the scheme adds basic-rate relief on top. */
  pensionAmountReliefAtSource: "What you pay into your pension a year (tax relief is added on top)",
  moreDetails: "Salary and deduction options",
  studentLoans: "Student loan plans",
  childBenefit: "Include Child Benefit",
  children: "Children receiving Child Benefit",
  taxYear: "Tax year",
  kpiNextThousand: "Estimated take-home from the next £1,000",
  kpiNextThousandSubtext: "The rest goes to tax and other deductions.",
  kpiTaxYear: "Tax year",
  modelPension: "Model a pension contribution",
  extraPension: "Extra pension contribution",
  defaultBasis: "No salary saved, so this uses an example: £39,000 a year before tax",
} as const;

/**
 * The household's answer to whose saved income is higher, for the Child Benefit charge (E34 C6).
 * Shown on a signed-in pay rise what-if only, while Child Benefit is on and the answer is known.
 */
export const HOUSEHOLD_CHILD_BENEFIT_COPY = {
  you: "Based on both saved incomes, any Child Benefit charge falls on you.",
  other:
    "Based on both saved incomes, the Child Benefit charge falls on the other member, so it is not included.",
  equal: "Your saved incomes are equal, so the charge falls on whoever claims Child Benefit.",
  iClaim: "I claim it",
  savedSalaries:
    "Uses saved salaries, checked at most once every 30 days, not the change you are trying here.",
  partnersOnly:
    "This applies if you are married or civil partners and not separated, or living together as a couple.",
} as const;

export const liveTakeHomeMessage = (takeHome: string): string =>
  `Take-home from the next £1,000: an estimated ${takeHome}`;

/** Every string above, flattened, for the copy guard test. */
export function allCopyStrings(): Array<string> {
  const out: Array<string> = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") {
      out.push(v);
    } else if (Array.isArray(v)) {
      v.forEach(walk);
    } else if (v && typeof v === "object") {
      Object.values(v).forEach(walk);
    }
  };
  walk([
    DELTA_TABLE_ROWS,
    ASSUMPTION_COPY,
    STUDENT_LOAN_PLAN_LABELS,
    DELTA_PANEL_COPY,
    EXPLORER_COPY,
    HOUSEHOLD_CHILD_BENEFIT_COPY,
  ]);
  out.push(
    asAtTaxYear("2026/27"),
    pensionPreviewSentence("£1,000", "£550", "£1,000"),
    liveTakeHomeMessage("£720"),
  );
  return out;
}
