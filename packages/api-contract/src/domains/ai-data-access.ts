import { z } from "zod";
import { IsoDateTime } from "../primitives.js";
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
] as const;
export const AiDataSet = z.enum(AI_DATA_SETS);
export type AiDataSet = z.infer<typeof AiDataSet>;

/** The readable name of each data set. One list, so every surface names a set the same way. */
export const AI_DATA_SET_NAME: Readonly<Record<AiDataSet, string>> = {
  accounts: "Accounts and net worth",
  budget: "Budget",
  debt: "Debts and mortgages",
  selfAssessment: "Self Assessment",
  workLog: "Work log and invoices",
  savingsGoals: "Savings goals",
  retirement: "Retirement and pensions",
  profile: "Income and profile details",
};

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
