import { GoneException } from "@nestjs/common";
import type { EntityManager, FindOperator } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import { ABSENT_VERSION, newChangeScope } from "../../changes/change-handler";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
import type { RetirementPlan } from "../../entities/retirement-plan.entity";
import { retirementPlanHandler } from "./retirement-plan-change.handler";

const schema = retirementPlanHandler.editSchema;
/** An EntityManager with no methods, so any database call fails: these checks run in memory. */
const em: EntityManager = Object.create(null);

/** A saved plan's editable fields as loadForStage keeps them. */
const prior: JsonObject = {
  retirementAge: 65,
  planToAge: 90,
  target: { kind: "budget", lineSettings: [] },
  statePensionAge: 67,
  statePensionAnnualForecastGbp: 11_502.4,
  statePensionQualifyingYears: 35,
  growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
  inflationRate: 0.02,
  excludedAccountIds: [],
};

const ACC_A = "00000000-0000-4000-8000-0000000000a1";
const ACC_B = "00000000-0000-4000-8000-0000000000b2";
const ACC_CURRENT = "00000000-0000-4000-8000-0000000000c3";
const ACC_HOME = "00000000-0000-4000-8000-0000000000d4";
const LINE_FOOD = "00000000-0000-4000-8000-00000000f00d";
const LINE_GYM = "00000000-0000-4000-8000-000000000999";
const LINE_PAY = "00000000-0000-4000-8000-000000000001";
const LINE_RENT = "00000000-0000-4000-8000-000000000002";
const LINE_POT = "00000000-0000-4000-8000-000000000003";
const LINE_ONCE = "00000000-0000-4000-8000-000000000005";
const LINE_TAKE_HOME = "00000000-0000-4000-8000-000000000004";

/** The user's own records, as the handler reads them through a stub EntityManager. */
const ACCOUNTS = [
  { id: ACC_A, name: "Old workplace pension", type: "Pension" },
  { id: ACC_B, name: "Cash ISA", type: "Saving" },
  // Never listed by the plan details form: a current account, and a mortgage.
  { id: ACC_CURRENT, name: "Everyday", type: "Current" },
  { id: ACC_HOME, name: "Home loan", type: "Mortgage" },
];
const LINES = [
  { id: LINE_FOOD, name: "Food shop", isIncome: false, category: "groceries", linkKind: null },
  { id: LINE_GYM, name: "Gym", isIncome: false, category: "leisure", linkKind: "debt" },
  { id: LINE_PAY, name: "Side work", isIncome: true, category: "income", linkKind: null },
  { id: LINE_RENT, name: "Rent", isIncome: false, category: "Housing", linkKind: null },
  { id: LINE_POT, name: "Rainy day", isIncome: false, category: "savings", linkKind: null },
  {
    id: LINE_ONCE,
    name: "Boiler",
    isIncome: false,
    category: "bills",
    linkKind: null,
    oneOff: true,
  },
  { id: LINE_TAKE_HOME, name: "Pay", isIncome: false, category: "other", linkKind: "take_home" },
];

/** Rows whose id is in the `In(...)` the handler passes. */
const named = <T extends { id: string }>(
  rows: ReadonlyArray<T>,
  where: { id: FindOperator<Array<string>> },
) => rows.filter((row) => where.id.value.includes(row.id));

const rowsOf = (entity: unknown): ReadonlyArray<{ id: string }> =>
  entity === Account ? ACCOUNTS : entity === BudgetEntry ? LINES : [];

/** The user's own records, as the handler reads them through a stub EntityManager. */
const ownRecords: EntityManager = Object.assign(Object.create(null), {
  getRepository: (entity: unknown) => ({
    count: async ({ where }: { where: { id: FindOperator<Array<string>> } }) =>
      named(rowsOf(entity), where).length,
    find: async ({ where }: { where: { id: FindOperator<Array<string>> } }) =>
      named(rowsOf(entity), where),
  }),
});

const checkOwn = (fields: unknown, before: JsonObject = prior) =>
  retirementPlanHandler.checkFields?.(ownRecords, "user-1", {
    action: "edit",
    targetId: "user-1",
    fields: schema?.parse(fields) ?? {},
    expected: new Date(),
    prior: before,
  });

const check = (fields: unknown, before: JsonObject = prior) =>
  retirementPlanHandler.checkFields?.(em, "user-1", {
    action: "edit",
    targetId: "user-1",
    fields: schema?.parse(fields) ?? {},
    expected: new Date(),
    prior: before,
  });

describe("retirement_plan schema: the plan details form, narrower", () => {
  it("takes the form's fields by the form's rules", () => {
    expect(
      schema?.safeParse({
        retirementAge: 67,
        target: { kind: "typed", yearlyAmount: 28_000 },
        growthRates: { lower: 0.01, middle: 0.04, higher: 0.07 },
      }).success,
    ).toBe(true);
    expect(schema?.safeParse({ target: null }).success).toBe(true);
    expect(schema?.safeParse({ statePensionAge: 49 }).error?.issues[0]?.path).toEqual([
      "statePensionAge",
    ]);
    // The form's age order inside one edit.
    expect(schema?.safeParse({ retirementAge: 70, planToAge: 70 }).error?.issues[0]?.path).toEqual([
      "planToAge",
    ]);
  });

  it("takes a budget line target as the form's buttons set it, and no other status", () => {
    const lines = [{ budgetEntryId: LINE_FOOD, status: "stops" }];
    expect(schema?.safeParse({ target: { kind: "budget", lineSettings: lines } }).success).toBe(
      true,
    );
    // A line's own amount only in the saved shape; checkFields takes only the saved amount.
    const issue = schema?.safeParse({
      target: {
        kind: "budget",
        lineSettings: [{ budgetEntryId: LINE_FOOD, status: { kind: "changes" } }],
      },
    }).error?.issues[0];
    expect(issue?.path?.[0]).toBe("target");
  });

  it("takes the accounts left out of the plan as ids, each once", () => {
    expect(schema?.safeParse({ excludedAccountIds: [ACC_A] }).success).toBe(true);
    expect(
      schema?.safeParse({ excludedAccountIds: [ACC_A, ACC_A] }).error?.issues[0]?.path,
    ).toEqual(["excludedAccountIds"]);
  });

  it.each([
    ["housingOverride", { kind: "own-outright" }],
    ["cashSavingsNominalRate", 0.03],
    ["realRentGrowthRate", 0.01],
  ])("refuses %s on its own key, never as an unknown key", (key, value) => {
    const issue = schema?.safeParse({ [key]: value }).error?.issues[0];
    expect(issue?.path).toEqual([key]);
    expect(issue?.code).not.toBe("unrecognized_keys");
  });

  it("refuses an id or a user id as unknown keys", () => {
    for (const key of ["id", "userId"]) {
      expect(schema?.safeParse({ [key]: "x" }).error?.issues[0]?.code).toBe("unrecognized_keys");
    }
  });
});

describe("retirement_plan staging rules", () => {
  it("checks the age order against the saved plan, on the edge", async () => {
    // Saved plan-to age 90: retiring at 90 is refused, at 89 allowed.
    expect(await check({ retirementAge: 90 })).toEqual({ field: "planToAge" });
    expect(await check({ retirementAge: 89 })).toBeNull();
    // An age left blank never clashes.
    expect(await check({ retirementAge: 95 }, { ...prior, planToAge: null })).toBeNull();
  });

  it("finds no change in a growth band sent in another key order", async () => {
    expect(await check({ growthRates: { higher: 0.08, lower: 0.02, middle: 0.05 } })).toEqual({
      code: "no_change",
    });
    expect(await check({ growthRates: { lower: 0.02, middle: 0.05, higher: 0.09 } })).toBeNull();
  });
});

/** A budget line target in which one line stops. */
const target = (budgetEntryId: string) => ({
  target: { kind: "budget", lineSettings: [{ budgetEntryId, status: "stops" }] },
});

describe("retirement_plan records the plan names", () => {
  it("takes the user's own accounts, and refuses one that is not theirs", async () => {
    expect(await checkOwn({ excludedAccountIds: [ACC_A, ACC_B] })).toBeNull();
    expect(
      await checkOwn({ excludedAccountIds: [ACC_A, "00000000-0000-4000-8000-0000000000ff"] }),
    ).toEqual({ field: "excludedAccountIds" });
    // Emptying the list reads nothing.
    expect(
      await check({ excludedAccountIds: [] }, { ...prior, excludedAccountIds: [ACC_A] }),
    ).toBeNull();
  });

  it("finds no change in the same accounts sent in another order", async () => {
    const saved = { ...prior, excludedAccountIds: [ACC_A, ACC_B] };
    expect(await check({ excludedAccountIds: [ACC_B, ACC_A] }, saved)).toEqual({
      code: "no_change",
    });
  });

  it("takes only the spending lines the form lists for a budget line target", async () => {
    expect(await checkOwn(target(LINE_FOOD))).toBeNull();
    // A line linked to a debt is listed too.
    expect(await checkOwn(target(LINE_GYM))).toBeNull();
    // Income, housing, savings, a take-home line and a line that is not the user's: refused.
    for (const id of [LINE_PAY, LINE_RENT, LINE_POT, LINE_ONCE, LINE_TAKE_HOME, ACC_A]) {
      expect(await checkOwn(target(id)), id).toEqual({ field: "target" });
    }
  });

  it("leaves out only the accounts the plan details form lists", async () => {
    // A current account and a mortgage are never on the form's list: refused with their own code.
    for (const id of [ACC_CURRENT, ACC_HOME]) {
      expect(await checkOwn({ excludedAccountIds: [ACC_A, id] }), id).toEqual({
        code: "account_not_countable",
        field: "excludedAccountIds",
      });
    }
    // One already saved in the list is kept, as the form keeps it when it saves the whole list.
    const saved = { ...prior, excludedAccountIds: [ACC_CURRENT] };
    expect(await checkOwn({ excludedAccountIds: [ACC_CURRENT, ACC_A] }, saved)).toBeNull();
  });
});

/** A staged plan edit, as review and commit recheck it. */
const staged = (fields: JsonObject, before: JsonObject = prior): StagedChange => ({
  ref: "r1",
  kind: "retirement_plan",
  action: "edit",
  targetId: "user-1",
  baseEtag: "x",
  fields,
  prior: before,
});

/** The user's records after staging: ACC_A deleted, the food line made income. */
const movedOn: EntityManager = Object.assign(Object.create(null), {
  getRepository: (entity: unknown) => {
    const rows: ReadonlyArray<{ id: string }> =
      entity === Account
        ? ACCOUNTS.filter((a) => a.id !== ACC_A)
        : entity === BudgetEntry
          ? LINES.map((l) => (l.id === LINE_FOOD ? { ...l, isIncome: true } : l))
          : [];
    return {
      find: async ({ where }: { where: { id: FindOperator<Array<string>> } }) => named(rows, where),
    };
  },
});

/** The handler's review and commit recheck of one staged change. */
const recheck = (em: EntityManager, change: StagedChange) =>
  retirementPlanHandler.recheck?.(em, "user-1", change, newChangeScope([change]));

describe("retirement_plan recheck at review and commit", () => {
  it("refuses an account left out that is no longer the user's", async () => {
    const change = staged({ excludedAccountIds: [ACC_A, ACC_B] });
    expect(await recheck(ownRecords, change)).toBeNull();
    expect(await recheck(movedOn, change)).toEqual({ field: "excludedAccountIds" });
  });

  it("refuses a budget line that is no longer a spending line", async () => {
    const change = staged(target(LINE_FOOD));
    expect(await recheck(ownRecords, change)).toBeNull();
    expect(await recheck(movedOn, change)).toEqual({ field: "target" });
  });

  it("refuses an account left out that is no longer of a type the form lists", async () => {
    const retyped: EntityManager = Object.assign(Object.create(null), {
      getRepository: () => ({
        find: async () => [{ id: ACC_B, name: "Cash ISA", type: "Current" }],
      }),
    });
    expect(await recheck(retyped, staged({ excludedAccountIds: [ACC_B] }))).toEqual({
      code: "account_not_countable",
      field: "excludedAccountIds",
    });
  });
});

describe("retirement_plan budget lines saved with an amount of their own", () => {
  const FOOD_120 = { budgetEntryId: LINE_FOOD, status: { kind: "changes", monthlyAmount: 120 } };
  const saved = { ...prior, target: { kind: "budget", lineSettings: [FOOD_120] } };

  it("takes such a line sent back unchanged, and refuses any other amount", async () => {
    const sentBack = {
      kind: "budget",
      lineSettings: [FOOD_120, { budgetEntryId: LINE_GYM, status: "stops" }],
    };
    expect(await checkOwn({ target: sentBack }, saved)).toBeNull();
    expect(
      await checkOwn(
        {
          target: {
            kind: "budget",
            lineSettings: [{ ...FOOD_120, status: { kind: "changes", monthlyAmount: 120.01 } }],
          },
        },
        saved,
      ),
    ).toEqual({ field: "target" });
    // A line not saved with an amount of its own cannot be given one.
    expect(await checkOwn({ target: { kind: "budget", lineSettings: [FOOD_120] } })).toEqual({
      field: "target",
    });
    // Sent back exactly as saved: nothing to change.
    expect(await checkOwn({ target: saved.target }, saved)).toEqual({ code: "no_change" });
  });

  it("shows the lines whose amount of their own is replaced, before and after", () => {
    const view = retirementPlanHandler.project(
      staged({ target: { kind: "budget", lineSettings: [] } }, saved),
      saved,
      { budgetLines: { [LINE_FOOD]: "Food shop" } },
    );
    // The food line goes from its own £120.00 a month back to continuing as budgeted.
    expect(view.fields).toEqual([
      {
        name: "targetChangingLines",
        before: "Food shop: £120.00 a month",
        after: null,
        format: "text",
      },
    ]);
  });

  it("shows a line that changes from its own amount to stopping in both rows", () => {
    const view = retirementPlanHandler.project(
      staged({ target: target(LINE_FOOD).target }, saved),
      saved,
      { budgetLines: { [LINE_FOOD]: "Food shop" } },
    );
    expect(view.fields).toEqual([
      { name: "targetStoppingLines", before: null, after: "Food shop", format: "text" },
      {
        name: "targetChangingLines",
        before: "Food shop: £120.00 a month",
        after: null,
        format: "text",
      },
    ]);
  });
});

describe("retirement_plan undo snapshot", () => {
  it("keeps the edited fields as they were just before the write", () => {
    const applied = { before: { ...prior, retirementAge: 66 } };
    expect(
      retirementPlanHandler.editSnapshot(
        prior,
        { retirementAge: 68, target: { kind: "typed", yearlyAmount: 30_000 } },
        applied,
      ),
    ).toEqual({ retirementAge: 66, target: { kind: "budget", lineSettings: [] } });
  });

  it("keeps the accounts left out as they were, to put the list back exactly", () => {
    const before = { ...prior, excludedAccountIds: [ACC_B] };
    expect(
      retirementPlanHandler.editSnapshot(prior, { excludedAccountIds: [ACC_A] }, { before }),
    ).toEqual({ excludedAccountIds: [ACC_B] });
  });

  it("marks a plan the commit created, so the undo removes it", () => {
    expect(
      retirementPlanHandler.editSnapshot(prior, { retirementAge: 68 }, { created: true }),
    ).toEqual({ created: true });
  });
});

/** A staged edit as the review projects it. */
const change = (fields: JsonObject): StagedChange => ({
  ref: "r1",
  kind: "retirement_plan",
  action: "edit",
  targetId: "user-1",
  baseEtag: "x",
  fields,
  prior,
});

describe("retirement_plan review", () => {
  it("shows rates as the form's percentages, only the bands that change", () => {
    const view = retirementPlanHandler.project(
      change({ growthRates: { lower: 0.02, middle: 0.07, higher: 0.08 }, inflationRate: 0.025 }),
      prior,
    );
    expect(view.title).toBe("Retirement plan");
    // 0.05 is 5% and 0.07 is 7% (never 7.000000000000001); 0.025 is 2.5%.
    expect(view.fields).toEqual([
      { name: "growthMiddle", before: 5, after: 7, format: "number" },
      { name: "inflationRate", before: 2, after: 2.5, format: "number" },
    ]);
  });

  it("says where the target comes from when it moves off budget lines", () => {
    const view = retirementPlanHandler.project(
      change({ target: { kind: "typed", yearlyAmount: 30_000 } }),
      prior,
    );
    expect(view.fields).toEqual([
      { name: "targetFrom", before: "budget", after: "typed", format: "text" },
      { name: "targetYearlyAmount", before: null, after: 30_000, format: "money" },
    ]);
  });

  it("names the budget lines that stop, and the accounts left out, from the live records", async () => {
    const staged = change({
      target: {
        kind: "budget",
        lineSettings: [
          { budgetEntryId: LINE_GYM, status: "stops" },
          { budgetEntryId: LINE_FOOD, status: "continues" },
        ],
      },
      excludedAccountIds: [ACC_B, ACC_A],
    });
    const saved = {
      ...prior,
      target: { kind: "budget", lineSettings: [{ budgetEntryId: LINE_FOOD, status: "stops" }] },
      excludedAccountIds: [ACC_A],
    };
    const context = await retirementPlanHandler.reviewContext?.(
      ownRecords,
      "user-1",
      staged,
      saved,
      newChangeScope([staged]),
    );
    const view = retirementPlanHandler.project(staged, saved, context);
    expect(view.fields).toEqual([
      { name: "targetStoppingLines", before: "Food shop", after: "Gym", format: "text" },
      // One per line, in name order.
      {
        name: "excludedAccounts",
        before: "Old workplace pension",
        after: "Cash ISA\nOld workplace pension",
        format: "text",
      },
    ]);
  });

  it("names a record no longer saved plainly, and shows an empty list as none", () => {
    const staged = change({ excludedAccountIds: [] });
    const saved = { ...prior, excludedAccountIds: [ACC_A] };
    expect(retirementPlanHandler.project(staged, saved, { accounts: {} }).fields).toEqual([
      {
        name: "excludedAccounts",
        before: "An account no longer saved",
        after: null,
        format: "text",
      },
    ]);
  });

  it("shows the typed figure and the lines that stop when the target moves onto budget lines", () => {
    const typed = { ...prior, target: { kind: "typed", yearlyAmount: 25_000 } };
    const staged = change({
      target: { kind: "budget", lineSettings: [{ budgetEntryId: LINE_FOOD, status: "stops" }] },
    });
    const context = { budgetLines: { [LINE_FOOD]: "Food shop" } };
    expect(retirementPlanHandler.project(staged, typed, context).fields).toEqual([
      { name: "targetFrom", before: "typed", after: "budget", format: "text" },
      { name: "targetYearlyAmount", before: 25_000, after: null, format: "money" },
      { name: "targetStoppingLines", before: null, after: "Food shop", format: "text" },
    ]);
  });

  it("shows only the figure when a typed target changes", () => {
    const typed = { ...prior, target: { kind: "typed", yearlyAmount: 25_000 } };
    const view = retirementPlanHandler.project(change({ target: null }), typed);
    expect(view.fields).toEqual([
      { name: "targetYearlyAmount", before: 25_000, after: null, format: "money" },
    ]);
  });
});

describe("retirement_plan target", () => {
  it("is keyed on the caller, never an id from the agent", async () => {
    expect(await retirementPlanHandler.loadForStage(em, "user-1", "user-2")).toBeNull();
  });
});

describe("retirement_plan commit for an erased account", () => {
  it("never creates a plan once the account is erased", async () => {
    let saved = false;
    const erased: EntityManager = Object.assign(Object.create(null), {
      getRepository: (entity: unknown) =>
        entity === AccountDeletionTombstone
          ? { exists: async () => true }
          : {
              findOne: async () => null,
              create: (row: Partial<RetirementPlan>) => row,
              save: async () => {
                saved = true;
                return { updatedAt: new Date() };
              },
            },
    });
    await expect(
      retirementPlanHandler.applyEdit(
        erased,
        "user-1",
        "user-1",
        { retirementAge: 66 },
        ABSENT_VERSION,
      ),
    ).rejects.toBeInstanceOf(GoneException);
    expect(saved).toBe(false);
  });
});
