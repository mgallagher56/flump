import {
  AgentUpdateRetirementPlanRequest,
  etagFor,
  Money,
  RetirementGrowthRatesSchema,
  RetirementTargetSchema,
  Uuid,
} from "@flump/api-contract";
import type { RetirementGrowthRates, RetirementTargetDto } from "@flump/api-contract";
import { isHousingBudgetLine } from "@flump/finance-engine";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { ABSENT_VERSION } from "../../changes/change-handler";
import type { ChangeHandler, ReviewField, ReviewValue } from "../../changes/change-handler";
import { preconditionFailed } from "../../contract/etag";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import {
  agesInOrder,
  createPlanIn,
  defaultPlanFields,
  deletePlanIn,
  updatePlanIn,
} from "./retirement-plan-writes";

/**
 * The user's retirement plan: one per user, edit only, with no target id (staging keys it on the
 * user). Before the user has saved a plan there is no row (the page shows the default plan); its
 * version is then ABSENT_VERSION, and the commit creates the row only while there is still none.
 * The undo of a plan the commit created removes it again, so the user is back to the default
 * plan exactly as before.
 */

type Edit = z.infer<typeof AgentUpdateRetirementPlanRequest>;

/** The fields an agent may edit, as staging keeps them for review, the no-change check and undo. */
const EDITABLE = [
  "retirementAge",
  "planToAge",
  "target",
  "statePensionAge",
  "statePensionAnnualForecastGbp",
  "statePensionQualifyingYears",
  "growthRates",
  "inflationRate",
  "excludedAccountIds",
] as const satisfies ReadonlyArray<keyof Edit & keyof RetirementPlan>;
type EditableField = (typeof EDITABLE)[number];

/**
 * An edit's undo data: the edited fields as they were just before the commit wrote them, through
 * the plan's own field rules (the target may be budget line settings: the user's own, put back as
 * they were), or `created` when the commit created the plan.
 */
const RetirementUndoSnapshot = z.strictObject({
  retirementAge: z.number().int().min(18).max(110).nullable().optional(),
  planToAge: z.number().int().min(19).max(120).nullable().optional(),
  target: RetirementTargetSchema.nullable().optional(),
  statePensionAge: z.number().int().min(50).max(85).nullable().optional(),
  statePensionAnnualForecastGbp: Money.nullable().optional(),
  statePensionQualifyingYears: z.number().int().min(0).max(50).nullable().optional(),
  growthRates: RetirementGrowthRatesSchema.optional(),
  inflationRate: z.number().finite().min(-0.2).max(0.5).optional(),
  excludedAccountIds: z.array(Uuid).max(200).optional(),
  created: z.literal(true).optional(),
});

/** The plan never has a delete, so no delete snapshot is ever taken; this refuses anything. */
const NoSnapshot = z.never();

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/** The editable fields of a plan row (or of the default plan when there is none) as JSON. */
function toPrior(row: RetirementPlan | null): JsonObject {
  const plan = row ?? { ...defaultPlanFields() };
  const rates = plan.growthRates ?? defaultPlanFields().growthRates;
  return {
    retirementAge: plan.retirementAge ?? null,
    planToAge: plan.planToAge ?? null,
    target: plan.target ?? null,
    statePensionAge: plan.statePensionAge ?? null,
    statePensionAnnualForecastGbp: numberOrNull(plan.statePensionAnnualForecastGbp),
    statePensionQualifyingYears: plan.statePensionQualifyingYears ?? null,
    growthRates: {
      lower: Number(rates.lower),
      middle: Number(rates.middle),
      higher: Number(rates.higher),
    },
    inflationRate: Number(plan.inflationRate ?? 0.02),
    excludedAccountIds: Array.isArray(plan.excludedAccountIds)
      ? plan.excludedAccountIds.map(String)
      : [],
  };
}

/** JSON with object keys in one order, so stored jsonb and parsed fields compare by value. */
function canonical(value: JsonValue | undefined): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

const sameValue = (a: JsonValue | undefined, b: JsonValue | undefined) =>
  canonical(a) === canonical(b);

/** The accounts left out, in one order: the plan reads them as a set. */
const sortedIds = (value: JsonValue | undefined): Array<string> =>
  Array.isArray(value) ? value.map(String).sort() : [];

/** Whether an edited field would save what is saved already. */
const unchanged = (
  key: EditableField,
  edited: JsonValue | undefined,
  saved: JsonValue | undefined,
) =>
  key === "excludedAccountIds"
    ? sameValue(sortedIds(edited), sortedIds(saved))
    : sameValue(edited, saved);

/** The budget entry ids a target names, for a budget line target; none otherwise. */
const targetLineIds = (value: JsonValue | undefined): Array<string> => {
  const target = targetOf(value);
  return target?.kind === "budget" ? target.lineSettings.map((l) => l.budgetEntryId) : [];
};

/**
 * Whether a budget entry is one of the spending lines the plan details form lists for a budget
 * line target (retirementBudgetLines): not income, not housing (the plan models housing on its
 * own), not savings, and not a line linked to take-home pay, housing or a savings account.
 */
const isPlanSpendingLine = (entry: Pick<BudgetEntry, "isIncome" | "category" | "linkKind">) =>
  !entry.isIncome &&
  !isHousingBudgetLine({ category: entry.category }) &&
  // SAVINGS_CATEGORY in the engine's budget totals.
  entry.category.trim().toLowerCase() !== "savings" &&
  (entry.linkKind === null || entry.linkKind === "debt");

/**
 * The first id field an edit names a record in that is not the user's own (an account left out
 * of the plan, or a budget line of the target), or null. The MCP adapter has already swapped the
 * agent's short ids for the user's own records' ids; this holds for any other caller too.
 */
async function foreignReference(
  em: EntityManager,
  userId: string,
  fields: Edit,
): Promise<"excludedAccountIds" | "target" | null> {
  const accountIds = fields.excludedAccountIds ?? [];
  if (accountIds.length > 0) {
    const owned = await em
      .getRepository(Account)
      .count({ where: { userId, id: In([...new Set(accountIds)]) } });
    if (owned !== new Set(accountIds).size) {
      return "excludedAccountIds";
    }
  }
  const lineIds = fields.target?.kind === "budget" ? fields.target.lineSettings : [];
  if (lineIds.length > 0) {
    const entries = await em.getRepository(BudgetEntry).find({
      where: { userId, id: In(lineIds.map((l) => l.budgetEntryId)) },
      select: { id: true, isIncome: true, category: true, linkKind: true },
    });
    if (entries.length !== lineIds.length || !entries.every(isPlanSpendingLine)) {
      return "target";
    }
  }
  return null;
}

/** Valid UUIDs among these ids, each once: a stored list is read only for real ids. */
const uuidsOf = (ids: ReadonlyArray<string>) =>
  [...new Set(ids)].filter((id) => Uuid.safeParse(id).success);

const namesFromRows = (rows: ReadonlyArray<{ id: string; name: string }>): JsonObject =>
  Object.fromEntries(rows.map((row) => [row.id, row.name]));

/** The user's account names, by id, read for the review page only (never staged). */
async function accountNames(em: EntityManager, userId: string, ids: ReadonlyArray<string>) {
  const unique = uuidsOf(ids);
  return unique.length === 0
    ? {}
    : namesFromRows(
        await em.getRepository(Account).find({
          where: { userId, id: In(unique) },
          select: { id: true, name: true },
        }),
      );
}

/** The user's budget line names, by id, read for the review page only (never staged). */
async function budgetLineNames(em: EntityManager, userId: string, ids: ReadonlyArray<string>) {
  const unique = uuidsOf(ids);
  return unique.length === 0
    ? {}
    : namesFromRows(
        await em.getRepository(BudgetEntry).find({
          where: { userId, id: In(unique) },
          select: { id: true, name: true },
        }),
      );
}

/** The edited keys, in the form's order. */
const editedKeys = (fields: Readonly<Partial<Record<EditableField, JsonValue>>>) =>
  EDITABLE.filter((key) => fields[key] !== undefined);

/**
 * A rate as the form shows it, a percentage (0.05 is 5), to four decimal places so floating
 * point never shows (0.07 * 100 is 7.000000000000001).
 */
const percent = (rate: unknown): ReviewValue =>
  typeof rate === "number" ? Math.round(rate * 1_000_000) / 10_000 : null;

const reviewNumber = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "number" ? value : null;

const targetOf = (value: JsonValue | undefined): RetirementTargetDto | null => {
  const parsed = RetirementTargetSchema.nullable().safeParse(value ?? null);
  return parsed.success ? parsed.data : null;
};

const ratesOf = (value: JsonValue | undefined): RetirementGrowthRates | null => {
  const parsed = RetirementGrowthRatesSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

/**
 * Record names, one per line, for a review cell, with a stand-in for a record no longer saved.
 * Null for an empty list (the page shows "None" for these rows).
 */
const namesValue = (
  ids: ReadonlyArray<string>,
  names: JsonValue | undefined,
  missing: string,
): ReviewValue => {
  const byId = names !== null && typeof names === "object" && !Array.isArray(names) ? names : {};
  if (ids.length === 0) {
    return null;
  }
  return ids
    .map((id) => {
      const name = byId[id];
      return typeof name === "string" && name.trim() !== "" ? name.trim() : missing;
    })
    .sort((a, b) => a.localeCompare(b, "en-GB"))
    .join("\n");
};

/** The budget lines a budget line target says stop in retirement (the rest continue). */
const stoppingLineIds = (value: JsonValue | undefined): Array<string> => {
  const target = targetOf(value);
  return target?.kind === "budget"
    ? target.lineSettings.filter((l) => l.status === "stops").map((l) => l.budgetEntryId)
    : [];
};

/**
 * The review rows for the target: where it comes from when that changes, the typed figure when
 * either side is typed, and the budget lines that stop when either side reads budget lines.
 */
function targetRows(
  before: JsonValue | undefined,
  after: JsonValue | undefined,
  context: JsonObject | null,
) {
  const from = targetOf(before);
  const to = targetOf(after);
  const rows: Array<ReviewField> = [];
  if (
    (from?.kind ?? null) !== (to?.kind ?? null) &&
    (from?.kind === "budget" || to?.kind === "budget")
  ) {
    rows.push({
      name: "targetFrom",
      before: from?.kind ?? null,
      after: to?.kind ?? null,
      format: "text",
    });
  }
  const budgetSide = from?.kind === "budget" || to?.kind === "budget";
  if (!budgetSide || from?.kind === "typed" || to?.kind === "typed") {
    rows.push({
      name: "targetYearlyAmount",
      before: from?.kind === "typed" ? from.yearlyAmount : null,
      after: to?.kind === "typed" ? to.yearlyAmount : null,
      format: "money",
    });
  }
  if (!budgetSide) {
    return rows;
  }
  const stoppingBefore = namesValue(stoppingLineIds(before), context?.budgetLines, MISSING_LINE);
  const stoppingAfter = namesValue(stoppingLineIds(after), context?.budgetLines, MISSING_LINE);
  // Shown when the lines that stop differ, or when it is all there is to show.
  if (stoppingBefore !== stoppingAfter || rows.length === 0) {
    rows.push({
      name: "targetStoppingLines",
      before: stoppingBefore,
      after: stoppingAfter,
      format: "text",
    });
  }
  return rows;
}

/** Stand-ins for a record the plan names that is no longer saved (shown in review only). */
const MISSING_LINE = "A budget line no longer saved";
const MISSING_ACCOUNT = "An account no longer saved";

/** The review rows for the growth band: each case that changes, as the form's percentages. */
function growthRows(before: JsonValue | undefined, after: JsonValue | undefined) {
  const from = ratesOf(before);
  const to = ratesOf(after);
  const bands = [
    ["growthLower", "lower"],
    ["growthMiddle", "middle"],
    ["growthHigher", "higher"],
  ] as const;
  const changed = bands.filter(([, band]) => from?.[band] !== to?.[band]);
  return (changed.length > 0 ? changed : bands).map(([name, band]): ReviewField => ({
    name,
    before: percent(from?.[band]),
    after: percent(to?.[band]),
    format: "number",
  }));
}

const PLAIN_FORMATS = {
  retirementAge: "number",
  planToAge: "number",
  statePensionAge: "number",
  statePensionAnnualForecastGbp: "money",
  statePensionQualifyingYears: "number",
} as const satisfies Partial<Record<EditableField, ReviewField["format"]>>;

/** The saved plan row, or null when the user has none yet. */
const savedPlan = (em: EntityManager, userId: string) =>
  em.getRepository(RetirementPlan).findOne({ where: { userId } });

export const retirementPlanHandler: ChangeHandler<never, Edit, never> = {
  kind: "retirement_plan",
  shortIdKind: null,
  singleton: true,
  actions: ["edit"],
  addSchema: null,
  editSchema: AgentUpdateRetirementPlanRequest,
  snapshotSchema: NoSnapshot,
  // The accounts left out of the plan: the agent names them by list_accounts ids.
  refFields: { excludedAccountIds: "account" },
  // The budget lines of a budget line target: the agent names them by list_budget_entries ids.
  nestedRefs: [
    { field: "target", list: "lineSettings", key: "budgetEntryId", kind: "budget_entry" },
  ],

  async listIds() {
    return [];
  },

  async loadForStage(em, userId, targetId) {
    // Keyed on the user, never on an id from the agent.
    if (targetId !== userId) {
      return null;
    }
    const row = await savedPlan(em, userId);
    return { etag: etagFor(row ? row.updatedAt : ABSENT_VERSION), prior: toPrior(row) };
  },

  async checkFields(em, userId, change) {
    if (change.action !== "edit") {
      return null;
    }
    const { fields, prior } = change;
    // The form's age rule on the plan as it would be saved: the money lasts past retirement.
    const retirementAge =
      fields.retirementAge !== undefined ? fields.retirementAge : numberOrNull(prior.retirementAge);
    const planToAge =
      fields.planToAge !== undefined ? fields.planToAge : numberOrNull(prior.planToAge);
    if (!agesInOrder(retirementAge, planToAge)) {
      return { field: "planToAge" };
    }
    // The staging check compares plain values; the target and growth band are objects, and the
    // accounts left out are a set.
    if (editedKeys(fields).every((key) => unchanged(key, fields[key], prior[key]))) {
      return { code: "no_change" };
    }
    // Only the user's own accounts, and only the spending lines the form lists, by id.
    const foreign = await foreignReference(em, userId, fields);
    return foreign ? { field: foreign } : null;
  },

  async findDuplicate() {
    return false;
  },

  async applyAdd() {
    throw new Error("The retirement plan has no add");
  },

  async applyEdit(
    em,
    userId,
    _id,
    fields,
    expected,
  ): Promise<{ updatedAt: Date; undo: JsonObject }> {
    if (expected.getTime() === ABSENT_VERSION.getTime()) {
      // No plan when staged: created only while there is still none. A plan saved since, or one
      // saved at the same moment (the unique index), is a conflict.
      if (await savedPlan(em, userId)) {
        throw preconditionFailed();
      }
      const created = await createPlanIn(em, userId, fields);
      return { updatedAt: created.updatedAt, undo: { created: true } };
    }
    const written = await updatePlanIn(em, userId, fields, expected);
    if (!written) {
      throw preconditionFailed();
    }
    return { updatedAt: written.saved.updatedAt, undo: { before: toPrior(written.before) } };
  },

  editSnapshot(prior, edited, applied) {
    if (applied?.created === true) {
      return { created: true };
    }
    // The values just before the write (the claim came first, so nothing moved them since
    // staging), falling back to those read at staging.
    const before = applied?.before;
    const source =
      before !== null && typeof before === "object" && !Array.isArray(before) ? before : prior;
    const snapshot: JsonObject = {};
    for (const key of editedKeys(edited)) {
      snapshot[key] = source[key] ?? null;
    }
    return snapshot;
  },

  async undoEdit(em, userId, _id, raw, expected) {
    const { created, ...fields } = RetirementUndoSnapshot.parse(raw);
    if (created) {
      // Back to no saved plan, while the plan is still as the commit left it.
      await deletePlanIn(em, userId, expected);
      return { updatedAt: ABSENT_VERSION };
    }
    const written = await updatePlanIn(em, userId, fields, expected);
    if (!written) {
      throw preconditionFailed();
    }
    return { updatedAt: written.saved.updatedAt };
  },

  async applyDelete() {
    throw new Error("The retirement plan has no delete");
  },

  async restore() {
    return "kept";
  },

  async reviewContext(em, userId, change, current) {
    const fields = change.fields ?? {};
    const before = current ?? change.prior ?? {};
    // The live names, read for the page only (never staged): account names are encrypted.
    const [accounts, budgetLines] = await Promise.all([
      accountNames(em, userId, [
        ...sortedIds(before.excludedAccountIds),
        ...sortedIds(fields.excludedAccountIds),
      ]),
      budgetLineNames(em, userId, [
        ...targetLineIds(before.target),
        ...targetLineIds(fields.target),
      ]),
    ]);
    return { accounts, budgetLines };
  },

  project(change: StagedChange, current: JsonObject | null, context?: JsonObject | null) {
    const fields = change.fields ?? {};
    const before = current ?? change.prior ?? {};
    const rows: Array<ReviewField> = [];
    for (const key of editedKeys(fields)) {
      if (key === "target") {
        rows.push(...targetRows(before.target, fields.target, context ?? null));
      } else if (key === "excludedAccountIds") {
        rows.push({
          name: "excludedAccounts",
          before: namesValue(
            sortedIds(before.excludedAccountIds),
            context?.accounts,
            MISSING_ACCOUNT,
          ),
          after: namesValue(
            sortedIds(fields.excludedAccountIds),
            context?.accounts,
            MISSING_ACCOUNT,
          ),
          format: "text",
        });
      } else if (key === "growthRates") {
        rows.push(...growthRows(before.growthRates, fields.growthRates));
      } else if (key === "inflationRate") {
        rows.push({
          name: "inflationRate",
          before: percent(before.inflationRate),
          after: percent(fields.inflationRate),
          format: "number",
        });
      } else {
        rows.push({
          name: key,
          before: reviewNumber(before[key]),
          after: reviewNumber(fields[key]),
          format: PLAIN_FORMATS[key] ?? "number",
        });
      }
    }
    return { title: "Retirement plan", fields: rows };
  },
};
