export type FinancialStage =
  | "STAGE_1_DEBT_RECOVERY"
  | "STAGE_2_BUFFER_BUILD"
  | "STAGE_3_WEALTH_OPTIMIZE";

export type ActiveModule =
  | "accounts"
  | "debt"
  | "budget"
  | "pension"
  | "mortgage"
  | "forecast"
  | "tax";

/**
 * UK tax years the engine supports (2020/21 to 2027/28). Any other year is
 * rejected with UnsupportedUkTaxYearError (see uk-tax-year.ts).
 */
export const SUPPORTED_UK_TAX_YEARS = [
  "2020/21",
  "2021/22",
  "2022/23",
  "2023/24",
  "2024/25",
  "2025/26",
  "2026/27",
  "2027/28",
] as const;

export type UkTaxYear = (typeof SUPPORTED_UK_TAX_YEARS)[number];

/**
 * Supported years that are provisional: some figures are announced, not yet law, and the UI says
 * so. 2027/28 has the separate property and savings rates at the announced 24/44/49 of Finance
 * Bill 2026-27 (Finance Act 2026 s.5 and s.7 enact 22/42/47), and no Scottish rates yet.
 */
export const PROVISIONAL_UK_TAX_YEARS = ["2027/28"] as const satisfies ReadonlyArray<UkTaxYear>;

export type UkProvisionalTaxYear = (typeof PROVISIONAL_UK_TAX_YEARS)[number];

/** A year with rate tables. Every provisional year is also supported. */
export type UkRatesYear = UkTaxYear;

/**
 * A feature whose tax vectors are signed off on their own (DECISIONS round 4 addendum D1): `core`
 * is the original catalogue, the rest group the E25 what-if catalogue.
 */
export type UkTaxFeature = "core" | "hicbc" | "whatIf" | "scheduled";

/**
 * The raw sign-off facts of one tax year, as `tax-signoff-table.generated.ts` holds them (Fable
 * decider, 4 Dec 2026). No provisional rule is applied here: each flag says only whether that year's
 * vectors are all validly signed, with at least one vector.
 */
export type TaxSignoffRow = {
  /** Each feature's own vectors. */
  features: Record<UkTaxFeature, boolean>;
  /** The core and Self Assessment vectors together, which decide the year's status. */
  coreAndSelfAssessment: boolean;
  /** Every vector for the year: core, Self Assessment and all what-if ones. */
  everyVector: boolean;
};

/** Every year's raw sign-off facts, keyed by tax year ("2026/27"). */
export type TaxSignoffTable = Readonly<Record<string, TaxSignoffRow>>;

export type UkTaxRegion = "ENGLAND_NI_WALES" | "SCOTLAND";

export type UkEmploymentStatus = "PAYE" | "SELF_EMPLOYED" | "MIXED" | "OTHER";

export type UkStudentLoanPlan = "NONE" | "PLAN_1" | "PLAN_2" | "PLAN_4" | "PLAN_5" | "POSTGRAD";

/** Where the person lives. Absent means not answered, never renting. */
export type HousingStatus = "RENTING" | "MORTGAGE" | "OWN_OUTRIGHT" | "LIVING_WITH_FAMILY";

export interface FinancialBaseline {
  userId: string;
  age?: number;
  taxYear: UkTaxYear;
  ukRegion: UkTaxRegion;
  /**
   * True when the user has not told us their region, so `ukRegion` is the labelled
   * England, Wales and NI assumption (E23 D-4). Absent is treated as assumed.
   */
  ukRegionAssumed?: boolean;
  employmentStatus: UkEmploymentStatus;
  annualGrossSalary: number;
  monthlyTakeHomeOverride?: number;
  annualBonusOrSideIncome: number;
  housingStatus?: HousingStatus;
  monthlyHousingCost?: number;
  propertyValue?: number;
  mortgageBalance?: number;
  monthlyOtherOutgoings?: number;
  totalCashSavings?: number;
  totalPensionPot?: number;
  totalUnsecuredDebt?: number;
  pensionContributionPct: number;
  employerPensionMatchPct: number;
  isSalarySacrifice: boolean;
  studentLoanPlan: UkStudentLoanPlan;
  propertyOwnershipSharePct: number; // e.g., 50 or 100 for BTL splitting
  financialStage: FinancialStage;
  enabledModules: Array<ActiveModule>;
}

export interface OnboardingSeedPayload {
  mode?: "DEBT" | "WEALTH";
  age?: number;
  annualIncome?: number;
  annualGrossSalary?: number;
  monthlyTakeHomeOverride?: number;
  pensionContributionPct?: number;
  isSalarySacrifice?: boolean;
  salarySacrifice?: boolean;
  housingStatus?: HousingStatus;
  monthlyHousingCost?: number;
  propertyValue?: number;
  mortgageBalance?: number;
  monthlyOtherOutgoings?: number;
  totalCashSavings?: number;
  totalPensionPot?: number;
  totalUnsecuredDebt?: number;
  averageDebtApr?: number;
  monthlyDebtRepaymentBudget?: number;
  initialCashSavings?: number;
  initialInvestments?: number;
  monthlyContribution?: number;
  monthlySavingsSurplus?: number;
  studentLoanPlan?: UkStudentLoanPlan;
  isSelfEmployed?: boolean;
  inferredStage?: FinancialStage;
  inferredModules: Array<ActiveModule | "savings">;
  timestamp: number;
}

// ---------------------------------------------------------------------------
// Debt Engine Types
// ---------------------------------------------------------------------------

export type DebtType =
  | "credit_card"
  | "overdraft"
  | "loan"
  | "loan_personal"
  | "car_finance"
  | "bnpl"
  | "student_loan"
  | "other";

export interface DebtItem {
  id: string;
  name: string;
  balanceGbp?: number;
  interestRateApr?: number;
  minimumPaymentGbp?: number;
  debtType?: DebtType;
  promoAprExpiryDate?: string; // ISO date 'YYYY-MM-DD'
  revertApr?: number;
  creditLimitGbp?: number;
  // Compatibility aliases for @repo/common and existing UI callers
  balance?: number;
  apr?: number;
  minimumPayment?: number;
  /** False when the APR is not stored (apr is then 0). Treated as known when undefined. */
  aprKnown?: boolean;
  /** True when minimumPayment is an estimate rather than a stored figure. */
  minimumPaymentEstimated?: boolean;
  type?: DebtType;
  promotionalExpiryMonths?: number;
  balloonPayment?: { amount: number; dueMonths: number };
  studentLoanPlan?: "plan1" | "plan2" | "plan4" | "plan5" | "postgrad" | UkStudentLoanPlan;
}

export interface NormalizedDebtItem extends DebtItem {
  balanceGbp: number;
  interestRateApr: number;
  minimumPaymentGbp: number;
  balance: number;
  apr: number;
  minimumPayment: number;
}

export type DebtPayoffStrategy = "AVALANCHE" | "SNOWBALL";

export interface PayoffScheduleMonth {
  month: number;
  debtBalances: Record<string, number>;
  totalBalance: number;
  totalInterestPaidThisMonth: number;
  cumulativeInterest: number;
  paymentsMade: Record<string, number>;
}

/**
 * Why a payoff schedule has no debt-free date, read from its last month: the interest added is at
 * least the payments, or the balance is coming down but some is still owed at the month cap.
 */
export type DebtUnachievableReason = "BALANCE_GROWING" | "MAX_MONTHS_REACHED";

export interface PayoffResult {
  months: number;
  debtFreeDate: string;
  /** Added by C-13: false when the debts are never cleared within the simulation cap. */
  payoffAchievable?: boolean;
  unachievableReason?: DebtUnachievableReason;
  totalInterest: number;
  totalPaid: number;
  quickWinDebtName?: string;
  quickWinMonths?: number;
  /** As `DebtPayoffResult.promoRevertAssumed`; optional for results built outside the engine. */
  promoRevertAssumed?: Array<PromoRevertAssumption>;
  monthlySchedule: Array<PayoffScheduleMonth>;
}

export interface AvalancheVsSnowballComparison {
  avalanche: PayoffResult;
  snowball: PayoffResult;
  minimumOnly: PayoffResult;
  interestSavedAvalancheVsMin: number;
  monthsShavedAvalancheVsMin: number;
  interestSavedAvalancheVsSnowball: number;
  snowballFirstWinDescription: string;
}

export interface ZeroPercentCliffResult {
  requiredMonthlyPayment: number;
  balanceRemainingIfMinimum: number;
  penaltyInterestFirstYearIfUnpaid: number;
  daysRemaining: number;
  alertRequired: boolean;
}

export interface OverdraftCostResult {
  annualPoundCost: number;
  monthlyPoundCost: number;
  effectiveApr: number;
}

export interface CarFinanceBalloonResult {
  balloonAmount: number;
  dueMonths: number;
  monthlySinkingFundNeeded: number;
  totalCostOfFinance: number;
}

export interface StudentLoanEvaluationResult {
  plan: "plan1" | "plan2" | "plan4" | "plan5" | "postgrad";
  annualRepayment: number;
  monthlyRepayment: number;
  threshold: number;
  rate: number;
  /** The yearly interest the outcome assumes, percent, to one decimal place. */
  interestPercent: number;
  writeOffYears: number;
  willLikelyRepayBeforeWriteOff: boolean;
  projectedOutcome: "repaid_before_write_off" | "written_off_first";
  /**
   * True when the year collects nothing on the plan (Plan 5 before 2026/27, from the rules'
   * `noRepaymentDue`). The repayment is 0, `reasoning` says no repayments were due, and the
   * threshold and rate are not working anyone paid.
   */
  noRepaymentDue: boolean;
  reasoning: string;
}

export interface DebtToWealthBridgePoint {
  month: number;
  yearNumber: number;
  debtRemaining: number;
  wealthAccumulated: number;
  isPostDebtFree: boolean;
}

export interface SafeToSpendResult {
  weeklyAllowance: number;
  dailyAllowance: number;
  monthlyDiscretionary: number;
  fixedCommitments: number;
}

export type FinancialLifecycleStage = "stabilize" | "buffer" | "optimize";

export interface FinancialStageEvaluation {
  stage: FinancialLifecycleStage;
  canonicalStage: FinancialStage;
  totalUnsecuredDebt: number;
  highInterestDebt: number;
  monthlySurplus: number;
  emergencyRunwayMonths: number;
  starterBufferMet: boolean;
  primaryHeroMetric: "unsecured_debt" | "emergency_runway" | "net_worth";
  headline: string;
  subline: string;
}

/** One debt in one month. The money paid is principalPaidGbp + interestChargedGbp. */
export interface DebtScheduleMonthPayment {
  debtId: string;
  debtName: string;
  /** Balance at the start of the month, before the month's interest. */
  startingBalanceGbp: number;
  /** Interest added to the debt this month. */
  interestChargedGbp: number;
  /** Money paid less the month's interest: startingBalanceGbp - principalPaidGbp = endingBalanceGbp. Negative when the payment does not cover the interest. */
  principalPaidGbp: number;
  endingBalanceGbp: number;
  isPaidOff: boolean;
}

export interface DebtScheduleMonth {
  monthIndex: number; // 1-indexed
  calendarDate: string; // 'YYYY-MM'
  /** Money paid across all debts this month (minimums plus any extra). */
  totalPaymentsGbp: number;
  totalInterestGbp: number;
  /** totalPaymentsGbp - totalInterestGbp. */
  totalPrincipalGbp: number;
  remainingDebtGbp: number;
  payments: Array<DebtScheduleMonthPayment>;
}

/** A debt charged the assumed rate after its 0% deal ended, as no revert APR is saved. */
export interface PromoRevertAssumption {
  debtId: string;
  aprPct: number;
}

export interface PromoCliffAlert {
  debtId: string;
  debtName: string;
  promoExpiryDate: string;
  projectedPayoffDate: string;
  projectedBalanceAtExpiryGbp: number;
  /** The rate after the deal: the saved revert APR, or `ASSUMED_PROMO_REVERT_APR_PCT`. */
  revertApr: number;
  /** True when no revert APR is saved, so `revertApr` is the assumed rate. */
  revertAprAssumed: boolean;
  requiredMonthlyToClearBeforeCliff: number;
  hasCliffRisk: boolean;
}

export interface CrossoverMonth {
  monthIndex: number; // 1 to 60 post-debt payoff
  calendarDate: string;
  monthlyContributionGbp: number;
  totalContributedGbp: number;
  projectedWealthGbp: number;
  interestEarnedGbp: number;
}

interface DebtPayoffFigures {
  strategy: DebtPayoffStrategy;
  totalStartingDebtGbp: number;
  totalInterestPaidGbp: number;
  monthsToPayoff: number;
  firstQuickWinDate?: string; // 'Month YYYY'
  firstQuickWinDebtName?: string;
  firstQuickWinMonth?: number;
  interestSavedVsMinimumGbp: number;
  promoCliffAlerts: Array<PromoCliffAlert>;
  /**
   * Debts whose 0% deal ended inside the schedule with no revert APR saved, so the assumed rate
   * (`ASSUMED_PROMO_REVERT_APR_PCT`) was charged. Empty when nothing was assumed.
   */
  promoRevertAssumed: Array<PromoRevertAssumption>;
  schedule: Array<DebtScheduleMonth>;
  crossoverProjection: Array<CrossoverMonth>;
  fiveYearPostDebtWealthGbp: number;
}

/** A schedule ends either with a 'Month YYYY' date or with the reason there is none. */
export type DebtPayoffOutcome =
  | { payoffAchievable: true; debtFreeDate: string; unachievableReason?: undefined }
  | { payoffAchievable: false; debtFreeDate: null; unachievableReason: DebtUnachievableReason };

export type DebtPayoffResult = DebtPayoffFigures & DebtPayoffOutcome;

// ---------------------------------------------------------------------------
// UK Tax & Allowances Types
// ---------------------------------------------------------------------------

export interface UkTaxCalculationInput {
  grossSalary: number;
  bonusOrSideIncome?: number;
  taxableSavingsInterestGbp?: number;
  netBtlProfitGbp?: number;
  pensionContributionPct?: number;
  isSalarySacrifice?: boolean;
  /**
   * How the employee pension is paid. Wins over `isSalarySacrifice` when set. "relief-at-source"
   * means `pensionContributionPct` of salary is the total going into the pension, including basic
   * rate relief (owner decision, 19 November 2026); the member pays 80% of it from take-home and the
   * whole amount widens the basic rate band.
   */
  pensionMethod?: "salary-sacrifice" | "net-pay" | "relief-at-source";
  /** True when `grossSalary` is self-employed profit: Class 4 National Insurance, not Class 1. */
  selfEmployed?: boolean;
  employerPensionMatchPct?: number;
  studentLoanPlan?: UkStudentLoanPlan;
  taxYear?: UkTaxYear;
  region?: UkTaxRegion;
  giftAidContributionsGbp?: number;
  includeEmployerNiRebate?: boolean;
}

export interface TaxTrapAnalysis {
  isInTaxTrap: boolean;
  isNearTaxTrap: boolean;
  grossIncome: number;
  adjustedNetIncome: number;
  personalAllowanceTaperGbp: number;
  effectivePersonalAllowanceGbp: number;
  excessOver100kGbp: number;
  excessAbove100k: number;
  marginalRatePct: number;
  effectiveMarginalRatePct: number;
  contributionRequiredToEscapeGbp: number;
  recommendedSacrifice: number;
  estimatedTaxSavedByEscapingGbp: number;
  estimatedTaxSaved: number;
  lostPersonalAllowance: number;
}

export interface UkAllowancesStatus {
  isaAllowanceGbp: number;
  isaAllowanceUsedGbp: number;
  isaAllowanceRemainingGbp: number;
  pensionAnnualAllowanceGbp: number;
  pensionAllowanceUsedGbp: number;
  pensionAllowanceRemainingGbp: number;
  personalSavingsAllowanceGbp: number;
  marginalIncomeTaxBand: "PERSONAL_ALLOWANCE" | "BASIC" | "HIGHER" | "ADDITIONAL";
  taxYearEndDate: string; // '5 April YYYY'
  daysRemainingInTaxYear: number;
}

export interface UkTaxCalculationResult {
  taxYear: UkTaxYear;
  grossIncomeGbp: number;
  adjustedNetIncomeGbp: number;
  taxableIncomeGbp: number;
  incomeTaxGbp: number;
  nationalInsuranceGbp: number;
  studentLoanDeductionGbp: number;
  employeePensionDeductionGbp: number;
  employerPensionContributionGbp: number;
  employerNiSavingsGbp?: number;
  giftAidContributionsGbp?: number;
  totalDeductionsGbp: number;
  netTakeHomePayAnnualGbp: number;
  netTakeHomePayMonthlyGbp: number;
  effectiveTaxRatePct: number;
  taxTrap: TaxTrapAnalysis;
  allowances: UkAllowancesStatus;
}

// ---------------------------------------------------------------------------
// Mortgage & Section 24 Types
// ---------------------------------------------------------------------------

export interface MortgageCalculationInput {
  propertyValueGbp: number;
  currentBalanceGbp: number;
  interestRateApr: number;
  remainingTermMonths: number;
  monthlyOverpaymentGbp?: number;
  mortgageFixExpiryDate?: string; // 'YYYY-MM-DD'
  afterTaxIsaExpectedReturnApr?: number; // e.g. 6.0
}

export interface LtvMilestone {
  targetLtvPct: number; // 85, 80, 75, 60
  targetBalanceGbp: number;
  lumpSumNeededGbp: number;
  requiredMonthlyOverpaymentBeforeFixGbp?: number;
  isAchieved: boolean;
}

export interface MortgageVsIsaResult {
  standardPayment: number;
  interestSaved: number;
  monthsShaved: number;
  yearsShaved: string;
  totalStandardInterest: number;
  totalInterestOverpay: number;
  isaAccumulatedValue: number;
  totalIsaContributed: number;
  isaGrowth: number;
  netWealthDelta: number;
}

export interface CompoundTrajectoryPoint {
  year: number;
  contributions: number;
  interest: number;
  total: number;
}

export interface CompoundTrajectoryResult {
  endBalance: number;
  totalContributions: number;
  totalInterest: number;
  points: Array<CompoundTrajectoryPoint>;
}

export interface MortgageAmortizationResult {
  monthlyPaymentGbp: number;
  totalInterestStandardGbp: number;
  totalInterestWithOverpaymentGbp: number;
  interestSavedGbp: number;
  monthsSaved: number;
  newTermMonths: number;
  payoffDate: string;
  currentLtvPct: number;
  targetLtvMilestones: Array<LtvMilestone>;
  overpayVsIsaComparison: {
    overpaymentTotalGbp: number;
    guaranteedMortgageInterestSavedGbp: number;
    projectedIsaWealthGbp: number;
    netBenefitOfIsaOverMortgageGbp: number;
  };
}

export interface Section24Input {
  grossRentalIncomeGbp: number;
  allowableExpensesGbp: number; // Maintenance, letting fees, etc. (excluding mortgage interest)
  mortgageInterestGbp: number;
  otherTaxableIncomeGbp: number; // PAYE salary, self-employment, etc.
  ownershipSharePct?: number; // default 100
  taxYear?: UkTaxYear;
  /** This owner's finance costs not relieved in earlier years (ITTOIA 2005 s.274AA(4)). */
  financeCostsBroughtForwardGbp?: number;
}

export interface Section24Result {
  ownershipSharePct: number;
  shareRentalIncomeGbp: number;
  shareAllowableExpensesGbp: number;
  shareMortgageInterestGbp: number;
  netRentalProfitBeforeFinanceCostsGbp: number;
  /** The profit taxed: rent less costs, or rent less the property allowance when that is lower. */
  taxableRentalProfitGbp: number;
  /** Property allowance used in place of the costs and the finance cost credit (0 if not). */
  propertyAllowanceUsedGbp: number;
  section24TaxCreditGbp: number; // 20% basic rate reducer
  /** Finance costs brought in from earlier years. */
  financeCostsBroughtForwardGbp: number;
  /** Finance costs not used this year, which carry forward to the next. */
  financeCostsCarriedForwardGbp: number;
  netRentalTaxLiabilityGbp: number;
  effectiveRentalTaxRatePct: number;
  balancingPayment31JanGbp: number;
  firstPaymentOnAccount31JanGbp: number;
  totalDue31JanGbp: number;
  secondPaymentOnAccount31JulyGbp: number;
  totalDue31JulyGbp: number;
  recommendedMonthlyTaxSetAsideGbp: number;
  // Compatibility aliases
  actualCashProfit: number;
  section24TaxableProfit: number;
  grossTaxOnProperty: number;
  financeCredit: number;
  finalTaxDue: number;
  effectiveTaxRate: number;
  netRentalIncomeAfterTax: number;
  isHigherRate: boolean;
}

// ---------------------------------------------------------------------------
// Forecast & Life Events Types
// ---------------------------------------------------------------------------

export type LifeEventType =
  | "BUY_HOME"
  | "HAVE_CHILD"
  | "REMORTGAGE_RATE_SHOCK"
  | "RETIRE_EARLY_BRIDGE";

export interface LifeEventScenario {
  id: string;
  type: LifeEventType;
  title: string;
  startYear: number; // e.g. 3 (years from now)
  durationYears?: number; // e.g. 5
  lumpSumCostGbp?: number; // e.g. deposit £40k
  ongoingMonthlyDeltaGbp: number; // e.g. +£800/mo child care or +£350 remortgage
}

export interface ForecastYearPoint {
  year: number;
  age: number;
  baselineNetWorthGbp: number;
  scenarioNetWorthGbp: number;
  isaBalanceGbp: number;
  pensionBalanceGbp: number;
  cashBalanceGbp: number;
  debtBalanceGbp: number;
  propertyEquityGbp: number;
}

export interface ForecastResult {
  startingNetWorthGbp: number;
  trajectory: Array<ForecastYearPoint>;
  tenYearNetWorthBaselineGbp: number;
  tenYearNetWorthScenarioGbp: number;
  thirtyYearNetWorthBaselineGbp: number;
  thirtyYearNetWorthScenarioGbp: number;
}

// ---------------------------------------------------------------------------
// Financial Health Score Types
// ---------------------------------------------------------------------------

export interface HealthScoreComponent {
  name: string;
  score: number; // 0 - 100
  weight: number; // 0 - 1
  comment: string;
}

export interface HealthScoreResult {
  overallScore: number; // 0 - 100
  stage: FinancialStage;
  grade: "CRITICAL" | "NEEDS_ATTENTION" | "GOOD" | "EXCELLENT";
  components: Array<HealthScoreComponent>;
  /** Neutral factual statements about the user's own figures (no actions). */
  observations: Array<string>;
  /** @deprecated Always empty. Use `observations`. */
  topRecommendations: Array<string>;
}

// ---------------------------------------------------------------------------
// Core User & Financial Account Entity Types
// ---------------------------------------------------------------------------

export interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
}

export interface Account {
  id: string;
  userId: string;
  name: string;
  type: "checking" | "savings" | "credit_card" | "investment" | "other";
  balance: number;
  currency: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  accountId: string;
  userId: string;
  amount: number; // positive = credit/income, negative = debit/spend
  description: string;
  category: string;
  timestamp: string;
}

export interface ApiError {
  message: string;
  statusCode: number;
}
