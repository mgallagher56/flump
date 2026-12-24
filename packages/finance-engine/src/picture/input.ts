import type { BudgetEntryItem } from "../ai-context-pack.js";
import type { BreathingRoomChoices } from "../breathing-room-choices.js";
import { usesUkRules } from "../countries.js";
import type { NetWorthBasis } from "../net-worth-basis.js";
import type { RawAccount, RawAccountDetail } from "../portfolio.js";
import type { UserProfileData } from "../profile.js";
import type { TaxRecordFields } from "../tax-calculator.js";

export interface ProfileFacts {
  annualSalary: number | null;
  employmentType: "employed" | "self-employed" | "other" | null;
  taxRegion: "ENGLAND" | "WALES" | "SCOTLAND" | "NORTHERN_IRELAND" | null;
  /** [] means no student loan; null means not answered. */
  studentLoanPlans: Array<string> | null;
  pensionPercent: number | null;
  /**
   * The employer's rate, read by the pension rate share. Present only when saved, so facts with no
   * employer rate keep the shape they had before the rate share (W5).
   */
  pensionEmployerPercent?: number | null;
  isSalarySacrifice: boolean | null;
  /**
   * Monthly take-home pay as the person typed it (onboarding's take-home option, owner decision 2
   * option A), or null. Used by selectTakeHome only when no salary is saved; it is net pay, so no
   * tax is worked out from it. Optional so callers that only build salary facts need not list it.
   */
  monthlyTakeHome?: number | null;
  /**
   * How the pension is paid, when known. Optional: no saved profile field holds it yet, so it is
   * set only by callers that ask the person. When absent, `isSalarySacrifice` decides between
   * salary sacrifice and a net pay arrangement.
   */
  pensionMethod?: "salary-sacrifice" | "net-pay" | "relief-at-source" | null;
  /**
   * E32 housing facts. Optional so callers that only build take-home facts need not list them;
   * profileFactsFromProfile always sets them, null when unanswered.
   */
  housingStatus?: "renting" | "mortgage" | "own_outright" | "living_with_family" | null;
  /** Saved monthly rent (renters) or mortgage payment (owners), as the user entered it. */
  monthlyHousingCost?: number | null;
  /** Share of rental property the user owns, in percent (self assessment). null means 100%. */
  propertyOwnershipShare?: number | null;
  /**
   * False when the person's country does not use UK rules (`usesUkRules`): take-home pay is then
   * only ever the figure they typed. Present only when false, so a UK person's facts keep their
   * shape and facts built without it mean the UK.
   */
  ukRules?: false;
}

export type FactKey = keyof ProfileFacts;

/**
 * Everything a figure can be missing: a profile fact, or a kind of saved row. "budget" means no
 * budget rows at all; "budgetIncome" and "budgetEssentials" mean no row of that kind.
 */
export type MissingKey =
  | FactKey
  | "budget"
  | "budgetIncome"
  | "budgetEssentials"
  /**
   * A budget line linked to an account whose monthly amount is not saved, or whose account was
   * deleted or is no longer a savings or debt account (audit slice 5).
   */
  | "linkedAccountMonthly"
  /** A stored mortgage balance, rate and term (E32 housing cost). */
  | "mortgageDetails"
  /** A mortgage account with a balance (loan to value). */
  | "mortgageBalance"
  /** A residential Property account with a value (loan to value). */
  | "homeValue"
  /** Income records not taxed through PAYE (rental, self-employed, savings, dividends). */
  | "untaxedIncomeRecords"
  /** Self-employed income records (a self-employed user's trading income, estimated tax due). */
  | "selfEmploymentRecords";

/**
 * The saved rows one user's financial picture is built from (E23 section 2.1). Saved data only:
 * scenario inputs never go in here.
 */
export interface FinancialPictureInput {
  profile: ProfileFacts;
  /** What net worth counts (the user's choices; DEFAULT_NET_WORTH_BASIS when unset). */
  netWorthBasis: NetWorthBasis;
  accounts: Array<RawAccount>;
  /**
   * The accounts the person closed. Read by the tax estimate alone: a rental record linked to a
   * property sold since still counts at that property's share. Optional: absent means none.
   */
  closedAccounts?: Array<RawAccount>;
  details: Array<RawAccountDetail>;
  budget: Array<BudgetEntryItem>;
  /** Self-assessment records (estimated tax due). Optional: absent means none saved. */
  taxRecords?: Array<TaxRecordFields>;
  /**
   * What Breathing room draws on and which income it keeps (the user's choices,
   * `breathingRoomChoicesFromProfile`). Optional: absent means the default.
   */
  breathingRoomChoices?: BreathingRoomChoices;
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string") {
    if (value.trim() === "") {
      return null;
    }
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  return null;
}

const positiveOrNull = (n: number | null): number | null => (n !== null && n > 0 ? n : null);

const REGIONS = ["ENGLAND", "WALES", "SCOTLAND", "NORTHERN_IRELAND"] as const;
const EMPLOYMENT = ["employed", "self-employed", "other"] as const;
const HOUSING = ["renting", "mortgage", "own_outright", "living_with_family"] as const;

/** The profile's number fields that `toNumber` reads, so may arrive from storage as text. */
type StoredNumberKey =
  | "annualSalary"
  | "pensionPercent"
  | "pensionEmployerPercent"
  | "monthlyTakeHome"
  | "monthlyHousingCost"
  | "propertyOwnershipShare";

/**
 * A stored profile as it can arrive at runtime: decimal columns and older JSON blobs carry the
 * number fields as text (`"42000"`, or `""` when blank), which `toNumber` reads safely.
 */
export type StoredProfile = Partial<Omit<UserProfileData, StoredNumberKey>> & {
  [K in StoredNumberKey]?: number | string | null;
};

/**
 * The stored salary sacrifice flag, or null when it was never answered. The column is nullable
 * with no default (owner decision 3, slice 6), so a stored value is always the user's own answer,
 * including false (the net pay method onboarding saves) and true.
 */
export function salarySacrificeFromProfile(
  profile: StoredProfile | null | undefined,
): boolean | null {
  const value = profile?.isSalarySacrifice;
  return typeof value === "boolean" ? value : null;
}

/** Maps a stored profile to facts. Never invents a default: unanswered stays null. */
export function profileFactsFromProfile(profile: StoredProfile | null | undefined): ProfileFacts {
  const p = profile ?? {};
  const taxRegion = REGIONS.find((r) => r === p.taxRegion) ?? null;
  const employmentType = EMPLOYMENT.find((e) => e === p.employmentType) ?? null;
  const isSalarySacrifice = salarySacrificeFromProfile(p);
  let studentLoanPlans: Array<string> | null = null;
  if (Array.isArray(p.studentLoanPlans)) {
    studentLoanPlans = p.studentLoanPlans.filter((x) => typeof x === "string" && x.trim() !== "");
  } else if (typeof p.studentLoanPlan === "string" && p.studentLoanPlan.trim() !== "") {
    // Legacy single-plan column; "NONE" means the user said they have no loan.
    studentLoanPlans = p.studentLoanPlan.trim().toUpperCase() === "NONE" ? [] : [p.studentLoanPlan];
  }
  const pensionEmployerPercent = toNumber(p.pensionEmployerPercent);
  const facts: ProfileFacts = {
    annualSalary: toNumber(p.annualSalary),
    employmentType,
    taxRegion,
    studentLoanPlans,
    pensionPercent: toNumber(p.pensionPercent),
    isSalarySacrifice,
    monthlyTakeHome: positiveOrNull(toNumber(p.monthlyTakeHome)),
    housingStatus: HOUSING.find((h) => h === p.housingStatus) ?? null,
    monthlyHousingCost: toNumber(p.monthlyHousingCost),
    propertyOwnershipShare: toNumber(p.propertyOwnershipShare),
  };
  // Present only when saved, so facts with no employer rate keep their earlier shape.
  if (pensionEmployerPercent !== null) {
    facts.pensionEmployerPercent = pensionEmployerPercent;
  }
  if (!usesUkRules(p.country)) {
    facts.ukRules = false;
  }
  return facts;
}
