import type {
  ActiveModule,
  FinancialBaseline,
  FinancialStage,
  HousingStatus,
  OnboardingSeedPayload,
  UkEmploymentStatus,
  UkStudentLoanPlan,
} from "./types.js";
import { resolveUkTaxYear } from "./uk-tax-year.js";

export const DEFAULT_FINANCIAL_BASELINE: FinancialBaseline = {
  userId: "",
  age: 32,
  taxYear: "2025/26",
  ukRegion: "ENGLAND_NI_WALES",
  employmentStatus: "PAYE",
  annualGrossSalary: 45_000,
  monthlyTakeHomeOverride: undefined,
  annualBonusOrSideIncome: 0,
  // No housing status: an unanswered question is never presumed to be renting.
  monthlyHousingCost: 900,
  propertyValue: 0,
  mortgageBalance: 0,
  totalCashSavings: 5000,
  totalPensionPot: 15_000,
  totalUnsecuredDebt: 0,
  pensionContributionPct: 5,
  employerPensionMatchPct: 3,
  // Net pay unless the user chose salary sacrifice (never assumed).
  isSalarySacrifice: false,
  studentLoanPlan: "NONE",
  propertyOwnershipSharePct: 100,
  financialStage: "STAGE_2_BUFFER_BUILD",
  enabledModules: ["accounts", "budget", "pension", "forecast"],
};

export interface UserProfileData {
  id?: string;
  userId?: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  currency?: string;
  country?: string;
  age?: number | null;
  /** E23 D-3-B: stored instead of age. */
  birthYear?: number | null;
  /** E23 D06: the four UK nations; null means not set. */
  taxRegion?: "ENGLAND" | "WALES" | "SCOTLAND" | "NORTHERN_IRELAND" | null;
  /** E23 D07: [] means "no student loan"; null means not answered. */
  studentLoanPlans?: Array<string> | null;
  employmentType?: "employed" | "self-employed" | "other" | null;
  annualSalary?: number | null;
  monthlyTakeHome?: number | null;
  studentLoanPlan?: string | null;
  secondIncomeMonthly?: number | null;
  hasRentalIncome?: boolean;
  rentalIncomeMonthly?: number | null;
  housingStatus?: "renting" | "mortgage" | "own_outright" | "living_with_family" | null;
  monthlyHousingCost?: number | null;
  monthlyOtherOutgoings?: number | null;
  totalCashSavings?: number | null;
  totalPensionPot?: number | null;
  totalUnsecuredDebt?: number | null;
  hasMortgage?: boolean;
  mortgageType?: "repayment" | "interest-only";
  mortgageRenewalDate?: string | null;
  homeValue?: number | null;
  mortgageBalance?: number | null;
  propertyOwnershipShare?: number;
  /** null (or absent) when never answered: the columns have no default (owner decision 3). */
  pensionPercent?: number | null;
  pensionEmployerPercent?: number | null;
  isSalarySacrifice?: boolean | null;
  isSalarySacrificeEmployerNi?: boolean;
  setupChecklistCompletedSteps?: Array<string>;
  enabledPages?: Array<string>;
  dashboardWidgets?: Array<string>;
  dashboardWidgetOrder?: Array<string>;
  customBudgetCategories?: Array<string>;
  hasResetFinancialData?: boolean;
  onboardingCompleted?: boolean;
  /** Net worth choice: count Property values and Mortgage balances (default true). */
  netWorthCountsProperty?: boolean;
  /** Net worth choice: count student loans as a debt (default false, D-5-B). */
  netWorthCountsStudentLoan?: boolean;
  /** Net worth choice: count pension accounts as an asset (default false, owner 19 Dec 2026). */
  netWorthCountsPension?: boolean;
  /** Breathing room choice: accounts it does not draw on (null or absent: none left out). */
  breathingRoomExcludedAccountIds?: Array<string> | null;
  /** Breathing room choice: budget income lines that keep coming in (null or absent: none). */
  breathingRoomKeptIncomeIds?: Array<string> | null;
  createdAt?: string;
  updatedAt?: string;
}

export type AnySeedPayload = OnboardingSeedPayload | Record<string, any>;

/**
 * Normalizes string student loan plan to canonical UkStudentLoanPlan
 */
export function normalizeStudentLoanPlan(plan?: string | null): UkStudentLoanPlan {
  if (!plan) {
    return "NONE";
  }
  const p = plan.toUpperCase().replaceAll(/\s+/g, "_");
  if (p === "PLAN_1" || p === "PLAN1") {
    return "PLAN_1";
  }
  if (p === "PLAN_2" || p === "PLAN2") {
    return "PLAN_2";
  }
  if (p === "PLAN_4" || p === "PLAN4") {
    return "PLAN_4";
  }
  if (p === "PLAN_5" || p === "PLAN5") {
    return "PLAN_5";
  }
  if (p === "POSTGRAD" || p === "POSTGRADUATE") {
    return "POSTGRAD";
  }
  return "NONE";
}

/**
 * The engine applies one plan. A postgraduate loan repays alongside an undergraduate plan, so
 * the undergraduate plan wins until the engine sums concurrent plans (E23 D07 follow-up).
 */
export function pickEnginePlan(plans: Array<string>): string | null {
  return plans.find((plan) => normalizeStudentLoanPlan(plan) !== "POSTGRAD") ?? plans[0] ?? null;
}

/**
 * Normalizes string employment type to canonical UkEmploymentStatus
 */
export function normalizeEmploymentStatus(
  status?: string | null,
  isSelfEmployed?: boolean,
): UkEmploymentStatus {
  if (isSelfEmployed) {
    return "SELF_EMPLOYED";
  }
  if (!status) {
    return "PAYE";
  }
  const s = status.toLowerCase();
  if (s === "self-employed" || s === "self_employed") {
    return "SELF_EMPLOYED";
  }
  if (s === "employed" || s === "paye") {
    return "PAYE";
  }
  if (s === "director") {
    return "OTHER";
  }
  return "OTHER";
}

/**
 * Normalizes housing status to canonical HousingStatus. Unanswered (or unrecognised) stays
 * undefined, never renting; only a saved mortgage balance implies a mortgage.
 */
export function normalizeHousingStatus(
  status?: string | null,
  mortgageBalance = 0,
): HousingStatus | undefined {
  const s = status ? status.toUpperCase() : "";
  if (s === "RENTING") {
    return "RENTING";
  }
  if (s === "MORTGAGE") {
    return "MORTGAGE";
  }
  if (s === "OWN_OUTRIGHT" || s === "OWNOUTRIGHT" || s === "OWNED") {
    return "OWN_OUTRIGHT";
  }
  if (s === "LIVING_WITH_FAMILY") {
    return "LIVING_WITH_FAMILY";
  }
  return mortgageBalance > 0 ? "MORTGAGE" : undefined;
}

/**
 * True unless the person said they rent or pay a mortgage. An unsaved housing cost is then £0:
 * no rent is presumed for someone who owns outright, lives with family or has not answered.
 */
const noRentOrMortgage = (status: HousingStatus | undefined) =>
  status !== "RENTING" && status !== "MORTGAGE";

/**
 * Converts a UserProfile (or partial UserProfileData) into a FinancialBaseline.
 */
export function userProfileToFinancialBaseline(
  profile: Partial<UserProfileData>,
  fallbackUserId = "",
): FinancialBaseline {
  const mortgageBalance = Number(profile.mortgageBalance ?? 0);
  const housingStatus = normalizeHousingStatus(profile.housingStatus, mortgageBalance);
  const annualGrossSalary =
    profile.annualSalary !== null && profile.annualSalary !== undefined
      ? Number(profile.annualSalary)
      : DEFAULT_FINANCIAL_BASELINE.annualGrossSalary;
  const totalUnsecuredDebt =
    profile.totalUnsecuredDebt !== null && profile.totalUnsecuredDebt !== undefined
      ? Number(profile.totalUnsecuredDebt)
      : 0;

  // Determine stage
  let financialStage: FinancialStage;
  if (totalUnsecuredDebt > 0) {
    financialStage = "STAGE_1_DEBT_RECOVERY";
  } else if (annualGrossSalary >= 100_000) {
    financialStage = "STAGE_3_WEALTH_OPTIMIZE";
  } else {
    financialStage = "STAGE_2_BUFFER_BUILD";
  }

  // Map enabled pages to enabled modules
  const rawPages = Array.isArray(profile.enabledPages)
    ? profile.enabledPages
    : DEFAULT_FINANCIAL_BASELINE.enabledModules;
  const enabledModules: Array<ActiveModule> = Array.from(
    new Set(
      rawPages
        .map((p) => (p === "savings" ? "accounts" : p))
        .filter((p): p is ActiveModule =>
          ["accounts", "debt", "budget", "pension", "mortgage", "forecast", "tax"].includes(p),
        ),
    ),
  );

  return {
    ...DEFAULT_FINANCIAL_BASELINE,
    // The tax year that applies today (AI-3, SA-8), never the default's fixed year.
    taxYear: resolveUkTaxYear(),
    userId: profile.userId ?? profile.id ?? fallbackUserId,
    ukRegion: profile.taxRegion === "SCOTLAND" ? "SCOTLAND" : "ENGLAND_NI_WALES",
    ukRegionAssumed: !profile.taxRegion,
    age:
      profile.birthYear !== null && profile.birthYear !== undefined
        ? new Date().getFullYear() - Number(profile.birthYear)
        : profile.age !== null && profile.age !== undefined
          ? Number(profile.age)
          : DEFAULT_FINANCIAL_BASELINE.age,
    employmentStatus: normalizeEmploymentStatus(profile.employmentType),
    annualGrossSalary,
    monthlyTakeHomeOverride:
      profile.monthlyTakeHome !== null && profile.monthlyTakeHome !== undefined
        ? Number(profile.monthlyTakeHome)
        : undefined,
    annualBonusOrSideIncome:
      Number(profile.secondIncomeMonthly ?? 0) * 12 + Number(profile.rentalIncomeMonthly ?? 0) * 12,
    housingStatus,
    monthlyHousingCost:
      profile.monthlyHousingCost !== null && profile.monthlyHousingCost !== undefined
        ? Number(profile.monthlyHousingCost)
        : noRentOrMortgage(housingStatus)
          ? 0
          : DEFAULT_FINANCIAL_BASELINE.monthlyHousingCost,
    propertyValue:
      profile.homeValue !== null && profile.homeValue !== undefined ? Number(profile.homeValue) : 0,
    mortgageBalance,
    // Other outgoings are not read from the profile (system audit leftovers, item 4): onboarding
    // saved them twice, once here and once as the budget line the figures read, so this copy went
    // stale as soon as the budget changed. The budget is their one home; the context pack carries
    // it as budgetSummary.
    totalCashSavings:
      profile.totalCashSavings !== null && profile.totalCashSavings !== undefined
        ? Number(profile.totalCashSavings)
        : DEFAULT_FINANCIAL_BASELINE.totalCashSavings,
    totalPensionPot:
      profile.totalPensionPot !== null && profile.totalPensionPot !== undefined
        ? Number(profile.totalPensionPot)
        : DEFAULT_FINANCIAL_BASELINE.totalPensionPot,
    totalUnsecuredDebt,
    pensionContributionPct:
      profile.pensionPercent !== null && profile.pensionPercent !== undefined
        ? Number(profile.pensionPercent)
        : DEFAULT_FINANCIAL_BASELINE.pensionContributionPct,
    employerPensionMatchPct:
      profile.pensionEmployerPercent !== null && profile.pensionEmployerPercent !== undefined
        ? Number(profile.pensionEmployerPercent)
        : DEFAULT_FINANCIAL_BASELINE.employerPensionMatchPct,
    isSalarySacrifice: profile.isSalarySacrifice ?? DEFAULT_FINANCIAL_BASELINE.isSalarySacrifice,
    studentLoanPlan: normalizeStudentLoanPlan(
      Array.isArray(profile.studentLoanPlans)
        ? pickEnginePlan(profile.studentLoanPlans)
        : profile.studentLoanPlan,
    ),
    propertyOwnershipSharePct:
      profile.propertyOwnershipShare !== null && profile.propertyOwnershipShare !== undefined
        ? Number(profile.propertyOwnershipShare)
        : DEFAULT_FINANCIAL_BASELINE.propertyOwnershipSharePct,
    financialStage,
    enabledModules:
      enabledModules.length > 0 ? enabledModules : DEFAULT_FINANCIAL_BASELINE.enabledModules,
  };
}

const isSaved = (value: unknown) => value !== null && value !== undefined;

/** Baseline figures that hold a stand-in 0 when the person never saved them (AI-1). */
export type UnsavedBaselineField =
  | "annualGrossSalary"
  | "pensionContributionPct"
  | "employerPensionMatchPct"
  /** How the pension is paid (salary sacrifice or not); a stand-in false when never answered. */
  | "isSalarySacrifice";

/**
 * A baseline from saved facts, with the list of figures that are a stand-in 0 rather than a saved
 * value. Consumers that pass figures on as fact (the AI context pack) leave those out.
 */
export type SavedFinancialBaseline = FinancialBaseline & {
  notSet?: Array<UnsavedBaselineField>;
};

/**
 * The baseline from saved facts only (SA-2, AI-1, AI-2), for the backend, MCP and the AI context
 * pack, which pass it on as fact. userProfileToFinancialBaseline fills an unsaved figure with a
 * display default (a 45,000 salary, age 32, 5% and 3% pension, 5,000 cash, a 15,000 pension pot,
 * 1,100 outgoings, 900 rent). This clears each of those, as the web baseline clears the salary
 * (apps/web profileToBaseline):
 * - salary 0, the baseline's "no salary known", so tools report it as not set;
 * - pension rates 0, so no contribution is assumed;
 * - age, cash, pension pot, outgoings and an unknown rent or mortgage cost left out.
 * `notSet` names the stand-in zeros (salary and pension rates), so the pack can leave them out.
 */
export function userProfileToSavedBaseline(
  profile: Partial<UserProfileData>,
  fallbackUserId = "",
): SavedFinancialBaseline {
  const baseline = userProfileToFinancialBaseline(profile, fallbackUserId);
  const salary = Number(profile.annualSalary);
  const salarySaved = isSaved(profile.annualSalary) && Number.isFinite(salary) && salary > 0;
  const pensionSaved = isSaved(profile.pensionPercent);
  const employerSaved = isSaved(profile.pensionEmployerPercent);
  const methodSaved = typeof profile.isSalarySacrifice === "boolean";
  const notSet: Array<UnsavedBaselineField> = [];
  if (!salarySaved) {
    notSet.push("annualGrossSalary");
  }
  if (!pensionSaved) {
    notSet.push("pensionContributionPct");
  }
  if (!employerSaved) {
    notSet.push("employerPensionMatchPct");
  }
  if (!methodSaved) {
    notSet.push("isSalarySacrifice");
  }
  return {
    ...baseline,
    annualGrossSalary: salarySaved ? salary : 0,
    age: isSaved(profile.birthYear) || isSaved(profile.age) ? baseline.age : undefined,
    pensionContributionPct: pensionSaved ? baseline.pensionContributionPct : 0,
    employerPensionMatchPct: employerSaved ? baseline.employerPensionMatchPct : 0,
    isSalarySacrifice: methodSaved ? baseline.isSalarySacrifice : false,
    ...(notSet.length > 0 ? { notSet } : {}),
    totalCashSavings: isSaved(profile.totalCashSavings) ? baseline.totalCashSavings : undefined,
    totalPensionPot: isSaved(profile.totalPensionPot) ? baseline.totalPensionPot : undefined,
    monthlyHousingCost:
      isSaved(profile.monthlyHousingCost) || noRentOrMortgage(baseline.housingStatus)
        ? baseline.monthlyHousingCost
        : undefined,
  };
}

/**
 * Converts a FinancialBaseline into partial UserProfileData suitable for PATCH /user-profile.
 */
export function financialBaselineToUserProfileUpdate(
  baseline: FinancialBaseline,
): Partial<UserProfileData> {
  const mortgageBalance = Number(baseline.mortgageBalance ?? 0);
  const employmentType =
    baseline.employmentStatus === "SELF_EMPLOYED"
      ? "self-employed"
      : baseline.employmentStatus === "PAYE"
        ? "employed"
        : "other";

  const HOUSING: Record<HousingStatus, NonNullable<UserProfileData["housingStatus"]>> = {
    RENTING: "renting",
    MORTGAGE: "mortgage",
    OWN_OUTRIGHT: "own_outright",
    LIVING_WITH_FAMILY: "living_with_family",
  };
  // Not answered stays null: never written back as renting.
  const housingStatus = baseline.housingStatus ? HOUSING[baseline.housingStatus] : null;

  return {
    age: baseline.age ?? null,
    annualSalary: baseline.annualGrossSalary,
    monthlyTakeHome: baseline.monthlyTakeHomeOverride ?? null,
    employmentType,
    housingStatus,
    monthlyHousingCost: baseline.monthlyHousingCost,
    homeValue: baseline.propertyValue,
    mortgageBalance,
    hasMortgage: mortgageBalance > 0 || baseline.housingStatus === "MORTGAGE",
    monthlyOtherOutgoings: baseline.monthlyOtherOutgoings,
    totalCashSavings: baseline.totalCashSavings,
    totalPensionPot: baseline.totalPensionPot,
    totalUnsecuredDebt: baseline.totalUnsecuredDebt,
    pensionPercent: baseline.pensionContributionPct,
    pensionEmployerPercent: baseline.employerPensionMatchPct,
    isSalarySacrifice: baseline.isSalarySacrifice,
    propertyOwnershipShare: baseline.propertyOwnershipSharePct,
    studentLoanPlan: baseline.studentLoanPlan,
    enabledPages: baseline.enabledModules,
  };
}

const isActiveModule = (m: string): m is ActiveModule =>
  ["accounts", "debt", "budget", "pension", "mortgage", "forecast", "tax"].includes(m);

/**
 * Hydrates a FinancialBaseline from an OnboardingSeedPayload.
 */
export function hydrateBaselineFromSeed(seed: AnySeedPayload, userId = ""): FinancialBaseline {
  const seedAny = seed as Record<string, any>;
  const annualGrossSalary =
    seedAny.annualGrossSalary ??
    seedAny.annualIncome ??
    (seedAny.mode === "WEALTH" ? 65_000 : 38_000);
  const pensionContributionPct = seedAny.pensionContributionPct ?? 5;
  const isSalarySacrifice = seedAny.isSalarySacrifice ?? seedAny.salarySacrifice ?? false;
  const totalUnsecuredDebt =
    seedAny.totalUnsecuredDebt !== undefined ? seedAny.totalUnsecuredDebt : 0;
  const totalCashSavings = seedAny.totalCashSavings ?? seedAny.initialCashSavings ?? 5000;
  const mortgageBalance = seedAny.mortgageBalance ?? 0;
  const propertyValue = seedAny.propertyValue ?? 0;
  const housingStatus = normalizeHousingStatus(seedAny.housingStatus, mortgageBalance);
  const monthlyHousingCost =
    seedAny.monthlyHousingCost ?? (noRentOrMortgage(housingStatus) ? 0 : 900);
  const monthlyOtherOutgoings = seedAny.monthlyOtherOutgoings ?? 1100;
  const totalPensionPot = seedAny.totalPensionPot ?? seedAny.initialInvestments ?? 15_000;
  const age = seedAny.age ?? 32;
  const studentLoanPlan = normalizeStudentLoanPlan(seedAny.studentLoanPlan);
  const employmentStatus = normalizeEmploymentStatus(
    seedAny.employmentStatus,
    seedAny.isSelfEmployed,
  );

  // Determine stage if not already explicitly inferred
  let stage: FinancialStage = seedAny.inferredStage as FinancialStage;
  if (!stage) {
    if (seedAny.mode === "DEBT" || totalUnsecuredDebt > 0) {
      stage = "STAGE_1_DEBT_RECOVERY";
    } else if (annualGrossSalary >= 100_000) {
      stage = "STAGE_3_WEALTH_OPTIMIZE";
    } else {
      stage = "STAGE_2_BUFFER_BUILD";
    }
  }

  // Determine enabled modules (mapping legacy 'savings' -> 'accounts')
  const rawModules: Array<string> = Array.isArray(seedAny.inferredModules)
    ? seedAny.inferredModules
    : [];
  let enabledModules: Array<ActiveModule> = rawModules.flatMap((raw) => {
    const m = raw === "savings" ? "accounts" : raw;
    return isActiveModule(m) ? [m] : [];
  });

  // Deduplicate
  enabledModules = Array.from(new Set(enabledModules));

  if (enabledModules.length === 0) {
    enabledModules = ["accounts", "budget", "forecast"];
    if (totalUnsecuredDebt > 0 || stage === "STAGE_1_DEBT_RECOVERY") {
      enabledModules.push("debt");
    }
    if (totalPensionPot > 0 || pensionContributionPct > 0) {
      enabledModules.push("pension");
    }
    if (housingStatus === "MORTGAGE" || mortgageBalance > 0) {
      enabledModules.push("mortgage");
    }
    // Self Assessment is opt-in (E16 D3-B): inferred on only for self-employed users.
    if (employmentStatus === "SELF_EMPLOYED") {
      enabledModules.push("tax");
    }
    enabledModules = Array.from(new Set(enabledModules));
  }

  return {
    ...DEFAULT_FINANCIAL_BASELINE,
    userId,
    age,
    employmentStatus,
    annualGrossSalary,
    monthlyTakeHomeOverride: seedAny.monthlyTakeHomeOverride,
    housingStatus,
    monthlyHousingCost,
    propertyValue,
    mortgageBalance,
    monthlyOtherOutgoings,
    totalCashSavings,
    totalPensionPot,
    totalUnsecuredDebt,
    pensionContributionPct,
    isSalarySacrifice,
    studentLoanPlan,
    financialStage: stage,
    enabledModules,
  };
}

// ---------------------------------------------------------------------------
// Seed Payload Codec (Base64 URL-Safe with backward compatibility)
// ---------------------------------------------------------------------------

/** The part of Node's Buffer the seed codec uses. The engine builds without Node's types. */
interface SeedBufferCodec {
  from(
    value: string | Uint8Array,
    encoding?: "utf8" | "base64",
  ): {
    toString(encoding: "utf8" | "base64" | "binary"): string;
  };
}

function isSeedBufferCodec(value: unknown): value is SeedBufferCodec {
  return typeof value === "function" && "from" in value && typeof value.from === "function";
}

/** Node's Buffer where the runtime has one; browsers and React Native have none. */
function nodeBuffer(): SeedBufferCodec | undefined {
  const host: object = globalThis;
  const found: unknown = "Buffer" in host ? host.Buffer : undefined;
  if (found === undefined) {
    return undefined;
  }
  // Anything else under that name failed on `.from` before too.
  if (!isSeedBufferCodec(found)) {
    throw new TypeError("globalThis.Buffer is not a Buffer");
  }
  return found;
}

function bytesToBinary(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return binary;
}

function utf8ToBase64(str: string): string {
  const NodeBuffer = nodeBuffer();
  if (NodeBuffer !== undefined) {
    return NodeBuffer.from(str, "utf8").toString("base64");
  }
  if (typeof btoa === "function") {
    return btoa(bytesToBinary(new TextEncoder().encode(str)));
  }
  return encodeURIComponent(str);
}

function base64ToUtf8(b64: string): string {
  const NodeBuffer = nodeBuffer();
  if (NodeBuffer !== undefined) {
    return NodeBuffer.from(b64, "base64").toString("utf8");
  }
  if (typeof atob === "function") {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return decodeURIComponent(b64);
}

/**
 * Legacy XOR scramble for backward-compatibility with older saved seeds.
 */
export function scrambleSeedLegacy(str: string): string {
  try {
    const bytes = new TextEncoder().encode(str);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = (bytes[i] ?? 0) ^ 0x5f;
    }
    if (typeof btoa === "function") {
      return btoa(bytesToBinary(bytes));
    }
    // With neither btoa nor Buffer this throws into the catch, as the untyped read did before.
    const NodeBuffer = nodeBuffer();
    if (NodeBuffer === undefined) {
      throw new TypeError("No base64 encoder");
    }
    return NodeBuffer.from(bytes).toString("base64");
  } catch {
    return utf8ToBase64(str);
  }
}

/** Node's base64 decode to a binary string; throws, as before, where there is no Buffer. */
function nodeBinary(b64: string): string {
  const NodeBuffer = nodeBuffer();
  if (NodeBuffer === undefined) {
    throw new TypeError("No base64 decoder");
  }
  return NodeBuffer.from(b64, "base64").toString("binary");
}

/**
 * Legacy XOR unscramble for backward-compatibility with older saved seeds.
 */
export function unscrambleSeedLegacy(b64: string): string {
  try {
    const binary = typeof atob === "function" ? atob(b64) : nodeBinary(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i) ^ 0x5f;
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return b64;
  }
}

/**
 * Canonical URL-safe Base64 encoder for onboarding seed payload.
 */
export function encodeSeedPayload(payload: OnboardingSeedPayload | Record<string, any>): string {
  const jsonStr = JSON.stringify(payload);
  const base64 = utf8ToBase64(jsonStr);
  return base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/**
 * Robust seed decoder supporting canonical URL-safe Base64, standard Base64,
 * legacy XOR-scrambled Base64, raw JSON, and URL-encoded strings.
 */
export function decodeSeedPayload(raw: string | null | undefined): OnboardingSeedPayload | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // 1. Try URL-encoded JSON (starts with %7B or contains %22)
  if (trimmed.startsWith("%7B") || trimmed.includes("%22")) {
    try {
      const decoded = decodeURIComponent(trimmed);
      return JSON.parse(decoded);
    } catch {
      // Continue to next attempts
    }
  }

  // 2. Try raw JSON string
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Continue
    }
  }

  // 3. Try URL-safe Base64 / Standard Base64
  const standardBase64 = trimmed.replaceAll("-", "+").replaceAll("_", "/");
  const paddedBase64 = standardBase64.padEnd(
    standardBase64.length + ((4 - (standardBase64.length % 4)) % 4),
    "=",
  );

  try {
    const utf8 = base64ToUtf8(paddedBase64);
    if (utf8.startsWith("{")) {
      return JSON.parse(utf8);
    }
  } catch {
    // Continue
  }

  // 4. Try legacy XOR unscramble
  try {
    const unscrambled = unscrambleSeedLegacy(paddedBase64);
    if (unscrambled.startsWith("{")) {
      return JSON.parse(unscrambled);
    }
  } catch {
    // Continue
  }

  return null;
}

// ---------------------------------------------------------------------------
// Profile Persistence Adapter Seam
// ---------------------------------------------------------------------------

export interface ProfilePersistenceAdapter {
  getBaseline(): Promise<FinancialBaseline | null> | FinancialBaseline | null;
  saveBaseline(baseline: FinancialBaseline): Promise<void> | void;
  getSeed(): Promise<OnboardingSeedPayload | null> | OnboardingSeedPayload | null;
  saveSeed(seed: OnboardingSeedPayload): Promise<void> | void;
  clearSeed(): Promise<void> | void;
}

export class InMemoryProfileAdapter implements ProfilePersistenceAdapter {
  private baseline: FinancialBaseline | null = null;
  private seed: OnboardingSeedPayload | null = null;

  constructor(initialBaseline?: FinancialBaseline, initialSeed?: OnboardingSeedPayload) {
    if (initialBaseline) {
      this.baseline = { ...initialBaseline };
    }
    if (initialSeed) {
      this.seed = { ...initialSeed };
    }
  }

  getBaseline(): FinancialBaseline | null {
    return this.baseline ? { ...this.baseline } : null;
  }

  saveBaseline(baseline: FinancialBaseline): void {
    this.baseline = { ...baseline };
  }

  getSeed(): OnboardingSeedPayload | null {
    return this.seed ? { ...this.seed } : null;
  }

  saveSeed(seed: OnboardingSeedPayload): void {
    this.seed = { ...seed };
  }

  clearSeed(): void {
    this.seed = null;
  }
}
