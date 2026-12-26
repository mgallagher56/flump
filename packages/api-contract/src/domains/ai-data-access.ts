import { z } from "zod";
import { IsoDateTime } from "../primitives.js";
import type { FeatureKey } from "./features.js";
import type { ChangeKind } from "./imports.js";

/**
 * AI data access (owner, 20 Dec 2026): personal details are hidden from AI by default and shown
 * only when the person turns them on, and AI reads only the data sets the person has turned on,
 * one by one. With none on, no AI feature can be turned on: Connect AI tokens cannot be made, the
 * AI tools list nothing and in-app AI answers stay off.
 *
 * The keys, in the order the settings show them. Adding a key is additive; renaming or removing
 * one is a breaking change (a stored choice names it).
 */
export const AI_DATA_SETS = [
  "accounts",
  "budget",
  "debt",
  "selfAssessment",
  "workLog",
  "savingsGoals",
  "retirement",
  "profile",
  "business",
] as const;
export const AiDataSet = z.enum(AI_DATA_SETS);
export type AiDataSet = z.infer<typeof AiDataSet>;

export const AI_EXPORT_DATA_SETS: ReadonlyArray<AiDataSet> = AI_DATA_SETS.filter(
  (set) => set !== "business",
);

/** The readable name of each data set. One list, so every surface names a set the same way. */
export const AI_DATA_SET_NAME: Readonly<Record<AiDataSet, string>> = {
  accounts: "Accounts and net worth",
  budget: "Budget",
  debt: "Debt details",
  selfAssessment: "Self Assessment",
  workLog: "Work log and invoices",
  savingsGoals: "Savings goals",
  retirement: "Retirement and pensions",
  profile: "Income and profile details",
  business: "Business",
};

/**
 * One plain line on what each data set covers, shown under its name where a person chooses what AI
 * can use (Settings > Connect AI on web and phone). One list, so both say the same.
 */
const AI_DATA_SET_DESCRIPTION: Readonly<Record<AiDataSet, string>> = {
  accounts: "Your accounts, their month-end balances and your net worth.",
  budget: "Your budget entries and monthly totals.",
  debt: "Interest rates and minimum payments. Balances and payoff dates also need Accounts and net worth.",
  selfAssessment: "Your Self Assessment records and tax year position.",
  workLog: "Your work log, invoices and invoicing settings.",
  savingsGoals: "Your savings goals and how far along each one is.",
  retirement:
    "Your retirement plan. Pension pots and income estimates also need Accounts and net worth.",
  profile:
    "Your income, tax code and other details from your profile. From 12 January 2027, your past pay too.",
  business: "Your business name, its costs and the payments you have recorded for it.",
};

/** A data set's line for this person (`ukRules`: their country uses UK rules). Tax codes are the UK's. */
export const aiDataSetDescription = (set: AiDataSet, ukRules: boolean): string =>
  set === "profile" && !ukRules
    ? "Your income and other details from your profile. From 12 January 2027, your past pay too."
    : AI_DATA_SET_DESCRIPTION[set];

/**
 * The rollout area each data set belongs to (`FeatureKey`), or null for a set that reads across
 * areas (accounts and the profile, like the AI tools that read them). While a set's area is off for
 * a person, the settings do not offer it, as the pages of a closed area are hidden.
 */
export const AI_DATA_SET_AREA: Readonly<Record<AiDataSet, FeatureKey | null>> = {
  accounts: null,
  budget: "budget",
  debt: "debt",
  selfAssessment: "selfAssessment",
  workLog: "workLog",
  savingsGoals: "savingsGoals",
  retirement: "retirement",
  profile: null,
  business: "business",
};

/** The data sets to offer a person, in settings order: those whose area is open to them. */
export function offeredAiDataSets(isAreaOn: (area: FeatureKey) => boolean): Array<AiDataSet> {
  return AI_DATA_SETS.filter((set) => {
    const area = AI_DATA_SET_AREA[set];
    return area === null || isAreaOn(area);
  });
}

export function isAiDataSet(value: unknown): value is AiDataSet {
  return typeof value === "string" && (AI_DATA_SETS as ReadonlyArray<string>).includes(value);
}

/**
 * The data set each change kind writes to. An AI connection can propose a change of a kind only
 * while its set is on. Every kind has exactly one set (fail closed).
 */
export const CHANGE_KIND_DATA_SET: Readonly<Record<ChangeKind, AiDataSet>> = {
  work_log: "workLog",
  invoice: "workLog",
  invoicing_settings: "workLog",
  tax_record: "selfAssessment",
  budget_entry: "budget",
  account: "accounts",
  balance: "accounts",
  savings_goal: "savingsGoals",
  retirement_plan: "retirement",
  profile_finance: "profile",
  pay_hours_entry: "profile",
  debt_payoff_goal: "debt",
  business_cost: "business",
  business_payment: "business",
  check_in: "accounts",
};

/**
 * The data sets that can take a proposed change (stage_changes and stage_import), worked out from
 * CHANGE_KIND_DATA_SET so the two never drift.
 */
export const AI_DATA_SETS_WITH_CHANGES: ReadonlyArray<AiDataSet> = AI_DATA_SETS.filter((set) =>
  Object.values(CHANGE_KIND_DATA_SET).includes(set),
);

/** The data sets in the order of AI_DATA_SETS, each once. */
const DataSetList = z
  .array(AiDataSet)
  .max(AI_DATA_SETS.length)
  .refine((sets) => new Set(sets).size === sets.length, "must not repeat a data set")
  .transform((sets) => AI_DATA_SETS.filter((key) => sets.includes(key)));

/**
 * GET and PUT /v1/ai-data-access: the person's choices. A person who has never saved any reads as
 * nothing shared, personal details hidden, version 0.
 */
export const AiDataAccessResponse = z.strictObject({
  dataSets: z.array(AiDataSet),
  showPersonalDetails: z.boolean(),
  /** Counts saves; send it back with the next PUT. 0 while nothing has been saved. */
  version: z.number().int().min(0),
  /** When the choices were last saved; null while nothing has been saved. */
  updatedAt: IsoDateTime.nullable(),
});
export type AiDataAccessResponse = z.infer<typeof AiDataAccessResponse>;

/**
 * PUT /v1/ai-data-access: the whole list of data sets AI may read, whether personal details are
 * shown, and the version last read. A stale version is refused with 409 `conflict`.
 */
export const UpdateAiDataAccessRequest = z.strictObject({
  dataSets: DataSetList,
  showPersonalDetails: z.boolean(),
  version: z.number().int().min(0),
});
export type UpdateAiDataAccessRequest = z.output<typeof UpdateAiDataAccessRequest>;
