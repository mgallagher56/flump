import { currencySymbol } from "@flump/format";
import { formatBreathingRoomFigure } from "./breathing-room-wording.js";
import { filterConsumerDebts, normalizeDebtItem } from "./debt-payoff.js";
import type {
  DebtItem,
  FinancialStage,
  FinancialStageEvaluation,
  HealthScoreComponent,
  HealthScoreResult,
} from "./types.js";
import { getLatestSupportedUkTaxYear, getUkTaxYearRules } from "./uk-tax-year.js";

// In its own module (E12 S10) so the mobile Budget entry reaches it without the debt payoff schedule.
export { calculateSafeToSpend } from "./safe-to-spend-allowance.js";

export interface HealthScoreInput {
  stage: FinancialStage;
  totalUnsecuredDebtGbp?: number;
  highInterestDebtGbp?: number; // Debt with APR > 10%
  totalMonthlyDebtPaymentGbp?: number;
  monthlyMinimumDebtPaymentGbp?: number;
  monthlyEssentialBillsGbp?: number;
  monthlyNetIncomeGbp?: number;
  emergencyFundGbp?: number;
  cashSavingsYieldApr?: number;
  annualIsaContributionGbp?: number;
  annualPensionContributionGbp?: number;
  adjustedNetIncomeGbp?: number;
}

/**
 * Calculates a stage-weighted Financial Health Score (0 - 100).
 */
export function calculateFinancialHealthScore(input: HealthScoreInput): HealthScoreResult {
  const stage = input.stage;
  const components: Array<HealthScoreComponent> = [];
  const observations: Array<string> = [];

  const netIncome = Math.max(0, input.monthlyNetIncomeGbp ?? 0);
  const essentialBills = Math.max(1, input.monthlyEssentialBillsGbp ?? 1);
  const totalDebt = Math.max(0, input.totalUnsecuredDebtGbp ?? 0);
  const highInterestDebt = Math.max(0, input.highInterestDebtGbp ?? totalDebt);
  const emergencyFund = Math.max(0, input.emergencyFundGbp ?? 0);
  const runwayMonths = essentialBills > 0 ? emergencyFund / essentialBills : 0;

  if (stage === "STAGE_1_DEBT_RECOVERY") {
    // 1. High-interest debt load (Weight 0.40)
    let debtScore = 100;
    if (highInterestDebt > 10_000) {
      debtScore = 20;
    } else if (highInterestDebt > 5000) {
      debtScore = 40;
    } else if (highInterestDebt > 1000) {
      debtScore = 65;
    } else if (highInterestDebt > 0) {
      debtScore = 80;
    }

    components.push({
      name: "Card, loan and overdraft debt",
      score: debtScore,
      weight: 0.4,
      comment:
        highInterestDebt > 0
          ? `${currencySymbol()}${Math.round(highInterestDebt).toLocaleString("en-GB")} of card, loan and overdraft debt.`
          : "No card, loan or overdraft debt.",
    });
    if (highInterestDebt > 0) {
      observations.push(
        `${currencySymbol()}${Math.round(highInterestDebt).toLocaleString("en-GB")} of card, loan and overdraft debt is recorded.`,
      );
    }

    // 2. Minimum Payment & Priority Bills Coverage (Weight 0.35)
    const totalOutflows = essentialBills + (input.monthlyMinimumDebtPaymentGbp ?? 0);
    const surplus = netIncome - totalOutflows;
    let cashFlowScore: number;
    if (surplus >= 300) {
      cashFlowScore = 95;
    } else if (surplus > 0) {
      cashFlowScore = 75;
    } else if (surplus === 0) {
      cashFlowScore = 50;
    } else {
      cashFlowScore = Math.max(10, 50 - Math.abs(surplus) / 10);
    }

    components.push({
      name: "Income after essential spending and minimum payments",
      score: Math.min(100, Math.round(cashFlowScore)),
      weight: 0.35,
      comment:
        surplus >= 0
          ? `${currencySymbol()}${Math.round(surplus).toLocaleString("en-GB")} a month left over after essential spending and minimum debt payments.`
          : `Short by ${currencySymbol()}${Math.abs(Math.round(surplus)).toLocaleString("en-GB")} a month after essential spending and minimum debt payments.`,
    });
    if (surplus < 0) {
      observations.push(
        `Essential spending and minimum debt payments are ${currencySymbol()}${Math.abs(Math.round(surplus)).toLocaleString("en-GB")} a month more than income.`,
      );
    }

    // 3. Starter Buffer (£1,000) (Weight 0.25)
    const starterScore = Math.min(100, Math.round((emergencyFund / 1000) * 100));
    components.push({
      name: "Cash savings",
      score: starterScore,
      weight: 0.25,
      comment: `Cash savings are ${currencySymbol()}${Math.round(emergencyFund).toLocaleString("en-GB")}.`,
    });
    if (emergencyFund < 1000) {
      observations.push(
        `Cash savings are ${currencySymbol()}${Math.round(emergencyFund).toLocaleString("en-GB")}.`,
      );
    }
  } else if (stage === "STAGE_2_BUFFER_BUILD") {
    // 1. Emergency Runway (Weight 0.50) - Target 3-6 months
    let runwayScore: number;
    if (runwayMonths >= 6) {
      runwayScore = 100;
    } else if (runwayMonths >= 3) {
      runwayScore = 80 + ((runwayMonths - 3) / 3) * 20;
    } else {
      runwayScore = (runwayMonths / 3) * 80;
    }

    components.push({
      name: "Breathing room",
      score: Math.min(100, Math.round(runwayScore)),
      weight: 0.5,
      comment: `Cash covers ${formatBreathingRoomFigure(runwayMonths)} of essential spending.`,
    });
    if (runwayMonths < 3) {
      observations.push(
        `Cash covers ${formatBreathingRoomFigure(runwayMonths)} of essential spending.`,
      );
    }

    // 2. Cash Savings Yield Optimization (Weight 0.25)
    const yieldApr = input.cashSavingsYieldApr ?? 3.5;
    let yieldScore: number;
    if (yieldApr >= 4.5) {
      yieldScore = 100;
    } else if (yieldApr >= 3.5) {
      yieldScore = 75;
    } else {
      yieldScore = 40;
    }

    components.push({
      name: "Savings rate",
      score: yieldScore,
      weight: 0.25,
      comment: `Savings rate used: ${yieldApr.toFixed(1)}% AER (3.5% is assumed when no rate is saved).`,
    });
    if (yieldApr < 4.0) {
      observations.push(
        `Savings rate used: ${yieldApr.toFixed(1)}% AER (3.5% is assumed when no rate is saved).`,
      );
    }

    // 3. Debt-Free Maintenance (Weight 0.25)
    const debtFreeScore = totalDebt === 0 ? 100 : Math.max(0, 100 - (totalDebt / 500) * 20);
    components.push({
      name: "Card, loan and overdraft debt",
      score: Math.round(debtFreeScore),
      weight: 0.25,
      comment:
        totalDebt === 0
          ? "No card, loan or overdraft debt."
          : `${currencySymbol()}${Math.round(totalDebt).toLocaleString("en-GB")} of card, loan and overdraft debt.`,
    });
  } else {
    // STAGE_3_WEALTH_OPTIMIZE
    // 1. ISA & SIPP Allowance Utilization (Weight 0.40)
    const isaUsed = input.annualIsaContributionGbp ?? 0;
    const pensionUsed = input.annualPensionContributionGbp ?? 0;
    const isaRatio = Math.min(1, isaUsed / 20_000);
    const pensionRatio = Math.min(1, pensionUsed / 60_000);
    const allowanceScore = Math.round((isaRatio * 0.5 + pensionRatio * 0.5) * 100);

    components.push({
      name: "ISA and pension allowances used",
      score: allowanceScore,
      weight: 0.4,
      comment: `ISA allowance used: ${currencySymbol()}${Math.round(isaUsed).toLocaleString("en-GB")} of £20,000. Pension annual allowance used: ${currencySymbol()}${Math.round(pensionUsed).toLocaleString("en-GB")} of £60,000.`,
    });
    if (isaRatio < 0.5) {
      observations.push(
        `${currencySymbol()}${Math.round(Math.max(0, 20_000 - isaUsed)).toLocaleString("en-GB")} of this tax year's ISA allowance is unused (resets 6 April).`,
      );
    }

    // 2. £100k 60% Tax Trap Mitigation (Weight 0.35)
    const adjIncome = input.adjustedNetIncomeGbp ?? 0;
    // The taper band comes from the latest year's rules, the year the wording below names.
    const latestRules = getUkTaxYearRules(getLatestSupportedUkTaxYear());
    const taperStart = latestRules.ewni.personalAllowanceTaperStart;
    const taperEnd = latestRules.taperEnd;
    let taxTrapScore = 100;
    if (adjIncome > taperStart && adjIncome <= taperEnd) {
      taxTrapScore = 40;
      observations.push(
        `Adjusted net income is ${currencySymbol()}${Math.round(adjIncome).toLocaleString("en-GB")}, in the £100,000 to £125,140 band where the Personal Allowance reduces.`,
      );
    } else if (adjIncome > taperEnd) {
      taxTrapScore = 70;
    }

    components.push({
      name: "Income and the £100,000 to £125,140 band",
      score: taxTrapScore,
      weight: 0.35,
      comment:
        adjIncome > taperStart && adjIncome <= taperEnd
          ? "Estimate: income is in the £100,000 to £125,140 band."
          : "Estimate: income is outside the £100,000 to £125,140 band.",
    });

    // 3. Emergency Runway & Liquidity (Weight 0.25)
    const runwayScore = Math.min(100, Math.round((runwayMonths / 6) * 100));
    components.push({
      name: "Breathing room",
      score: runwayScore,
      weight: 0.25,
      comment: `Cash covers ${formatBreathingRoomFigure(runwayMonths)} of essential spending.`,
    });
  }

  // Calculate weighted overall score
  const overallScore = Math.round(components.reduce((sum, c) => sum + c.score * c.weight, 0));

  let grade: HealthScoreResult["grade"] = "CRITICAL";
  if (overallScore >= 85) {
    grade = "EXCELLENT";
  } else if (overallScore >= 70) {
    grade = "GOOD";
  } else if (overallScore >= 50) {
    grade = "NEEDS_ATTENTION";
  }

  return {
    overallScore,
    stage,
    grade,
    components,
    observations: observations.slice(0, 3),
    /** @deprecated Always empty; use `observations`. Removed after E15 migrates its consumers. */
    topRecommendations: [],
  };
}

/**
 * A debt is high interest when its APR is at least 6.5% or it is an overdraft or credit card.
 */
export function isHighInterestDebt(d: DebtItem): boolean {
  const n = normalizeDebtItem(d);
  return n.interestRateApr >= 6.5 || n.debtType === "overdraft" || n.debtType === "credit_card";
}

/**
 * Adaptive Financial Lifecycle Stage Evaluator.
 */
export function evaluateFinancialStage(params: {
  debts: Array<DebtItem>;
  monthlySurplus: number;
  liquidSavings: number;
  monthlyEssentialExpenses: number;
}): FinancialStageEvaluation {
  const { debts, monthlySurplus, liquidSavings, monthlyEssentialExpenses } = params;
  const normalizedDebts = debts.map((d) => normalizeDebtItem(d));
  const commercial = filterConsumerDebts(normalizedDebts).consumerDebts;

  const totalUnsecuredDebt = commercial.reduce((sum, d) => sum + d.balanceGbp, 0);
  const highInterestDebt = commercial
    .filter((d) => isHighInterestDebt(d))
    .reduce((sum, d) => sum + d.balanceGbp, 0);

  // The stage reads the unrounded ratio, so 2.95 months is under 3 (D9, 27 November 2026); the
  // figure returned stays at one decimal place.
  const runwayRatio = monthlyEssentialExpenses > 0 ? liquidSavings / monthlyEssentialExpenses : 0;
  const emergencyRunwayMonths = Math.round(runwayRatio * 10) / 10;

  const starterBufferMet = liquidSavings >= 1000;

  // Stage 1: Stabilize & Clear
  if (highInterestDebt > 50 || monthlySurplus < 0) {
    return {
      stage: "stabilize",
      canonicalStage: "STAGE_1_DEBT_RECOVERY",
      totalUnsecuredDebt: Math.round(totalUnsecuredDebt),
      highInterestDebt: Math.round(highInterestDebt),
      monthlySurplus: Math.round(monthlySurplus),
      emergencyRunwayMonths,
      starterBufferMet,
      primaryHeroMetric: "unsecured_debt",
      headline: "Debts recorded, or spending above income",
      subline:
        "Debt on a card or overdraft, or at 6.5% APR or more, is recorded, or monthly spending is more than income.",
    };
  }

  // Stage 2: Buffer & Protect
  if (runwayRatio < 3) {
    return {
      stage: "buffer",
      canonicalStage: "STAGE_2_BUFFER_BUILD",
      totalUnsecuredDebt: Math.round(totalUnsecuredDebt),
      highInterestDebt: 0,
      monthlySurplus: Math.round(monthlySurplus),
      emergencyRunwayMonths,
      starterBufferMet,
      primaryHeroMetric: "emergency_runway",
      headline: "Breathing room",
      subline: "Cash covers less than 3 months of essential spending.",
    };
  }

  // Stage 3: Build & Optimize
  return {
    stage: "optimize",
    canonicalStage: "STAGE_3_WEALTH_OPTIMIZE",
    totalUnsecuredDebt: Math.round(totalUnsecuredDebt),
    highInterestDebt: 0,
    monthlySurplus: Math.round(monthlySurplus),
    emergencyRunwayMonths,
    starterBufferMet,
    primaryHeroMetric: "net_worth",
    headline: "Breathing room",
    subline:
      "No card or overdraft debt, none at 6.5% APR or more, income covers spending, and cash covers at least 3 months of essential spending.",
  };
}
