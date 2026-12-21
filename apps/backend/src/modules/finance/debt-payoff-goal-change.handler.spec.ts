import { describe, expect, it } from "vite-plus/test";
import type { StagedChange } from "../../entities/import-batch.entity";
import { debtPayoffGoalHandler } from "./debt-payoff-goal-change.handler";

describe("debtPayoffGoalHandler", () => {
  it("is the debt's own kind: add, edit and delete, its account resolved from list ids", () => {
    expect(debtPayoffGoalHandler.kind).toBe("debt_payoff_goal");
    expect(debtPayoffGoalHandler.actions).toEqual(["add", "edit", "delete"]);
    expect(debtPayoffGoalHandler.refFields).toEqual({ accountId: "account" });
  });

  it("takes a month as its first day only, and an edit of the month alone", () => {
    const schema = debtPayoffGoalHandler.addSchema;
    const id = "0b3c1d2e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
    expect(schema?.safeParse({ accountId: id, targetDate: "2028-06-01" }).success).toBe(true);
    expect(schema?.safeParse({ accountId: id, targetDate: "2028-06-02" }).success).toBe(false);
    // A paid-off-by month never has an amount.
    expect(
      schema?.safeParse({ accountId: id, targetDate: "2028-06-01", targetAmount: 5 }).success,
    ).toBe(false);
    expect(debtPayoffGoalHandler.editSchema?.safeParse({ accountId: id }).success).toBe(false);
  });

  it("keeps the month before an edit for its undo", () => {
    expect(
      debtPayoffGoalHandler.editSnapshot(
        { accountId: "a", targetDate: "2028-01-01" },
        { targetDate: "2027-01-01" },
      ),
    ).toEqual({ targetDate: "2028-01-01" });
  });

  it("titles a change with the debt's name, else the month", () => {
    const add: StagedChange = {
      ref: "g",
      kind: "debt_payoff_goal",
      action: "add",
      fields: { accountId: "a", targetDate: "2028-06-01" },
    };
    expect(debtPayoffGoalHandler.project(add, null, { accountName: " Car loan " })).toEqual({
      title: "Car loan",
      fields: [{ name: "targetDate", before: null, after: "June 2028", format: "text" }],
    });
    expect(debtPayoffGoalHandler.project(add, null, { accountName: null }).title).toBe(
      "Paid off by June 2028",
    );
    const del: StagedChange = {
      ref: "d",
      kind: "debt_payoff_goal",
      action: "delete",
      prior: { accountId: "a", targetDate: "2028-01-01" },
    };
    expect(debtPayoffGoalHandler.project(del, del.prior ?? null, null).fields).toEqual([
      { name: "targetDate", before: "January 2028", after: null, format: "text" },
    ]);
  });
});
