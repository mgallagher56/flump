import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import { ZodError } from "zod";
import { newChangeScope } from "../../changes/change-handler";
import type { StagedChange } from "../../entities/import-batch.entity";
import { debtPayoffGoalHandler } from "./debt-payoff-goal-change.handler";
import { savingsGoalHandler } from "./savings-goal-change.handler";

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

describe("debtPayoffGoalHandler, kind rechecks and undo", () => {
  const accountId = "0b3c1d2e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
  /** An EntityManager whose accounts all have `type`. */
  const emOf = (type: string): EntityManager => {
    const em: EntityManager = Object.create({
      getRepository: () => ({ findOne: async () => ({ id: accountId, type }) }),
    });
    return em;
  };
  const edit = (kind: "debt_payoff_goal" | "savings_goal"): StagedChange => ({
    ref: "e",
    kind,
    action: "edit",
    targetId: "g",
    prior: { accountId, targetAmount: null, targetDate: "2028-01-01" },
    fields: { targetDate: "2028-02-01" },
  });
  const account = (type: string): StagedChange => ({
    ref: "t",
    kind: "account",
    action: "edit",
    targetId: accountId,
    fields: { type },
  });
  const retyped = { code: "retyped_in_set", field: "accountId" };

  it("keeps the day an older month was saved on for its undo, and refuses a snapshot that is no date", async () => {
    expect(
      debtPayoffGoalHandler.editSnapshot(
        { accountId, targetDate: "2027-03-15" },
        { targetDate: "2028-01-01" },
      ),
    ).toEqual({ targetDate: "2027-03-15" });
    // The undo parses the day as it was saved (the first-of-the-month rule is the edit's, not the
    // snapshot's); the write itself runs in the integration spec.
    await expect(
      debtPayoffGoalHandler.undoEdit?.(emOf("Loan"), "u", "g", { targetDate: "nope" }, new Date(0)),
    ).rejects.toBeInstanceOf(ZodError);
  });

  it("refuses a month edit when the set makes its debt a saver, and a savings edit when it makes a card", async () => {
    const toSaver = newChangeScope([account("Saving"), edit("debt_payoff_goal")]);
    expect(
      await debtPayoffGoalHandler.recheck?.(
        emOf("Credit Card"),
        "u",
        edit("debt_payoff_goal"),
        toSaver,
      ),
    ).toEqual(retyped);
    const toCard = newChangeScope([account("Credit Card"), edit("savings_goal")]);
    expect(
      await savingsGoalHandler.recheck?.(emOf("Saving"), "u", edit("savings_goal"), toCard),
    ).toEqual(retyped);
  });

  it("refuses a month edit whose saved account is no longer a debt, and a savings edit that reaches a month", async () => {
    const scope = newChangeScope([edit("debt_payoff_goal")]);
    expect(
      await debtPayoffGoalHandler.recheck?.(emOf("Saving"), "u", edit("debt_payoff_goal"), scope),
    ).toEqual(retyped);
    expect(
      await debtPayoffGoalHandler.recheck?.(emOf("Loan"), "u", edit("debt_payoff_goal"), scope),
    ).toBeNull();
    // A savings edit that reaches a debt's paid-off-by month (staged before the kind existed).
    expect(
      await savingsGoalHandler.recheck?.(emOf("Loan"), "u", edit("savings_goal"), scope),
    ).toEqual(retyped);
    expect(
      await savingsGoalHandler.recheck?.(emOf("Saving"), "u", edit("savings_goal"), scope),
    ).toBeNull();
  });
});
