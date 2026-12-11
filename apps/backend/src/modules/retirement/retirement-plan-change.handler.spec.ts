import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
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
};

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

  it("refuses a budget line target, which names budget entries by id", () => {
    const issue = schema?.safeParse({
      target: { kind: "budget", lineSettings: [] },
    }).error?.issues[0];
    expect(issue?.path?.[0]).toBe("target");
  });

  it.each([
    ["excludedAccountIds", ["00000000-0000-4000-8000-000000000001"]],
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
