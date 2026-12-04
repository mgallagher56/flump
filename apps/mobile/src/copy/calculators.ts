/**
 * The Calculators words (E12 S14, plan 9.10f), copied word for word from web's tools so both apps
 * say the same: each calculator's `*_COPY` and announcement (`packages/ui/src/calculators`), and
 * the `/tools` index's title and line. Web's `calculatorsCopyParity.test.tsx` pins each one to
 * web's own. The tool names and the line under each are in `src/navigation/toolItems.ts`.
 *
 * Mobile-only words: the website link to each tool's guide and common questions (ruling 3), and
 * what to type when a field cannot be read (web's sliders cannot hold such a value). The
 * index line leaves out "No account needed": the app is signed in (ruling 1). Web's sign-up button
 * and its short forms are not here (rulings 2 and scope).
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only:
 * neither side of a comparison is named the better one (advice policy R1). Every figure comes from
 * `@flump/finance-engine/calculators`; these functions only put them into words.
 */
import { formatCurrency } from "@flump/format";

/** Web's `formatMoney(n).text`: whole pounds, "£1,200". */
const money = (n: number) => formatCurrency(n, "GBP", { fractionDigits: 0 });

/** The list's title and line: web's `TOOLS_INDEX_TITLE` and `TOOLS_INDEX_DESCRIPTION`. */
export const CALCULATORS = {
  title: "UK money calculators, free during the beta",
  description: "Calculators for UK debt, mortgages, student loans and tax.",
  /** Mobile-only: the website's tool page holds the guide and FAQ (ruling 3). */
  guideOnWebsite: "Guide and common questions on the website",
} as const;

/**
 * Mobile only: under a typed percentage or whole number the field cannot read ("24.95" where one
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

/** Web's `DEBT_SNOWBALL_COPY`, the words the full tool shows. */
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

/** Web's `debtSnowballAnnouncement`, branch by branch (the engine picks the branch). */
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

/** Web's `ZERO_PERCENT_COPY`. */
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

/** Web's `zeroPercentAnnouncement`. */
export const zeroPercentAnnouncement = (monthly: number) =>
  `Illustration: ${money(monthly)} a month pays off the balance before the 0% deal ends`;
/** Web's `ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT`. */
export const ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT =
  "Illustration: there is no balance to pay off";

/** Web's `OVERDRAFT_COPY`. */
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
/** Web's `overdraftAnnouncement`. */
export const overdraftAnnouncement = (annual: number) =>
  `Illustration: estimated overdraft interest ${money(annual)} a year`;

/** Web's `MORTGAGE_ISA_COPY`, the words the full tool shows. */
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
/** Web's `mortgageIsaAnnouncement`. */
export const mortgageIsaAnnouncement = (interestSaved: number, isaGrowth: number) =>
  `Illustration: overpaying, estimated interest saved ${money(interestSaved)}. ISA, estimated growth ${money(isaGrowth)}.`;
