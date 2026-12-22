/**
 * The Calculators words (E12 S14, plan 9.10g). Phone: every word here is shown by the phone only.
 * Web's tools keep their own words in `@repo/ui` (`packages/ui/src/calculators`, the tools index
 * and `TakeHomeDeltaPanel/copy.ts`), which this package may not depend on, so these say the same
 * words again, and web's `calculatorsCopyParity.test.tsx` pins each one to web's own. The tool
 * names and the line under each are in the phone's `src/navigation/toolItems.ts`.
 *
 * Words web has no version of: the website link to each tool's guide and common questions
 * (ruling 3), and what to type when a field cannot be read (web's sliders cannot hold such a
 * value). The index line leaves out "No account needed": the app is signed in (ruling 1). Web's
 * sign-up button and its short forms are not here (rulings 2 and scope).
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only:
 * neither side of a comparison is named the better one (advice policy R1). Every figure comes from
 * `@flump/finance-engine/calculators`; these functions only put them into words.
 */
import { formatCurrency } from "@flump/format";

/** As `formatMoney(n).text` in `@repo/ui`: whole pounds, "£1,200". */
const money = (n: number) => formatCurrency(n, undefined, { fractionDigits: 0 });

/** The list's title and line: web's `TOOLS_INDEX_TITLE` and `TOOLS_INDEX_DESCRIPTION`. */
export const CALCULATORS = {
  title: "UK money calculators, free during the beta",
  description: "Calculators for UK debt, mortgages, student loans and tax.",
  /** `TOOLS_INDEX_DESCRIPTION`'s words in full, shown when opened signed out (E12 S17). */
  signedOutDescription:
    "Calculators for UK debt, mortgages, student loans and tax. No account needed.",
  /** Way back to sign in or create an account from the signed-out calculators (E12 S17). */
  signedOutAccountNote: "Sign in or create an account to save your own figures.",
  goToSignIn: "Go to sign in",
  /** Phone only: the website's tool page holds the guide and FAQ (ruling 3). */
  guideOnWebsite: "Guide and common questions on the website",
} as const;

/**
 * Phone only: under a typed percentage or whole number the field cannot read ("24.95" where one
 * decimal place is taken). An amount uses the account forms' `FIELD_ERRORS.amount`. The outcome
 * keeps the last figure it could read until the field is fixed.
 */
export const toolPercentError = (decimals: number) =>
  decimals <= 0
    ? "Enter a whole percentage, such as 50."
    : decimals === 1
      ? "Enter a percentage with up to 1 decimal place, such as 24.9."
      : `Enter a percentage with up to ${decimals} decimal places, such as 4.25.`;
export const TOOL_WHOLE_NUMBER_ERROR = "Enter a whole number, such as 12.";
/** Phone only: under a typed number with decimals and no % (a term in years, an income multiple). */
export const TOOL_NUMBER_ERROR = "Enter a number with up to 2 decimal places, such as 4.5.";

const UP_TO_TWO_PLACES = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/** "years" for 1 is "year"; a unit that is not a plural ("a month") stays as it is. */
const singular = (unit: string) => (unit.endsWith("s") ? unit.slice(0, -1) : unit);

/**
 * Phone only: under a typed figure outside its limit, which the tool holds at the nearest end
 * (S22 device check: a term of 4009 years became 40 with no word). Web's sliders cannot go past
 * their ends, so web has no such line.
 */
export const toolLimitError = (
  kind: "money" | "percent" | "whole" | "number",
  limit: { readonly min: number; readonly max: number },
  held: number,
  unit?: string,
) => {
  const shown = (n: number) =>
    kind === "money"
      ? money(n)
      : kind === "percent"
        ? `${UP_TO_TWO_PLACES.format(n)}%`
        : unit
          ? `${UP_TO_TWO_PLACES.format(n)} ${n === 1 ? singular(unit) : unit}`
          : UP_TO_TWO_PLACES.format(n);
  const what = kind === "money" ? "an amount" : kind === "percent" ? "a percentage" : "a number";
  return `Enter ${what} from ${shown(limit.min)} to ${shown(limit.max)}. Until then, ${shown(held)} is used.`;
};

/** The same words as `DEBT_SNOWBALL_COPY` in `@repo/ui`. */
export const DEBT_METHODS = {
  balance: "Balance",
  rate: "Interest rate (APR)",
  minimum: "Minimum payment a month",
  edit: "Edit",
  remove: "Remove",
  add: "Add a debt",
  extra: "Extra payment a month",
  extraHelp: "Paid on top of every minimum payment.",
  kpiDate: "Estimated debt-free date",
  dateSame: "The same with either method.",
  notPaidOff: "Not paid off at these payments",
  notPaidOffDetail: "The debts are not paid off at these payments.",
  kpiAvalanche: "Total interest, highest rate first (avalanche)",
  kpiSnowball: "Total interest, smallest balance first (snowball)",
  nothingOwed: "No balance to repay",
  nothingOwedDetail: "There is no debt balance to pay off.",
  nothingOwedInterest: "No interest, as there is no balance.",
  details: "Show details",
  detailsCaption: "Estimated payoff for each method",
  dateColumn: "Debt-free date",
  durationColumn: "Time to pay off",
  interestColumn: "Total interest",
  avalancheRow: "Highest rate first",
  snowballRow: "Smallest balance first",
  explainerTitle: "How the two methods differ",
  explainer:
    "Both methods pay every minimum and put the extra payment on one debt at a time. Highest rate first puts it on the debt with the highest interest rate; smallest balance first puts it on the smallest balance. When a debt is paid off, its payment moves to the next one.",
  controlsLabel: "Your debts",
} as const;

/** "Debt 1: credit card", or "Debt 3" for one the person added. */
export const debtLegend = (n: number, kind?: string) => (kind ? `Debt ${n}: ${kind}` : `Debt ${n}`);
export const editDebtLabel = (n: number) => `Edit debt ${n} rate and minimum payment`;
export const removeDebtLabel = (n: number) => `Remove debt ${n}`;
/** "With the highest rate first. Smallest balance first: October 2029." */
export const dateAvalancheSooner = (snowballDate: string) =>
  `With the highest rate first. Smallest balance first: ${snowballDate}.`;
/** "With the smallest balance first. Highest rate first: October 2029." */
export const dateSnowballSooner = (avalancheDate: string) =>
  `With the smallest balance first. Highest rate first: ${avalancheDate}.`;

/** One method's payoff, for the announcement. */
interface MethodPayoff {
  debtFreeDate: string;
  totalInterest: number;
}

/** As `debtSnowballAnnouncement` in `@repo/ui`, branch by branch (the engine picks the branch). */
export const debtMethodsAnnouncement = (
  branch: "nothingOwed" | "notPaidOff" | "both",
  avalanche: MethodPayoff,
  snowball: MethodPayoff,
): string => {
  if (branch === "nothingOwed") {
    return "Illustration: there is no debt balance to pay off";
  }
  if (branch === "notPaidOff") {
    return "Illustration: the debts are not paid off at these payments";
  }
  return `Illustration: highest rate first, estimated debt-free date ${avalanche.debtFreeDate}, total interest ${money(
    avalanche.totalInterest,
  )}. Smallest balance first, estimated debt-free date ${snowball.debtFreeDate}, total interest ${money(
    snowball.totalInterest,
  )}`;
};

/** The same as `ZERO_PERCENT_COPY`. */
export const ZERO_PERCENT = {
  balance: "Balance on the 0% card",
  months: "Months left on the 0% deal",
  rate: "Rate after the deal (APR)",
  rateHelper: "The card's standard rate once the 0% deal ends.",
  kpiPayment: "Estimated monthly payment",
  kpiPaymentSubtext:
    "Pays off the balance before the deal ends and interest starts, as long as no fees are added.",
  nothingOwed: "No balance to repay",
  nothingOwedSubtext: "There is no balance on the 0% card to pay off.",
  kpiLeftNothingOwedSubtext: "Nothing is left when the deal ends.",
  kpiLeft: "Left after minimum payments",
  kpiLeftSubtext: "At today's minimum payment.",
  kpiLeftClearedSubtext: "Minimum payments clear it in time.",
  kpiInterest: "Estimated first-year interest",
  kpiInterestSubtext: "If nothing more were paid.",
  explainerTitle: "What happens when the 0% deal ends",
  explainer:
    "Any balance left when the 0% deal ends is charged interest at the card's standard rate. Fees, such as a balance transfer fee, are not included here.",
  minimumExplainer:
    "The minimum payment is taken as 2% of today's balance, or £25 if that is more, each month. It stays at that amount until the deal ends.",
  interestExplainer:
    "The interest estimate is for the first year after the deal ends, on the amount left, at the rate you entered.",
} as const;

/** The same as `zeroPercentAnnouncement`. */
export const zeroPercentAnnouncement = (monthly: number) =>
  `Illustration: ${money(monthly)} a month pays off the balance before the 0% deal ends`;
/** The same as `ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT`. */
export const ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT =
  "Illustration: there is no balance to pay off";

/** The same as `OVERDRAFT_COPY`. */
export const OVERDRAFT = {
  balance: "Average amount overdrawn",
  rate: "Overdraft interest rate (EAR)",
  rateHelp: "The equivalent annual rate (EAR) shown in your banking app or on your statement.",
  kpiYear: "Estimated interest a year",
  /** Follows the monthly figure in the line under the headline: "£40 a month, charged to ...". */
  monthLine: "a month, charged to your current account.",
  explainerTitle: "How overdraft interest works",
  explainer:
    "An arranged overdraft has no fixed end date. Interest is charged for as long as the account is overdrawn, and stops on any amount that is paid off.",
} as const;

/** "£40 a month, charged to your current account." */
export const overdraftMonthLine = (monthly: number) => `${money(monthly)} ${OVERDRAFT.monthLine}`;
/** The same as `overdraftAnnouncement`. */
export const overdraftAnnouncement = (annual: number) =>
  `Illustration: estimated overdraft interest ${money(annual)} a year`;

/** The same as `MORTGAGE_ISA_COPY`, the words the full tool shows. */
export const MORTGAGE_ISA = {
  balance: "Mortgage balance",
  rate: "Mortgage interest rate",
  extra: "Extra money a month",
  moreOptions: "Mortgage term and ISA growth",
  isaGrowth: "Assumed ISA growth a year",
  term: "Years left on the mortgage",
  /** One fixed label in every case, so neither option reads as the winner. */
  kpiDifference: "Estimated difference between interest saved and ISA growth",
  kpiDifferenceSubtext:
    "The same amount each month, either overpaid or paid into an ISA, over the years left. ISA growth is not fixed and can be negative.",
  kpiInterestSaved: "Overpaying: estimated interest saved",
  kpiInterestSavedSubtext: "Paid off sooner, if the rate stays the same.",
  kpiInterestSavedNoBalance: "No mortgage balance entered.",
  kpiInterestSavedNoExtra: "No overpayment entered.",
  kpiIsaGrowth: "ISA: estimated growth",
  kpiIsaGrowthSubtext: "On top of the money paid in, at the growth rate you entered.",
  explainerTitle: "How this is worked out",
  explainer:
    "Both are compared over the years left that you set. This does not count investing the mortgage payment once the mortgage is paid off early, charges, or early repayment limits on your mortgage.",
} as const;

/** "Overpaying pays the mortgage off 5 years 4 months sooner, if the rate stays the same." */
export const mortgageIsaSooner = (sooner: string) =>
  `Overpaying pays the mortgage off ${sooner} sooner, if the rate stays the same.`;
/** The same as `mortgageIsaAnnouncement`. */
export const mortgageIsaAnnouncement = (interestSaved: number, isaGrowth: number) =>
  `Illustration: overpaying, estimated interest saved ${money(interestSaved)}. ISA, estimated growth ${money(isaGrowth)}.`;

/**
 * The same words as `DELTA_PANEL_COPY.unverifiedBanner` in `@repo/ui`: the projection notice's lead on Section 24, and on
 * income above £100,000 when a rule it uses is not yet signed off.
 */
export const UNVERIFIED_LEAD =
  "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.";

/** The same as `STUDENT_LOAN_COPY`, the words the tool shows. */
export const STUDENT_LOAN = {
  plan: "Student loan plan",
  salary: "Yearly salary before tax",
  balance: "Student loan balance",
  kpiMonth: "Estimated repayment a month",
  kpiMonthSubtext: "A share of pay above the plan's threshold, taken from your salary.",
  kpiOutcome: "Estimated outcome",
  outcomeRepaid: "Paid off before write-off",
  outcomeNothingOwed: "No balance to repay",
  reasonRepaid: "Estimate: repayments at this salary pay off the balance before it is written off.",
  reasonWrittenOff:
    "Estimate: repayments at this salary do not pay off the balance, so the rest is written off then.",
  reasonNothingOwed: "There is no balance left to repay.",
  explainerTitle: "How this is worked out",
} as const;

/** The same as `STUDENT_LOAN_COPY.plans`, in web's order. */
export const STUDENT_LOAN_PLANS = [
  { value: "plan1", label: "Plan 1 (England or Wales before 2012, Northern Ireland)" },
  { value: "plan2", label: "Plan 2 (2012–2023 England/Wales)" },
  { value: "plan4", label: "Plan 4 (Scotland)" },
  { value: "plan5", label: "Plan 5 (England, from 2023)" },
  { value: "postgrad", label: "Postgraduate loan (master's or doctoral)" },
] as const;

/** "Written off after 30 years". */
export const studentLoanWrittenOff = (years: number) => `Written off after ${years} years`;
/** "Repayments on this plan are 9% of pay above £29,385 a year." */
export const studentLoanRate = (ratePercent: number, threshold: number) =>
  `Repayments on this plan are ${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(ratePercent)}% of pay above ${money(threshold)} a year.`;
/** What the outcome assumes. The dates are `STUDENT_LOAN_INTEREST`'s in the engine. */
export const studentLoanAssumptions = (interestPercent: number, writeOffYears: number) =>
  `This estimate assumes your salary stays the same, interest stays at ${interestPercent}% a year (the rate set for 1 September 2026 to 31 August 2027) and the loan has its full ${writeOffYears} years left.`;
/** The same as `studentLoanAnnouncement`. */
export const studentLoanAnnouncement = (monthly: number, annual: number) =>
  `Illustration: estimated repayment ${money(monthly)} a month, ${money(annual)} a year`;

/** The same as `SECTION24_COPY`, the words the tool shows. */
export const SECTION24 = {
  rentalIncome: "Rental income a year, before costs",
  mortgageInterest: "Mortgage interest a year",
  otherIncome: "Other taxable income a year",
  otherIncomeHelper: "Salary or profits.",
  otherCosts: "Other allowable costs",
  allowableExpenses: "Other allowable costs a year (repairs, agent fees)",
  kpiTax: "Estimated tax on rental income",
  kpiTaxSubtext: "After the tax credit for mortgage interest.",
  kpiCash: "Estimated cash left a year",
  kpiCashSubtext: "After costs, interest and tax.",
  kpiRate: "Tax share of taxable profit",
  kpiRateSubtext: "Rent less costs, before interest.",
  broughtForwardDrawer: "Unused interest from earlier years",
  broughtForward: "Mortgage interest not yet used from earlier years",
  broughtForwardHelper: "Shown on your last tax return, if you have any.",
  explainerTitle: "How Section 24 works",
  explainer:
    "Mortgage interest is not deducted from rental profit. Instead, the tax is reduced by 20% of the interest. The reduction is at most 20% of the rental profit, or of your income above the Personal Allowance if that is lower. Interest that cannot be used this year carries forward to the next. Rent of £1,000 or less is not taxed. Above that, the estimate takes off the £1,000 property allowance instead of your costs when that gives less tax. Then there is no reduction for interest. The estimate uses England, Wales and Northern Ireland rates for a sole owner. Flump does not file your tax return.",
  explainerMethod:
    "No law sets out the tax on rental income on its own. The estimate is your tax with the rent minus your tax without it.",
  explainerLoss:
    "Tax is worked out before mortgage interest is taken off. So the tax can be more than the cash the property makes, and the cash left can be below zero.",
} as const;

/** The same as `section24CarriedForward`. */
export const section24CarriedForward = (amount: number) =>
  `${money(amount)} of mortgage interest could not be used this year. It carries forward to next year.`;
/** The same as `section24Announcement`: a cash loss keeps its minus sign. */
export const section24Announcement = (tax: number, cash: number) =>
  `Illustration: estimated tax on rental income ${money(tax)} a year. Estimated cash left ${money(cash)} a year.`;

/** The same as `TAX_TRAP_COPY` (`TaxTrapCalculator/copy.ts`), the words the tool shows. */
export const TAX_TRAP = {
  grossIncome: "Pay before tax a year",
  contribution: "Pension contribution a year",
  contributionHelp: "Modelled as salary sacrifice.",
  region: "Where you pay tax",
  kpiTakeHomeReduction: "Estimated reduction in take-home pay",
  kpiTakeHomeChange: "Estimated change in take-home pay",
  kpiTakeHomeSubtext: "The whole contribution goes into your pension.",
  noContribution: "With no pension contribution, take-home pay stays the same.",
  kpiTaxAndNiReduction: "Estimated reduction in Income Tax and National Insurance",
  kpiTaxAndNiChange: "Estimated change in Income Tax and National Insurance",
  kpiTaxAndNiSubtext: "Because the contribution lowers adjusted net income.",
  noContributionTaxAndNi: "With no pension contribution, these stay the same.",
  details: "Show details",
  factsCaption: "Estimated figures before and with this contribution",
  beforeColumn: "Before",
  afterColumn: "With this contribution",
  factAdjustedNetIncome: "Adjusted net income",
  factPersonalAllowance: "Personal Allowance",
  factTakeHome: "Take-home pay a year",
  factNextThousand: "Share deducted from the next £1,000",
  childcareHeading: "Childcare support",
  assumptionsHeading: "How this is worked out",
} as const;

/**
 * Taxable benefits, Gift Aid and the contribution that brings adjusted net income to the taper
 * start (22 December 2026). Web and the phone both read these; web's own `copy.ts` holds the rest.
 * The share of pay always sits with the drop in take-home pay (advice policy R1), and nothing says
 * what to do with either.
 */
export const TAX_TRAP_MORE = {
  drawer: "Benefits and Gift Aid",
  taxableBenefits: "Taxable benefits from work a year",
  taxableBenefitsHelp:
    "Such as a company car or medical cover. The taxable value is on a P11D, or on your payslip if the benefit is taxed through payroll.",
  giftAid: "Gift Aid donations a year",
  giftAidHelp: "The amount you paid.",
  factShare: "Contribution as a share of pay",
  reachContribution: "Pension contribution a year",
  reachShare: "The same, as a share of pay before tax, rounded up",
  reachTakeHome: "Reduction in take-home pay, compared with no contribution",
  benefitsWorking:
    "Taxable benefits are taxed with your pay and count towards adjusted net income. They are not cash, so take-home pay leaves them out. No National Insurance is worked out on them, though a few benefits do carry it.",
} as const;

/** The table's name, and its heading on the phone. `taperStart` is the engine's. */
export const taxTrapReachTitle = (taperStart: number) =>
  `Where adjusted net income is ${money(taperStart)}`;
/** In place of the table: adjusted net income is at or below the line with no contribution. */
export const taxTrapReachNotAbove = (ani: number, taperStart: number) =>
  `With no pension contribution, adjusted net income is an estimated ${money(ani)}. That is not above ${money(taperStart)}.`;
/** In place of the table: the contribution would be over what the calculator or the pay holds. */
export const taxTrapReachOverLimit = (max: number, taperStart: number) =>
  `A contribution of ${money(max)}, the most this calculator takes at this pay, leaves adjusted net income over ${money(taperStart)}.`;
export const taxTrapAnnualAllowance = (allowance: number) =>
  `The standard annual allowance for pension contributions is ${money(allowance)}. Employer contributions count towards it.`;
export const taxTrapGiftAidWorking = (grossUp: number) => {
  const each = formatCurrency(grossUp, undefined, { fractionDigits: 2 });
  return `Each ${money(1)} you give with Gift Aid takes ${each} off adjusted net income. It also raises the income at which higher rates of tax start by ${each}. The donation itself is not taken off take-home pay. Gift Aid covers donations up to four times the tax you pay in the year.`;
};

/** The same as `TAX_TRAP_COPY.regionOptions`. */
export const TAX_TRAP_REGIONS = {
  ENGLAND_NI_WALES: "England, Wales or N. Ireland",
  SCOTLAND: "Scotland",
} as const;

/**
 * As `TAX_TRAP_COPY.childcareNote` in `@repo/ui`, with the income line from the engine
 * (`TAX_TRAP_CHILDCARE_LIMIT`) so no tax figure is typed here.
 */
export const taxTrapChildcareNote = (limit: number) =>
  `Tax-Free Childcare and the extended funded childcare hours for working parents in England are not available if either parent's adjusted net income is over ${money(limit)}. The universal 15 hours for 3- and 4-year-olds are not income-tested.`;
/**
 * `childcareSource` in `@repo/ui` without "(opens in a new tab)": on a phone the link opens the browser.
 * Phone's own, pinned to web's words by web's parity test.
 */
export const TAX_TRAP_CHILDCARE_LINK = "Childcare rules on GOV.UK";
/** The same as `CHILDCARE_URL`. */
export const TAX_TRAP_CHILDCARE_URL = "https://www.gov.uk/tax-free-childcare";

/** The same as `factLine`. `taperStart` is the engine's, from the year's rules. */
export const taxTrapFactLine = (taperStart: number) =>
  `Above ${money(taperStart)} of adjusted net income, the Personal Allowance goes down as adjusted net income rises. A pension contribution lowers adjusted net income.`;
/** The same as `taperNote` then `taperRange`, as the details show them, one after the other. */
export const taxTrapTaperNote = (taperStart: number, taperEnd: number) =>
  `The Personal Allowance goes down by £1 for every £2 of adjusted net income over ${money(taperStart)}, until it reaches £0. Taper: adjusted net income from ${money(taperStart)} to ${money(taperEnd)}.`;
/** The same as `childcareStatus`, with the line from the engine (`TAX_TRAP_CHILDCARE_LIMIT`). */
export const taxTrapChildcareStatus = (ani: number, over: boolean, limit: number) =>
  over
    ? `With this contribution, adjusted net income is an estimated ${money(ani)}: over ${money(limit)}.`
    : `With this contribution, adjusted net income is an estimated ${money(ani)}: ${money(limit)} or less.`;
/** The same as `pensionPreviewSentence`, the tool's announcement. */
export const taxTrapAnnouncement = (
  contribution: number,
  takeHomeChange: number,
  reaches: number,
) =>
  `An extra ${money(contribution)} a year into your pension would lower take-home by an estimated ${money(takeHomeChange)}, and ${money(reaches)} would reach your pension.`;

/** The same as `ASSUMPTION_COPY`: each assumption the engine names under "How this is worked out". */
export const TAX_ASSUMPTIONS = {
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
export type TaxAssumptionCode = keyof typeof TAX_ASSUMPTIONS;
/** The same as `DELTA_PANEL_COPY.notConfirmed`, after an assumption whose rule is not yet signed off. */
export const NOT_CONFIRMED = "(not yet confirmed)";

/** The same as `EXPLORER_COPY` (`TakeHomeDeltaPanel/copy.ts`), the words the pay rise tool shows. */
export const PAY_RISE = {
  grossPay: "Pay before tax a year",
  bonus: "Bonus a year",
  region: "Where you pay tax",
  pensionMethod: "Pension contribution type",
  pensionAmount: "Pension contribution a year",
  pensionAmountReliefAtSource: "What you pay into your pension a year (tax relief is added on top)",
  moreDetails: "Salary and deduction options",
  studentLoans: "Student loan plans",
  childBenefit: "Include Child Benefit",
  children: "Children receiving Child Benefit",
  taxYear: "Tax year",
  kpiNextThousand: "Estimated take-home from the next £1,000",
  kpiNextThousandSubtext: "The rest goes to tax and other deductions.",
  modelPension: "Model a pension contribution",
  extraPension: "Extra pension contribution",
} as const;

/**
 * Web's `HOUSEHOLD_CHILD_BENEFIT_COPY`: whose the Child Benefit charge is in the person's household
 * (E34 C6), shown signed in only, while Child Benefit is on and the answer is known.
 */
export const PAY_RISE_HOUSEHOLD = {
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

/** The same as `EXPLORER_COPY.pensionMethodOptions`, in web's order. */
export const PAY_RISE_PENSION_METHODS = {
  none: "None",
  "salary-sacrifice": "Salary sacrifice",
  "net-pay": "Net pay arrangement",
  "relief-at-source": "Relief at source",
} as const;

/** The same as `STUDENT_LOAN_PLAN_LABELS`: the pay rise tool's plan switches. */
export const PAY_RISE_PLAN_LABELS = {
  plan1: "Plan 1",
  plan2: "Plan 2",
  plan4: "Plan 4",
  plan5: "Plan 5",
  postgrad: "Postgraduate loan",
} as const;

/** The same as `DELTA_PANEL_COPY`, the words of the deductions list and its drawers. */
export const DEDUCTIONS = {
  tableCaption: "Where the next £1,000 goes",
  assumptionsHeading: "How this is worked out",
} as const;

/** The same as `DELTA_TABLE_ROWS`: each deduction's name, in web's order. */
export const DEDUCTION_ROWS = [
  { key: "incomeTax", label: "Income Tax" },
  { key: "nationalInsurance", label: "National Insurance" },
  { key: "studentLoan", label: "Student loan" },
  { key: "hicbc", label: "Child Benefit charge" },
  { key: "pension", label: "Pension" },
] as const;

/**
 * Phone only: over the inputs when the tool is opened from Pay, which hands over the saved pay
 * details to start from (ruling 6). Nothing typed here goes back to them.
 */
export const PAY_RISE_FROM_PAY =
  "This starts from your saved pay details. They stay as they are, whatever you change here.";

/** Pounds, with pence only when the engine says to (`penceDigits`, `takeHomeDigits`). */
const pounds = (n: number, digits: 0 | 2) =>
  formatCurrency(n, undefined, { fractionDigits: digits });

/** As `pensionPreviewSentence` in `@repo/ui`, with the three figures in pence when any has some. */
export const payRisePensionSentence = (
  contribution: number,
  takeHomeChange: number,
  reaches: number,
  digits: 0 | 2,
) =>
  `An extra ${pounds(contribution, digits)} a year into your pension would lower take-home by an estimated ${pounds(takeHomeChange, digits)}, and ${pounds(reaches, digits)} would reach your pension.`;

/** The same as `liveTakeHomeMessage`, the pay rise tool's announcement. */
export const payRiseAnnouncement = (takeHome: number, digits: 0 | 2) =>
  `Take-home from the next £1,000: an estimated ${pounds(takeHome, digits)}`;
