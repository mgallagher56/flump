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
  selfAssessment: ["selfAssessment"],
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
 * The pack with every part the person has not shared emptied: lists empty, figures that may be
 * null null, and figures the contract holds as numbers 0. The response's `notShared` says which
 * sets those are, and the Markdown says "Not shared" in their place, so a 0 is never read as a
 * real figure. Fail closed: the baseline (salary, housing and every total) goes unless the
 * accounts, debt and profile sets are all on.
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
  if (!(on("accounts") && on("debt") && on("profile"))) {
    out.baseline = {};
  }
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
  }
  if (!on("debt")) {
    const { studentLoanEvaluation: _left, ...debt } = out.debtSummary;
    out.debtSummary = {
      ...debt,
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
  }
  if (!on("profile")) {
    out.taxSummary = { ...out.taxSummary, ukTaxCalculation: {} };
  }
  if (!on("selfAssessment")) {
    const { selfAssessmentLedgerSummary: _left, ...tax } = out.taxSummary;
    out.taxSummary = tax;
  }
  return out;
}
