import { AI_EXPORT_DATA_SETS, AiContextPackDto } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { budgetGroupOf } from "@flump/finance-engine";
import type {
  BudgetRowLink,
  ContextPackBudgetFigure,
  ContextPackMarkdownPart,
  FlumpAiContextPack,
} from "@flump/finance-engine";
import { budgetLinkDataSets, isBorrowingRate } from "@flump/mcp";
import type { HousingSource } from "@flump/mcp";

/**
 * Which parts of the context pack each data set holds (AI data access, 20 Dec 2026). A part is
 * shared only while every set it reads is on: the observations mix net worth, debts, the budget
 * and salary, so they need all four. Work log, savings goals and retirement are not in the pack.
 */
const PART_SETS: Readonly<Record<ContextPackMarkdownPart, ReadonlyArray<AiDataSet>>> = {
  observations: ["accounts", "debt", "budget", "profile"],
  netWorth: ["accounts"],
  debts: ["debt"],
  budget: ["budget"],
  salaryTax: ["profile"],
  isa: ["accounts"],
  // The estimate adds the saved salary to the recorded income.
  selfAssessment: ["selfAssessment", "profile"],
};

const isPart = (key: string): key is ContextPackMarkdownPart => key in PART_SETS;

/** The parts to leave out of the Markdown for these shared sets. */
export function contextPackPartsLeftOut(
  shared: ReadonlyArray<AiDataSet>,
): Array<ContextPackMarkdownPart> {
  const on = new Set(shared);
  return Object.keys(PART_SETS).flatMap((key) =>
    isPart(key) && !PART_SETS[key].every((set) => on.has(set)) ? [key] : [],
  );
}

/**
 * The data sets not shared that the pack can hold, in settings order. A phone build from before
 * the business set cannot read its key.
 */
export function notSharedSets(shared: ReadonlyArray<AiDataSet>): Array<AiDataSet> {
  return AI_EXPORT_DATA_SETS.filter((set) => !shared.includes(set));
}

/**
 * The baseline fields each set holds. Balances saved on accounts (cash, pensions, property,
 * mortgages and other debts) are "Accounts and net worth"; everything else the baseline carries
 * is a saved profile answer ("Income and profile details"). A key in neither list is dropped
 * (fail closed), so a field the engine adds to the baseline reaches an AI only once listed here.
 */
const BASELINE_ACCOUNT_FIELDS: ReadonlyArray<string> = [
  "propertyValue",
  "mortgageBalance",
  "totalCashSavings",
  "totalPensionPot",
  "totalUnsecuredDebt",
];
const BASELINE_PROFILE_FIELDS: ReadonlyArray<string> = [
  "userId",
  "age",
  "taxYear",
  "ukRegion",
  "ukRegionAssumed",
  "employmentStatus",
  "annualGrossSalary",
  "monthlyTakeHomeOverride",
  "annualBonusOrSideIncome",
  "housingStatus",
  "monthlyHousingCost",
  "monthlyOtherOutgoings",
  "pensionContributionPct",
  "employerPensionMatchPct",
  "isSalarySacrifice",
  "studentLoanPlan",
  "propertyOwnershipSharePct",
  "enabledModules",
];

/** What a budget line or saved fact in the pack is linked to. */
const linkOf = (line: {
  linked?: BudgetRowLink;
  linkKind?: BudgetRowLink | null;
  link?: BudgetRowLink;
}) => line.linked ?? line.linkKind ?? line.link;

/** What the budget part is redacted against: the shared sets, the housing source, saved debts. */
interface BudgetSharing {
  shared: ReadonlyArray<AiDataSet>;
  housing: HousingSource;
  hasDebts: boolean;
  /** A debt minimum was estimated from its balance, so what counts it gives the balance away. */
  minimumsEstimated: boolean;
}

const isBudgetLineShown = (line: Parameters<typeof linkOf>[0], by: BudgetSharing) =>
  budgetLinkDataSets(linkOf(line), by.housing).every((set) => by.shared.includes(set));

/**
 * The budget figures that count something not shared, for a person who shares the budget. A linked
 * line whose set is off hides every total it is in. Breathing room and safe to spend also count
 * the saved debt minimums ("Debt details"), breathing room the account balances, and safe to
 * spend the take-home pay.
 */
function budgetFiguresNotShared(
  bg: AiContextPackDto["budgetSummary"],
  by: BudgetSharing,
): Array<ContextPackBudgetFigure> {
  const on = (set: AiDataSet) => by.shared.includes(set);
  const hidden = [...bg.entries, ...(bg.entriesNotSet ?? [])].filter(
    (line) => !isBudgetLineShown(line, by),
  );
  const groups = new Set(hidden.flatMap((line) => (line.isIncome ? [] : [budgetGroupOf(line)])));
  const lineHidden = hidden.length > 0;
  const minimumsHidden = (by.hasDebts && !on("debt")) || (by.minimumsEstimated && !on("accounts"));
  const hiddenWhen: Readonly<Record<ContextPackBudgetFigure, boolean>> = {
    monthlyIncome: hidden.some((line) => line.isIncome),
    essentialBillsMonthly: groups.has("essentials"),
    discretionarySpendMonthly: groups.has("discretionary"),
    plannedSavingsMonthly: groups.has("savings"),
    monthlySurplus: lineHidden,
    safeToSpend: lineHidden || minimumsHidden || !on("profile"),
    emergencyRunwayMonths: lineHidden || minimumsHidden || !on("accounts"),
  };
  return BUDGET_FIGURES.filter((key) => hiddenWhen[key]);
}

const BUDGET_FIGURES: ReadonlyArray<ContextPackBudgetFigure> = [
  "monthlyIncome",
  "essentialBillsMonthly",
  "discretionarySpendMonthly",
  "plannedSavingsMonthly",
  "monthlySurplus",
  "safeToSpend",
  "emergencyRunwayMonths",
];

/** The budget part with its hidden figures null and the lines whose set is off left out. */
function redactBudget(
  bg: AiContextPackDto["budgetSummary"],
  by: BudgetSharing,
  notShared: ReadonlyArray<ContextPackBudgetFigure>,
): AiContextPackDto["budgetSummary"] {
  const isShown = (line: Parameters<typeof linkOf>[0]) => isBudgetLineShown(line, by);
  return {
    ...bg,
    ...Object.fromEntries(notShared.map((key) => [key, null])),
    entries: bg.entries.filter(isShown),
    entriesNotSet: (bg.entriesNotSet ?? []).filter(isShown),
    savedFactsNotInBudget: (bg.savedFactsNotInBudget ?? []).filter(isShown),
  };
}

/**
 * An account without what its borrowing costs ("Debt details"): the rate, and the monthly payment
 * on a debt or student loan. Its balance stays, and so does a mortgage's payment, which is the
 * housing cost and belongs to the accounts. The contract holds both as numbers, so each is 0 with
 * its `Known` flag false, as for a figure never saved.
 */
function withoutBorrowingCost(
  account: AiContextPackDto["portfolio"]["accounts"][number],
): AiContextPackDto["portfolio"]["accounts"][number] {
  return {
    ...account,
    ...(isBorrowingRate(account.category) && { interestRate: 0, interestRateKnown: false }),
    ...((account.category === "debt" || account.category === "studentLoans") && {
      monthlyContribution: 0,
      monthlyContributionKnown: false,
    }),
  };
}

/** What a debt keeps without its balance: which it is, its rate and any promotional deal. */
const DEBT_FIELDS_WITHOUT_BALANCE: ReadonlySet<string> = new Set([
  "id",
  "name",
  "debtType",
  "type",
  "apr",
  "interestRateApr",
  "aprKnown",
  "promoAprExpiryDate",
  "promotionalExpiryMonths",
  "revertApr",
  "minimumPaymentEstimated",
]);
/** The saved payment stays too; an estimated one is worked out from the balance. */
const DEBT_MINIMUM_FIELDS: ReadonlySet<string> = new Set(["minimumPayment", "minimumPaymentGbp"]);

/**
 * The debts without their balances ("Accounts and net worth") or anything worked out from one: the
 * totals, payoff dates, interest, estimated minimum payments and the payment a 0% deal needs. A
 * debt field in neither list above is dropped (fail closed).
 */
function withoutDebtBalances(
  debt: AiContextPackDto["debtSummary"],
): AiContextPackDto["debtSummary"] {
  return {
    ...debt,
    consumerDebts: debt.consumerDebts.map((item) =>
      Object.fromEntries(
        Object.entries(item).filter(
          ([key]) =>
            DEBT_FIELDS_WITHOUT_BALANCE.has(key) ||
            (DEBT_MINIMUM_FIELDS.has(key) && item.minimumPaymentEstimated === false),
        ),
      ),
    ),
    // The contract holds this as a number: 0 means not shared, as for the portfolio's totals.
    totalStartingDebtGbp: 0,
    monthlyMinimumsGbp: debt.monthlyMinimumsEstimated ? null : debt.monthlyMinimumsGbp,
    debtFreeDate: null,
    debtFreeDateUnknownReason: null,
    totalInterestGbp: null,
    avalancheVsSnowballComparison: null,
    promoCliffAlerts: [],
  };
}

/** A redacted pack, and the budget figures the Markdown must call "Not shared". */
export interface RedactedContextPack {
  pack: AiContextPackDto;
  budgetNotShared: ReadonlyArray<ContextPackBudgetFigure>;
}

/**
 * The pack with every part the person has not shared emptied: lists empty, figures that may be
 * null null, and figures the contract holds as numbers 0. The response's `notShared` says which
 * sets those are, and the Markdown (built from this same redacted pack) says "Not shared" in
 * their place, so a 0 is never read as a real figure. Fail closed:
 * - the baseline keeps a field only while the set holding it is on;
 * - the salary, and everything worked out from it (take-home pay in the budget, safe to spend,
 *   the salary tax, the student loan estimate and the Self Assessment estimate), goes unless
 *   "profile" is on, as the MCP tools null them;
 * - a debt's balance, and what is worked out from it, goes with "accounts" (owner, 22 Dec 2026);
 * - what borrowing costs, on the accounts list too, goes with "debt";
 * - a budget line linked to a figure from another set goes with that set (`redactBudget`).
 *   `housing` says where the housing line's figure was read.
 */
export function redactContextPack(
  pack: FlumpAiContextPack,
  shared: ReadonlyArray<AiDataSet>,
  housing: HousingSource,
): RedactedContextPack {
  const on = (set: AiDataSet) => shared.includes(set);
  // Read through the contract's strict schema: a new object in the response's shape, so the
  // redaction below never changes the pack it was given, and a field the contract does not name
  // fails here instead of reaching an AI unredacted.
  const out = AiContextPackDto.parse(pack);
  // Read before the debts are emptied below.
  const hasDebts = out.debtSummary.consumerDebts.length > 0;
  const minimumsEstimated = out.debtSummary.monthlyMinimumsEstimated;

  if (!(on("accounts") && on("debt") && on("budget") && on("profile"))) {
    out.observations = [];
  }
  const baselineKeys: Array<string> = [];
  if (on("profile")) {
    baselineKeys.push(...BASELINE_PROFILE_FIELDS);
  }
  if (on("accounts")) {
    baselineKeys.push(...BASELINE_ACCOUNT_FIELDS);
  }
  out.baseline = Object.fromEntries(
    Object.entries(out.baseline).filter(([key]) => baselineKeys.includes(key)),
  );
  if (!on("accounts")) {
    out.portfolio = {
      ...out.portfolio,
      netWorth: 0,
      totalAssets: 0,
      homeEstimate: 0,
      totalLiabilities: 0,
      totalLiquidCash: 0,
      totalInvestments: 0,
      totalPensions: 0,
      totalConsumerDebt: 0,
      totalMortgageBalance: 0,
      totalStudentLoans: 0,
      totalSavings: 0,
      monthlySavingsContributions: 0,
      weightedSavingsRate: null,
      monthlyHistory: [],
      accounts: [],
      netWorthLeavesOut: [],
    };
    out.isaAllowance = { ...out.isaAllowance, usedGbp: null, remainingGbp: null };
    // The salary tax carries the ISA allowance used, which is account data.
    const allowances = out.taxSummary.ukTaxCalculation.allowances;
    if (typeof allowances === "object" && allowances !== null) {
      out.taxSummary.ukTaxCalculation = {
        ...out.taxSummary.ukTaxCalculation,
        allowances: { ...allowances, isaAllowanceUsedGbp: null, isaAllowanceRemainingGbp: null },
      };
    }
  }
  if (!on("debt")) {
    out.portfolio = {
      ...out.portfolio,
      accounts: out.portfolio.accounts.map(withoutBorrowingCost),
    };
    out.debtSummary = {
      ...out.debtSummary,
      consumerDebts: [],
      totalStartingDebtGbp: 0,
      monthlyMinimumsGbp: null,
      monthlyMinimumsEstimated: false,
      debtFreeDate: null,
      debtFreeDateUnknownReason: null,
      totalInterestGbp: null,
      avalancheVsSnowballComparison: null,
      promoCliffAlerts: [],
    };
  }
  if (on("debt") && !on("accounts")) {
    out.debtSummary = withoutDebtBalances(out.debtSummary);
  }
  // The student loan estimate reads the salary (profile), the plan (profile) and the balance
  // (accounts), and is shown with the debts.
  if (!(on("debt") && on("profile") && on("accounts"))) {
    const { studentLoanEvaluation: _left, ...debt } = out.debtSummary;
    out.debtSummary = debt;
  }
  let budgetNotShared: ReadonlyArray<ContextPackBudgetFigure> = [];
  if (!on("budget")) {
    out.budgetSummary = {
      monthlyIncome: null,
      essentialBillsMonthly: null,
      discretionarySpendMonthly: null,
      plannedSavingsMonthly: null,
      monthlySurplus: null,
      safeToSpend: null,
      emergencyRunwayMonths: null,
      entries: [],
      entriesNotSet: [],
      savedFactsNotInBudget: [],
    };
  } else {
    const by: BudgetSharing = { shared, housing, hasDebts, minimumsEstimated };
    budgetNotShared = budgetFiguresNotShared(out.budgetSummary, by);
    out.budgetSummary = redactBudget(out.budgetSummary, by, budgetNotShared);
  }
  if (!on("profile")) {
    out.taxSummary = { ...out.taxSummary, ukTaxCalculation: {} };
  }
  // The Self Assessment estimate reads the saved salary (the PAYE income it adds to).
  if (!(on("selfAssessment") && on("profile"))) {
    const { selfAssessmentLedgerSummary: _left, ...tax } = out.taxSummary;
    out.taxSummary = tax;
  }
  return { pack: out, budgetNotShared };
}

/**
 * True for a redacted pack, which keeps the engine pack's shape: it is the engine's own pack read
 * through the contract and then only emptied, so the Markdown formatter can read it. Every part
 * the formatter would read from an emptied field is left out by `contextPackPartsLeftOut`.
 */
export function keepsEnginePackShape(
  pack: AiContextPackDto,
): pack is AiContextPackDto & FlumpAiContextPack {
  return pack.metadata.schemaVersion === "1.0.0";
}
