import { NotFoundException } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import { caught } from "../testing/caught";
import { FakeFeatureStates } from "../testing/feature-states";
import { assertChangeAreasOn } from "./change-kind-areas";

describe("assertChangeAreasOn", () => {
  it("refuses when any change writes to an area that is off", async () => {
    const off = new FakeFeatureStates(new Set(["budget"]));
    const failure = await caught(
      assertChangeAreasOn(off, "user_a1", ["work_log", "budget_entry"]),
      NotFoundException,
    );
    expect(failure.getResponse()).toMatchObject({ code: "feature_disabled" });
  });

  it("passes when every area written to is on", async () => {
    const off = new FakeFeatureStates(new Set(["budget"]));
    await expect(assertChangeAreasOn(off, "user_a1", ["work_log", "tax_record"])).resolves.toBe(
      undefined,
    );
  });

  it("never refuses accounts, balances, profile figures or an unknown kind", async () => {
    const allOff = new FakeFeatureStates(
      new Set(["budget", "workLog", "selfAssessment", "savingsGoals", "retirement"]),
    );
    await expect(
      assertChangeAreasOn(allOff, "user_a1", ["account", "balance", "profile_finance", "nope"]),
    ).resolves.toBe(undefined);
  });

  it("maps each area-owning kind to its area", async () => {
    for (const [kind, area] of [
      ["work_log", "workLog"],
      ["invoice", "workLog"],
      ["invoicing_settings", "workLog"],
      ["tax_record", "selfAssessment"],
      ["budget_entry", "budget"],
      ["savings_goal", "savingsGoals"],
      ["debt_payoff_goal", "debt"],
      ["retirement_plan", "retirement"],
      ["business_cost", "business"],
      ["business_payment", "business"],
    ] as const) {
      const off = new FakeFeatureStates(new Set([area]));
      await expect(assertChangeAreasOn(off, "user_a1", [kind]), kind).rejects.toBeInstanceOf(
        NotFoundException,
      );
    }
  });
});
