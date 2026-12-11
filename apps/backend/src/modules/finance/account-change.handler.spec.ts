import type { UpdateAccountChangeRequest } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
import { balanceHandler } from "../snapshots/balance-change.handler";
import { accountHandler } from "./account-change.handler";
import { savingsGoalHandler } from "./savings-goal-change.handler";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/**
 * The manager of a data source that is never initialised: a rule that should refuse in memory
 * fails the test if it reaches the database.
 */
const noDatabase = new DataSource({ type: "postgres" }).manager;

/** The agent's own rules on an account edit, run against no database. */
const edit = (prior: JsonObject, fields: UpdateAccountChangeRequest) =>
  accountHandler.checkFields?.(noDatabase, "u1", {
    action: "edit",
    targetId: uuid(1),
    fields,
    expected: new Date(0),
    prior,
  });

/** Whether the balance handler takes `id` as a target id. */
const ok = (id: string) => balanceHandler.isTargetId?.(id);

/** A staged edit of one month-end balance recorded with `source`. */
const balanceEdit = (source: string): StagedChange => ({
  ref: "e",
  kind: "balance",
  action: "edit",
  targetId: "1",
  fields: { value: 750 },
  prior: { accountId: uuid(1), month: "2026-01", value: 800, source },
});

/** The review field names of a balance edit recorded with `source`. */
const names = (source: string) =>
  balanceHandler.project(balanceEdit(source), null, null).fields.map((f) => f.name);

describe("account change schema (UpdateAccountChangeRequest)", () => {
  it.each([
    "name",
    "balance",
    "linkedAccountId",
    "currency",
    "isCurrent",
    "externalAccountId",
    "connectionId",
    "userId",
  ])("refuses %s, which is not a financial field an agent may set", (key) => {
    const parsed = accountHandler.editSchema?.safeParse({ interestRate: 1, [key]: "x" });
    expect(parsed?.error?.issues[0]?.code).toBe("unrecognized_keys");
  });

  it("has no add schema: accounts are added through stage_import", () => {
    expect(accountHandler.addSchema).toBeNull();
    expect(accountHandler.actions).toEqual(["edit", "delete"]);
  });
});

describe("accountHandler.checkFields: the agent's own rules, in memory", () => {
  it.each(["Property", "Mortgage"])("refuses a type change away from %s", async (type) => {
    expect(await edit({ type, studentLoanPlan: null }, { type: "Saving" })).toEqual({
      code: "home_pair_type",
      field: "type",
    });
  });

  it("refuses a student loan with no plan, as the account form does", async () => {
    expect(
      await edit({ type: "Credit Card", studentLoanPlan: null }, { type: "Student Loan" }),
    ).toEqual({ field: "studentLoanPlan" });
    expect(
      await edit({ type: "Student Loan", studentLoanPlan: "plan2" }, { studentLoanPlan: null }),
    ).toEqual({ field: "studentLoanPlan" });
  });
});

describe("accountHandler.editSnapshot", () => {
  it("keeps every editable field, so a type change is undone with what it cleared", () => {
    const snapshot = accountHandler.editSnapshot(
      { type: "Credit Card", creditLimit: 2000, interestRate: 24.9, balance: -300 },
      { type: "Loan" },
    );
    expect(snapshot).toMatchObject({ type: "Credit Card", creditLimit: 2000, interestRate: 24.9 });
    expect(snapshot).not.toHaveProperty("balance");
    expect(snapshot).not.toHaveProperty("name");
  });
});

describe("balance and goal handlers", () => {
  it("take only a positive int4 as a balance id", () => {
    expect(["1", "2147483647"].map(ok)).toEqual([true, true]);
    expect(["0", "-1", "01", "2147483648", uuid(1), "1.5"].map(ok)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it("name the account a balance or goal belongs to, for the same-set delete rule", () => {
    const add: StagedChange = {
      ref: "a",
      kind: "balance",
      action: "add",
      fields: { accountId: uuid(2) },
    };
    const del: StagedChange = {
      ref: "d",
      kind: "savings_goal",
      action: "delete",
      prior: { accountId: uuid(3) },
    };
    expect(balanceHandler.parentOf?.(add)).toEqual({
      kind: "account",
      id: uuid(2),
    });
    expect(savingsGoalHandler.parentOf?.(del)).toEqual({
      kind: "account",
      id: uuid(3),
    });
  });

  it("refuses a goal label and a balance date: names stay the user's to set", () => {
    expect(
      savingsGoalHandler.addSchema?.safeParse({ accountId: uuid(1), targetAmount: 1, label: "x" })
        .error?.issues[0]?.code,
    ).toBe("unrecognized_keys");
    expect(
      balanceHandler.editSchema?.safeParse({ value: 1, asOfDate: "2026-01-31" }).error?.issues[0]
        ?.code,
    ).toBe("unrecognized_keys");
  });

  it("calls a bank-connected month's value bankBalance in review", () => {
    expect(names("connected")).toContain("bankBalance");
    expect(names("manual")).not.toContain("bankBalance");
    expect(names("manual")).toContain("value");
  });
});
