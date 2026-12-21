import { AI_DATA_SETS, AiContextPackDto } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import type { ContextPackMarkdownPart, FlumpAiContextPack } from "@flump/finance-engine";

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

/** The data sets not shared, in settings order. */
export function notSharedSets(shared: ReadonlyArray<AiDataSet>): Array<AiDataSet> {
  return AI_DATA_SETS.filter((set) => !shared.includes(set));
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

/** True for a budget line or saved fact that reads the take-home pay worked out from the salary. */
const readsTakeHome = (line: { linked?: unknown; linkKind?: unknown; link?: unknown }) =>
  line.linked === "take_home" || line.linkKind === "take_home" || line.link === "take_home";

/**
 * The pack with every part the person has not shared emptied: lists empty, figures that may be
 * null null, and figures the contract holds as numbers 0. The response's `notShared` says which
 * sets those are, and the Markdown (built from this same redacted pack) says "Not shared" in
 * their place, so a 0 is never read as a real figure. Fail closed:
 * - the baseline keeps a field only while the set holding it is on;
 * - the salary, and everything worked out from it (take-home pay in the budget, safe to spend,
 *   the salary tax, the student loan estimate and the Self Assessment estimate), goes unless
 *   "profile" is on, as the MCP tools null them.
 */
export function redactContextPack(
  pack: FlumpAiContextPack,
  shared: ReadonlyArray<AiDataSet>,
): AiContextPackDto {
  const on = (set: AiDataSet) => shared.includes(set);
  // Read through the contract's strict schema: a new object in the response's shape, so the
  // redaction below never changes the pack it was given, and a field the contract does not name
  // fails here instead of reaching an AI unredacted.
  const out = AiContextPackDto.parse(pack);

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
  // The student loan estimate reads the salary (profile), the plan (profile) and the balance
  // (accounts), and is shown with the debts.
  if (!(on("debt") && on("profile") && on("accounts"))) {
    const { studentLoanEvaluation: _left, ...debt } = out.debtSummary;
    out.debtSummary = debt;
  }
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
  } else if (!on("profile")) {
    // Safe to spend reads the take-home pay. Income and left over read it too when the budget
    // has a take-home line, which is then left out with any take-home offer.
    const bg = out.budgetSummary;
    const takeHomeIn =
      bg.entries.some(readsTakeHome) || (bg.entriesNotSet ?? []).some(readsTakeHome);
    out.budgetSummary = {
      ...bg,
      safeToSpend: null,
      ...(takeHomeIn && { monthlyIncome: null, monthlySurplus: null }),
      entries: bg.entries.filter((line) => !readsTakeHome(line)),
      entriesNotSet: (bg.entriesNotSet ?? []).filter((line) => !readsTakeHome(line)),
      savedFactsNotInBudget: (bg.savedFactsNotInBudget ?? []).filter(
        (fact) => !readsTakeHome(fact),
      ),
    };
  }
  if (!on("profile")) {
    out.taxSummary = { ...out.taxSummary, ukTaxCalculation: {} };
  }
  // The Self Assessment estimate reads the saved salary (the PAYE income it adds to).
  if (!(on("selfAssessment") && on("profile"))) {
    const { selfAssessmentLedgerSummary: _left, ...tax } = out.taxSummary;
    out.taxSummary = tax;
  }
  return out;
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
