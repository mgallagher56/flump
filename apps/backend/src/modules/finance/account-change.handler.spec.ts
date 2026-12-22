import { MAX_ACCOUNT_CHANGE_MONTHS } from "@flump/api-contract";
import type { UpdateAccountChangeRequest } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
import { balanceHandler, isBankMonthLocked } from "../snapshots/balance-change.handler";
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

/** The review of a saver changed to a Junior ISA: each field with its value before and after. */
const juniorIsaReview = (childMoney: boolean) =>
  accountHandler
    .project(
      {
        ref: "e",
        kind: "account",
        action: "edit",
        targetId: uuid(1),
        fields: { accountSubtype: "junior_isa" },
        prior: { type: "Saving", accountSubtype: "easy_access", childMoney },
      },
      null,
      null,
    )
    .fields.map((f) => [f.name, f.before, f.after]);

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

/** A type change's re-sign of `months` months, as applyEdit records it. */
const resignOf = (months: number) => ({
  balanceBefore: "500.00",
  balanceAfter: "-500.00",
  details: Array.from({ length: months }, (_, i) => ({
    id: i + 1,
    value: "500.00",
    version: "2026-12-16 10:00:00.000001+00",
  })),
});
const saver = { type: "Saving", interestRate: null };
const loan = { type: "Loan", interestRate: null };

describe("accountHandler.editSnapshot", () => {
  it("keeps the fields the edit changed with what the write cleared, and nothing else", () => {
    const prior = {
      type: "Credit Card",
      creditLimit: 2000,
      interestRate: 24.9,
      studentLoanPlan: null,
      balance: -300,
    };
    // The write made it a loan and cleared the card's limit; the rate and plan stayed.
    const after = { type: "Loan", creditLimit: null, interestRate: 24.9, studentLoanPlan: null };
    const snapshot = accountHandler.editSnapshot(prior, { type: "Loan" }, { after });
    expect(snapshot).toEqual({ type: "Credit Card", creditLimit: 2000 });
  });

  it("never keeps a student loan's plan an edit of another field left as it was (PP-7)", () => {
    const prior = { type: "Student Loan", studentLoanPlan: "PLAN_2", interestRate: null };
    const after = { type: "Student Loan", studentLoanPlan: "PLAN_2", interestRate: 6.2 };
    expect(accountHandler.editSnapshot(prior, { interestRate: 6.2 }, { after })).toEqual({
      interestRate: null,
    });
    // With no record of the write, the edited fields only.
    expect(accountHandler.editSnapshot(prior, { interestRate: 6.2 })).toEqual({
      interestRate: null,
    });
  });

  it("reads an edit staged before the child's money mark existed as unmarked", () => {
    const prior = { type: "Saving", accountSubtype: null, interestRate: 4 };
    const after = { type: "Saving", accountSubtype: null, interestRate: 5, childMoney: false };
    expect(accountHandler.editSnapshot(prior, { interestRate: 5 }, { after })).toEqual({
      interestRate: 4,
    });
    const junior = { ...prior, accountSubtype: "junior_isa", childMoney: true };
    expect(
      accountHandler.editSnapshot(prior, { accountSubtype: "junior_isa" }, { after: junior }),
    ).toEqual({ accountSubtype: null, childMoney: false });
  });

  it("shows on the review that a change to Junior ISA marks the account as a child's money", () => {
    const kind = ["accountSubtype", "easy_access", "junior_isa"];
    expect(juniorIsaReview(false)).toEqual([kind, ["childMoney", false, true]]);
    expect(juniorIsaReview(true)).toEqual([kind]);
  });

  it("keeps a type change's re-sign of every month up to the months bound", () => {
    expect(MAX_ACCOUNT_CHANGE_MONTHS).toBe(12_000);
    const resign = resignOf(MAX_ACCOUNT_CHANGE_MONTHS);
    const snapshot = accountHandler.editSnapshot(saver, { type: "Loan" }, { after: loan, resign });
    expect(snapshot).toEqual({ type: "Saving", resign });
  });

  it("fails rather than drop a re-sign it cannot keep, so the commit saves nothing", () => {
    // One month over the bound: a month recorded between the commit's check and the edit's lock.
    const resign = resignOf(MAX_ACCOUNT_CHANGE_MONTHS + 1);
    expect(() =>
      accountHandler.editSnapshot(saver, { type: "Loan" }, { after: loan, resign }),
    ).toThrow("An account type change's undo does not fit its snapshot; nothing is saved");
    // A malformed one fails the same way.
    expect(() =>
      accountHandler.editSnapshot(
        saver,
        { type: "Loan" },
        { after: loan, resign: { details: [] } },
      ),
    ).toThrow("An account type change's undo does not fit its snapshot; nothing is saved");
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

describe("isBankMonthLocked: which months of a bank-connected account an agent may change", () => {
  // 11 December 2026, midday in London.
  const december = new Date("2026-12-11T12:00:00Z");

  it("leaves the current month open, as the account page's Update balance writes it", () => {
    expect(isBankMonthLocked("2026-12", true, december)).toBe(false);
  });

  it.each(["2026-11", "2026-01", "2000-01"])(
    "locks %s, a past month, which comes from the bank",
    (month) => {
      expect(isBankMonthLocked(month, true, december)).toBe(true);
    },
  );

  it("locks no month of an account with no bank connection", () => {
    expect(isBankMonthLocked("2026-01", false, december)).toBe(false);
    expect(isBankMonthLocked("2026-12", false, december)).toBe(false);
  });

  it("reads the current month on the London clock, not UTC", () => {
    // 23:30 UTC on 31 March 2026 is 00:30 on 1 April in London (BST): April is current.
    const londonApril = new Date("2026-03-31T23:30:00Z");
    expect(isBankMonthLocked("2026-04", true, londonApril)).toBe(false);
    expect(isBankMonthLocked("2026-03", true, londonApril)).toBe(true);
  });
});

/** The accounts the account handler says its writes or undos of `records` lock. */
const locked = (
  records: Parameters<NonNullable<typeof accountHandler.lockedAccounts>>[2],
): Promise<ReadonlyArray<string>> =>
  accountHandler.lockedAccounts?.(noDatabase, "u1", records) ?? Promise.resolve([]);

/** A staged change of `kind` and `action` on the record `uuid(n)`. */
const stagedOn = (
  kind: StagedChange["kind"],
  action: StagedChange["action"],
  n: number,
): StagedChange => ({ ref: `r${n}`, kind, action, targetId: uuid(n) });

describe("accountHandler.lockedAccounts: the accounts its writes and undos lock", () => {
  it("names each account change's target, and no other kind's", async () => {
    expect(
      await locked({
        changes: [
          stagedOn("account", "edit", 3),
          stagedOn("account", "delete", 1),
          stagedOn("savings_goal", "edit", 2),
          { ref: "add", kind: "balance", action: "add", fields: { accountId: uuid(4) } },
        ],
      }),
    ).toEqual([uuid(3), uuid(1)]);
  });

  it("names each account entry's target, and a deleted mortgage's property", async () => {
    const entry = (action: "edit" | "delete", n: number, snapshot: JsonObject) => ({
      ref: `r${n}`,
      kind: "account" as const,
      action,
      targetId: uuid(n),
      writtenEtag: null,
      snapshot,
    });
    expect(
      await locked({
        entries: [
          entry("delete", 1, { account: { linkedAccountId: uuid(9) } }),
          entry("delete", 2, { account: { linkedAccountId: null } }),
          // An edit's snapshot holds prior fields, never a link to lock.
          entry("edit", 3, { account: { linkedAccountId: uuid(8) } }),
          // A snapshot that does not parse names only its target.
          entry("delete", 4, { account: { linkedAccountId: "not-a-uuid" } }),
          { ...entry("edit", 5, {}), kind: "savings_goal" as const },
        ],
      }),
    ).toEqual([uuid(1), uuid(9), uuid(2), uuid(3), uuid(4)]);
  });

  it("names the mortgages linked to an account an edit's undo turns back from a property", async () => {
    // A manager whose only query answers one mortgage linked to the account.
    const linked = new DataSource({ type: "postgres" }).manager;
    const query = vi.spyOn(linked, "query").mockResolvedValue([{ id: uuid(7) }]);
    const edit = (n: number, snapshot: JsonObject) => ({
      ref: `r${n}`,
      kind: "account" as const,
      action: "edit" as const,
      targetId: uuid(n),
      writtenEtag: null,
      snapshot,
    });
    const ids = await accountHandler.lockedAccounts?.(linked, "u1", {
      entries: [
        // A change to a property, whose undo writes Saving back: its mortgages are read.
        edit(1, { type: "Saving" }),
        // An undo that makes the account a property again, or keeps its type, unlinks none.
        edit(2, { type: "Property" }),
        edit(3, { interestRate: 2 }),
      ],
    });
    expect(query.mock.calls.map(([, parameters]) => parameters)).toEqual([["u1", [uuid(1)]]]);
    expect(ids).toEqual([uuid(1), uuid(2), uuid(3), uuid(7)]);
  });
});
