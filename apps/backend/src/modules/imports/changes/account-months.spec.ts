import { BadRequestException } from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import type { JsonObject, StagedChange } from "../../../entities/import-batch.entity";
import { caught } from "../../../testing/caught";
import {
  ACCOUNT_CHANGE_MONTHS_CAP,
  ACCOUNT_CHANGES_CAP,
  MAX_ACCOUNT_CHANGE_MONTHS,
  MAX_ACCOUNT_CHANGES,
} from "../imports.types";
import {
  accountMonths,
  assertAccountCapsBeforeChecks,
  assertAccountMonthsBound,
  monthScalingAccountIds,
} from "./account-months";

const OWNER_ID = "owner-account-months";
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

const retype = (ref: string, targetId: string, from: string, to: string): StagedChange => ({
  ref,
  kind: "account",
  action: "edit",
  targetId,
  fields: { type: to },
  prior: { type: from },
});
const remove = (ref: string, targetId: string): StagedChange => ({
  ref,
  kind: "account",
  action: "delete",
  targetId,
  prior: { type: "Saving" },
});

/** An EntityManager whose one count query answers `months`. */
const manager = (months: number) => {
  const query = vi.fn().mockResolvedValue([{ months }]);
  return { m: { query }, query };
};

describe("monthScalingAccountIds", () => {
  it("names deletes and type changes, and no edit that keeps the type", () => {
    expect(
      monthScalingAccountIds([
        retype("t", A, "Saving", "Loan"),
        remove("d", B),
        // The type sent as it is: no re-sign, no month read.
        retype("same", C, "Saving", "Saving"),
        {
          ref: "rate",
          kind: "account",
          action: "edit",
          targetId: C,
          fields: { interestRate: 3 },
          prior: { type: "Saving" },
        },
      ]),
    ).toEqual([A, B]);
  });

  it("names an account once, lower case, however many changes name it", () => {
    expect(
      monthScalingAccountIds([retype("t", A.toUpperCase(), "Saving", "Loan"), remove("d", A)]),
    ).toEqual([A]);
  });

  it("leaves other kinds, and a target that is not an id", () => {
    expect(
      monthScalingAccountIds([
        { ref: "b", kind: "balance", action: "delete", targetId: "42" },
        { ref: "g", kind: "savings_goal", action: "delete", targetId: A },
        remove("x", "not-an-id"),
      ]),
    ).toEqual([]);
  });
});

describe("accountMonths", () => {
  it("counts the user's months of the named accounts in one query", async () => {
    const { m, query } = manager(240);
    expect(await accountMonths(m, OWNER_ID, [A, B])).toBe(240);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]?.[1]).toEqual([OWNER_ID, [A, B]]);
  });

  it("reads nothing when no account is named", async () => {
    const { m, query } = manager(1);
    expect(await accountMonths(m, OWNER_ID, [])).toBe(0);
    expect(query).not.toHaveBeenCalled();
  });
});

describe("assertAccountMonthsBound", () => {
  it("is 12,000 months, 100 accounts of ten years", () => {
    // 100 accounts x 120 months = 12,000.
    expect(MAX_ACCOUNT_CHANGE_MONTHS).toBe(12_000);
    expect(ACCOUNT_CHANGE_MONTHS_CAP).toBe(
      "These account type changes and deletes cover more than 12,000 months of balance history. Split them into smaller change sets",
    );
  });

  it("lets a set at the bound through", async () => {
    const { m } = manager(12_000);
    await expect(assertAccountMonthsBound(m, OWNER_ID, [remove("d", A)])).resolves.toBeUndefined();
  });

  it("refuses a set one month over the bound", async () => {
    const { m } = manager(12_001);
    const error = await caught(
      assertAccountMonthsBound(m, OWNER_ID, [remove("d", A)]),
      BadRequestException,
    );
    expect(error.message).toBe(ACCOUNT_CHANGE_MONTHS_CAP);
  });

  it("never reads for a set of cheap edits, whatever their accounts hold", async () => {
    const { m, query } = manager(1_000_000);
    await assertAccountMonthsBound(m, OWNER_ID, [retype("same", A, "Loan", "Loan")]);
    expect(query).not.toHaveBeenCalled();
  });
});

/** An account edit of a staging call, as sent. */
const sentEdit = (targetId: string, fields: JsonObject) => ({
  kind: "account",
  action: "edit",
  targetId,
  fields,
});
/** An account delete of a staging call, as sent. */
const sentDelete = (targetId: string) => ({ kind: "account", action: "delete", targetId });

describe("assertAccountCapsBeforeChecks", () => {
  it("counts the staged and sent account rows together against the count cap, reading nothing", async () => {
    const { m, query } = manager(0);
    const staged = Array.from({ length: 60 }, (_, i) => remove(`d${i}`, A));
    const sent = Array.from({ length: MAX_ACCOUNT_CHANGES - 59 }, () =>
      sentEdit(B, { interestRate: 1 }),
    );
    const error = await caught(
      assertAccountCapsBeforeChecks(m, OWNER_ID, staged, sent),
      BadRequestException,
    );
    expect(error.message).toBe(ACCOUNT_CHANGES_CAP);
    expect(query).not.toHaveBeenCalled();
  });

  it("reads once: the staged month-scaling accounts and sent deletes by id, sent types by pair", async () => {
    const { m, query } = manager(12_000);
    await assertAccountCapsBeforeChecks(
      m,
      OWNER_ID,
      [retype("t", A, "Saving", "Loan"), retype("same", B, "Loan", "Loan")],
      [
        sentDelete(C.toUpperCase()),
        sentEdit(B, { type: "Saving" }),
        sentEdit(C, { interestRate: 2 }),
        // Not an id: no account can match, so it is not read.
        sentDelete("not-an-id"),
        { kind: "balance", action: "delete", targetId: "42" },
      ],
    );
    expect(query).toHaveBeenCalledTimes(1);
    // The user, the ids counted whatever their type, and the sent types the read compares.
    expect(query.mock.calls[0]?.[1]).toEqual([OWNER_ID, [A, C], [B], ["Saving"]]);
  });

  it("refuses one month over the bound", async () => {
    const { m } = manager(MAX_ACCOUNT_CHANGE_MONTHS + 1);
    const error = await caught(
      assertAccountCapsBeforeChecks(m, OWNER_ID, [], [sentDelete(A)]),
      BadRequestException,
    );
    expect(error.message).toBe(ACCOUNT_CHANGE_MONTHS_CAP);
  });

  it("never reads for rows that send no type and delete nothing", async () => {
    const { m, query } = manager(1_000_000);
    await assertAccountCapsBeforeChecks(m, OWNER_ID, [], [sentEdit(A, { interestRate: 1 })]);
    expect(query).not.toHaveBeenCalled();
  });
});
