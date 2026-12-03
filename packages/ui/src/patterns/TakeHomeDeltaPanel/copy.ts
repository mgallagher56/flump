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
  scheduledRuleIllustration: "Illustration: the April 2029 change is not yet law and may change.",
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

const isPlanLabelKey = (plan: string | undefined): plan is StudentLoanPlanLabelKey =>
  plan !== undefined && Object.hasOwn(STUDENT_LOAN_PLAN_LABELS, plan);

export interface ThresholdLabelInput {
  kind: string;
  plan?: string;
  band?: { name: string; rate: number };
}

const ratePct = (rate: number): string =>
  `${(rate <= 1 ? rate * 100 : rate).toLocaleString("en-GB", { maximumFractionDigits: 2 })}%`;

/** Chart label for an engine threshold. */
export function thresholdLabel(t: ThresholdLabelInput): string {
  switch (t.kind) {
    case "incomeTaxStarts":
      return "Income Tax starts";
    case "higherRate":
      return `Higher rate (${t.band ? ratePct(t.band.rate) : "40%"})`;
    case "additionalRate":
      return `Additional rate (${t.band ? ratePct(t.band.rate) : "45%"})`;
    case "scottishBand":
      return t.band ? `${t.band.name} rate (${ratePct(t.band.rate)})` : "Scottish rate";
    case "taperStart":
      return "Personal Allowance starts to reduce";
    case "taperEnd":
      return "Personal Allowance fully reduced";
    case "niPrimaryThreshold":
      return "National Insurance starts";
    case "niUpperEarningsLimit":
      return "National Insurance upper limit";
    case "studentLoan": {
      const plan =
        (isPlanLabelKey(t.plan) ? STUDENT_LOAN_PLAN_LABELS[t.plan] : undefined) ??
        STUDENT_LOAN_PLAN_LABELS.plan2;
      return `${plan} repayments start`;
    }
    case "hicbcStart":
      return "Child Benefit charge starts";
    case "hicbcEnd":
      return "Child Benefit charge reaches 100%";
    default:
      return "Threshold";
  }
}

export const STEPPED_ZONE_LABEL = "Child Benefit charge, in steps";

export const DELTA_PANEL_COPY = {
  heading: "The next £1,000 of pay",
  tableCaption: "Where the next £1,000 goes",
  amountColumn: "Amount",
  partColumn: "Part",
  estimateBadge: "Estimate",
  unverifiedBadge: "Unverified estimate",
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
    ENGLAND_NI_WALES: "England, Wales or Northern Ireland",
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
  chartTitle: "Estimated share deducted from the next £1,000, by pay",
  chartXAxis: "Pay before tax",
  /** Drawn at the end of the line (direct label, P10.2), so the title is not repeated. */
  chartLineLabel: "Share deducted",
  chartThresholdsNote:
    "Each dashed line marks a threshold, such as where higher rate Income Tax starts.",
  yourPay: "Your pay",
  tableGross: "Pay before tax",
  tableRate: "Estimated share deducted from the next £1,000",
  modelPension: "Model a pension contribution",
  extraPension: "Extra pension contribution",
  tabYourTakeHome: "Your take-home",
  tabNextThousand: "The next £1,000",
  tabsLabel: "Take-home tools",
  defaultBasis: "No salary saved, so this uses an example: £39,000 a year before tax",
} as const;

/**
 * Chart text alternative and visible summary. With your pay on the chart it carries no figure, as
 * the headline cards already show your rate (RESCORE pay rise); above the chart's range it says so.
 */
export function chartSummary(inRange: boolean, maxGross: string): string {
  return inRange
    ? "Each step is a threshold where more of each extra pound is deducted."
    : `Your pay is above the ${maxGross} the chart goes up to.`;
}

/** The zone chart's one visible line: the outcome above in words, two figures at most (P10.1). */
export function zoneChartSummary(step: string, takeHome: string): string {
  return `Of the next ${step}, about ${takeHome} reaches your pay.`;
}

export const thresholdTooltip = (label: string, gross: string): string =>
  `${label}: ${gross} pay before tax`;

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
    STEPPED_ZONE_LABEL,
    DELTA_PANEL_COPY,
    EXPLORER_COPY,
  ]);
  for (const kind of [
    "incomeTaxStarts",
    "higherRate",
    "additionalRate",
    "taperStart",
    "taperEnd",
    "niPrimaryThreshold",
    "niUpperEarningsLimit",
    "hicbcStart",
    "hicbcEnd",
  ]) {
    out.push(thresholdLabel({ kind }));
  }
  out.push(thresholdLabel({ kind: "scottishBand", band: { name: "Intermediate", rate: 0.21 } }));
  for (const plan of Object.keys(STUDENT_LOAN_PLAN_LABELS)) {
    out.push(thresholdLabel({ kind: "studentLoan", plan }));
  }
  out.push(
    asAtTaxYear("2026/27"),
    pensionPreviewSentence("£1,000", "£550", "£1,000"),
    chartSummary(true, "£150,000"),
    chartSummary(false, "£150,000"),
    zoneChartSummary("£1,000", "£580"),
    thresholdTooltip("Higher rate (40%)", "£50,270"),
    liveTakeHomeMessage("£720"),
  );
  return out;
}
