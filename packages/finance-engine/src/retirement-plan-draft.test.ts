import { describe, expect, it } from "vite-plus/test";
import { retirementPlanSaveBody } from "./retirement-page.js";
import type { RetirementPlanForm } from "./retirement-page.js";
import {
  SAVED_TOGETHER,
  followSavedPlan,
  acceptSavedPlan,
  isChangedElsewhere,
  sendPlanDraft,
  startPlanDraft,
} from "./retirement-plan-draft.js";
import type { RetirementPlanDraft } from "./retirement-plan-draft.js";

const plan = {
  updatedAt: "2026-12-01T10:00:00.000Z",
  statePensionQualifyingYears: 35,
  statePensionAnnualForecastGbp: null,
  retirementAge: 65,
  planToAge: 90,
  statePensionAge: 67,
  target: { kind: "typed" as const, yearlyAmount: 30_000 },
  growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
  inflationRate: 0.025,
  excludedAccountIds: ["a", "b"],
  spendingSteps: [{ fromAge: 75, yearlyAmount: 20_000 }],
  finalSalaryPensions: [],
};

const LATER = "2026-12-02T10:00:00.000Z";

const type = (
  draft: RetirementPlanDraft,
  change: Partial<RetirementPlanForm>,
): RetirementPlanDraft => ({
  ...draft,
  typed: { ...draft.typed, ...change },
});

const target = (...ids: Array<string>) => ({
  kind: "budget" as const,
  lineSettings: ids.map((budgetEntryId) => ({ budgetEntryId, status: "stops" as const })),
});

describe("the retirement plan draft", () => {
  it("follows every field of the form", () => {
    expect(SAVED_TOGETHER.flatMap(({ fields }) => fields).sort()).toEqual(
      Object.keys(startPlanDraft(plan).typed).sort(),
    );
  });

  it("keeps the same rows and no clash when the plan is read again unchanged", () => {
    const draft = type(startPlanDraft(plan), { planToAge: "95" });
    const next = followSavedPlan(draft, { ...plan, excludedAccountIds: ["b", "a"] });
    expect(next.typed.planToAge).toBe("95");
    expect(next.typed.spendingSteps).toBe(draft.typed.spendingSteps);
    expect(isChangedElsewhere(next)).toBe(false);
  });

  it("treats the three growth rates as one, as they are saved", () => {
    const draft = type(startPlanDraft(plan), { lower: "3" });
    const next = followSavedPlan(draft, {
      ...plan,
      updatedAt: LATER,
      growthRates: { lower: 0.02, middle: 0.05, higher: 0.06 },
    });
    expect(isChangedElsewhere(next)).toBe(true);
    expect(next.typed).toMatchObject({ lower: "3", middle: "4" });
  });

  it("keeps a box typed back to its old value while the save was on its way", () => {
    const sent = sendPlanDraft(type(startPlanDraft(plan), { planToAge: "95" }), {
      ...plan,
      planToAge: 95,
    });
    const next = followSavedPlan(type(sent, { planToAge: "90" }), {
      ...plan,
      planToAge: 95,
      updatedAt: LATER,
    });
    expect(next.typed.planToAge).toBe("90");
    expect(isChangedElsewhere(next)).toBe(false);
  });

  it("drops the clash when the plan goes back to what was typed over", () => {
    const draft = type(startPlanDraft(plan), { planToAge: "95" });
    const clash = followSavedPlan(draft, { ...plan, planToAge: 92, updatedAt: LATER });
    expect(isChangedElsewhere(clash)).toBe(true);
    const back = followSavedPlan(clash, plan);
    expect(isChangedElsewhere(back)).toBe(false);
    expect(back.typed.planToAge).toBe("95");
  });

  it("keeps a clash through the same plan read again", () => {
    const elsewhere = { ...plan, planToAge: 92, updatedAt: LATER };
    const clash = followSavedPlan(type(startPlanDraft(plan), { planToAge: "95" }), elsewhere);
    expect(isChangedElsewhere(followSavedPlan(clash, { ...elsewhere }))).toBe(true);
  });

  it("has no clash once the box says what was saved elsewhere, but has one at the old value", () => {
    const clash = followSavedPlan(type(startPlanDraft(plan), { planToAge: "95" }), {
      ...plan,
      planToAge: 92,
      updatedAt: LATER,
    });
    expect(isChangedElsewhere(type(clash, { planToAge: "92" }))).toBe(false);
    expect(isChangedElsewhere(type(clash, { planToAge: "90" }))).toBe(true);
  });

  it("does not call this phone's own dropped change a change made elsewhere", () => {
    const kept = followSavedPlan(type(startPlanDraft(plan), { planToAge: "95" }), {
      ...plan,
      planToAge: 95,
    });
    const dropped = followSavedPlan(type(kept, { planToAge: "96" }), plan);
    expect(dropped.typed.planToAge).toBe("96");
    expect(isChangedElsewhere(dropped)).toBe(false);
  });

  it("shows what was saved where the boxes held more than the save sent", () => {
    const withBlanks = type(startPlanDraft(plan), {
      lower: "",
      spendingSteps: [
        { key: 0, fromAge: "75", yearlyAmount: "20000" },
        { key: 1, fromAge: "", yearlyAmount: "" },
      ],
    });
    const saved = { ...plan, growthRates: { lower: 0, middle: 0.04, higher: 0.06 } };
    const landed = followSavedPlan(sendPlanDraft(withBlanks, saved), {
      ...saved,
      updatedAt: LATER,
    });
    expect(landed.typed).toEqual(startPlanDraft(saved).typed);
    expect(landed.sent).toBeNull();
  });

  it("leaves a target alone after a save drops a budget line that is gone", () => {
    const start = startPlanDraft({ ...plan, target: target("gone", "rent") });
    const saved = { ...plan, target: target("rent") };
    const landed = followSavedPlan(sendPlanDraft(start, saved), { ...saved, updatedAt: LATER });
    const elsewhere = followSavedPlan(landed, {
      ...plan,
      target: target("rent", "food"),
      updatedAt: "2026-12-03T10:00:00.000Z",
    });
    expect(isChangedElsewhere(elsewhere)).toBe(false);
    expect(elsewhere.typed.lineStatuses).toEqual({ rent: "stops", food: "stops" });
  });

  it("forgets a save once another version arrives, so a later change back is not taken as its own", () => {
    const pressed = sendPlanDraft(startPlanDraft(plan), plan);
    const moved = followSavedPlan(pressed, { ...plan, planToAge: 92, updatedAt: LATER });
    const back = followSavedPlan(type(moved, { planToAge: "97" }), {
      ...plan,
      updatedAt: "2026-12-03T10:00:00.000Z",
    });
    expect(isChangedElsewhere(back)).toBe(true);
  });

  it("sees a change made elsewhere that was hidden behind this phone's dropped change", () => {
    const kept = followSavedPlan(type(startPlanDraft(plan), { planToAge: "95" }), {
      ...plan,
      planToAge: 95,
    });
    const typedOn = type(kept, { planToAge: "96" });
    const reread = followSavedPlan(typedOn, { ...plan, planToAge: 95, updatedAt: LATER });
    const dropped = followSavedPlan(reread, { ...plan, updatedAt: LATER });
    const shown = followSavedPlan(dropped, { ...plan, planToAge: 92, updatedAt: LATER });
    expect(isChangedElsewhere(shown)).toBe(true);
  });

  it("takes the saved order of the accounts left out", () => {
    const next = followSavedPlan(startPlanDraft(plan), {
      ...plan,
      excludedAccountIds: ["b", "a"],
      updatedAt: LATER,
    });
    expect(next.typed.excludedAccountIds).toEqual(["b", "a"]);
  });

  it("keeps rows a save left out because their area is off", () => {
    const { spendingSteps: _off, ...body } = plan;
    const sent = sendPlanDraft(startPlanDraft(plan), body);
    const landed = followSavedPlan(sent, { ...plan, updatedAt: LATER });
    expect(sent.sent?.saved.spendingSteps).toHaveLength(1);
    expect(landed.typed.spendingSteps).toHaveLength(1);
  });

  it("starts from a plan never saved and follows its first save", () => {
    const start = startPlanDraft({ ...plan, updatedAt: null });
    const sent = sendPlanDraft(type(start, { planToAge: "95" }), { ...plan, planToAge: 95 });
    const landed = followSavedPlan(type(sent, { planToAge: "96" }), { ...plan, planToAge: 95 });
    expect(landed.typed.planToAge).toBe("96");
    expect(isChangedElsewhere(landed)).toBe(false);
  });

  it("lets what was typed be saved once the person has been told", () => {
    const clash = followSavedPlan(type(startPlanDraft(plan), { planToAge: "95" }), {
      ...plan,
      planToAge: 92,
      updatedAt: LATER,
    });
    const accepted = acceptSavedPlan(clash);
    expect(isChangedElsewhere(accepted)).toBe(false);
    expect(accepted.typed.planToAge).toBe("95");
  });

  it("keeps a clash with an old value of this phone's when that plan is read twice", () => {
    const kept = followSavedPlan(type(startPlanDraft(plan), { planToAge: "95" }), {
      ...plan,
      planToAge: 95,
    });
    const landed = followSavedPlan(kept, { ...plan, planToAge: 95, updatedAt: LATER });
    const elsewhere = { ...plan, updatedAt: "2026-12-03T10:00:00.000Z" };
    const clash = followSavedPlan(type(landed, { planToAge: "97" }), elsewhere);
    expect(isChangedElsewhere(clash)).toBe(true);
    expect(isChangedElsewhere(followSavedPlan(clash, { ...elsewhere }))).toBe(true);
  });

  it("knows its own inflation rate once saved, however many decimals were typed", () => {
    for (const inflation of ["1.005", "2.345", "2.3449", "-0.005", "3"]) {
      const start = type(startPlanDraft(plan), { inflation });
      const result = retirementPlanSaveBody(start.typed, []);
      if (!result.ok) {
        throw new Error(result.error);
      }
      const { spendingSteps: _off, finalSalaryPensions: _none, ...body } = result.body;
      const stored = Number(body.inflationRate.toFixed(4));
      expect(body.inflationRate).toBe(stored);
      const landed = followSavedPlan(type(sendPlanDraft(start, result.body), { inflation: "4" }), {
        ...plan,
        ...body,
        inflationRate: stored,
        updatedAt: LATER,
      });
      expect(isChangedElsewhere(landed)).toBe(false);
      expect(landed.typed.inflation).toBe("4");
    }
  });
});
