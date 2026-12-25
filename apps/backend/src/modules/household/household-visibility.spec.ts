import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  householdBudgetSources,
  householdIncomeComparisonSources,
  householdRetirementSources,
  householdVisibleAccounts,
} from "./household-visibility";

const HOUSEHOLD = "11111111-1111-4111-8111-111111111111";
const VIEWER = "user_viewer";
const OTHER = "user_other";

interface ViewRowFields {
  id?: string;
  user_id?: string;
  name?: string;
  type?: string;
  balance?: string;
  interest_rate?: string;
  ownership?: string;
  share_percent?: number;
  is_current?: boolean | null;
  currency?: string;
  linked_account_id?: string;
  history?: Array<{ year: number; month: number; value: number | string }>;
}

/** One row of the view query as `pg` returns it; an account's fields null on the no-share row. */
const row = (fields: ViewRowFields = {}) => ({
  household_id: HOUSEHOLD,
  viewer_currency: "EUR",
  id: null,
  user_id: null,
  name: null,
  type: null,
  account_subtype: null,
  child_money: false,
  held_before: false,
  balance: null,
  interest_rate: null,
  monthly_contribution: null,
  credit_limit: null,
  promo_zero_percent_until: null,
  term_months: null,
  fixed_rate_end_date: null,
  is_current: null,
  currency: null,
  ownership: null,
  share_percent: null,
  linked_account_id: null,
  repayment_type: null,
  history: null,
  ...fields,
});

const managerReturning = (rows: Array<object>) => {
  const query = vi.fn(async (_sql: string, _params: Array<unknown>) => rows);
  const manager: EntityManager = Object.assign(Object.create(null), { query });
  return { manager, query };
};

describe("householdVisibleAccounts (E34 C4)", () => {
  it("is null when the viewer is in no household", async () => {
    const { manager } = managerReturning([]);
    await expect(householdVisibleAccounts(manager, VIEWER)).resolves.toBeNull();
  });

  it("is an empty list, not null, when the viewer is in a household and nothing is shared", async () => {
    const { manager } = managerReturning([row()]);
    await expect(householdVisibleAccounts(manager, VIEWER)).resolves.toEqual({
      householdId: HOUSEHOLD,
      viewerCurrency: "EUR",
      accounts: [],
    });
  });

  it("reads in one statement keyed on the viewer that rechecks membership and ownership", async () => {
    const { manager, query } = managerReturning([row()]);
    await householdVisibleAccounts(manager, VIEWER);
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0] ?? ["", []];
    // Pounds until the viewer has a profile.
    expect(params).toEqual([VIEWER, "GBP"]);
    // The viewer's own membership row is the starting point.
    expect(sql).toMatch(/FROM "household_members" v[\s\S]*WHERE v\."user_id" = \$1/);
    // The sharer must still be a member of the same household.
    expect(sql).toContain(
      `JOIN "household_members" m
           ON m."household_id" = s."household_id" AND m."user_id" = s."user_id"`,
    );
    // The account must still be the sharer's own.
    expect(sql).toContain(`ON a."id" = s."account_id" AND a."user_id" = s."user_id"`);
    // The share must be in the viewer's household.
    expect(sql).toContain(`ON s."household_id" = v."household_id"`);
    // The monthly values are the account owner's own rows of that account.
    expect(sql).toContain(`WHERE d."account_id" = a."id" AND d."user_id" = a."user_id"`);
  });

  it("marks the viewer's own as 'you', the other's as 'other', and passes on no owner id", async () => {
    const { manager } = managerReturning([
      row({
        id: "a1",
        user_id: VIEWER,
        name: "Bills",
        type: "Current",
        balance: "1234.56",
        interest_rate: "1.50",
        ownership: "joint",
        share_percent: 30,
        is_current: true,
        currency: "GBP",
        history: [
          { year: 2026, month: 10, value: 1000 },
          { year: 2026, month: 11, value: "1234.56" },
        ],
      }),
      row({
        id: "b1",
        user_id: OTHER,
        name: "Car loan",
        type: "Loan",
        balance: "-4000.00",
        ownership: "joint",
        is_current: null,
        currency: "GBP",
      }),
    ]);
    const result = await householdVisibleAccounts(manager, VIEWER);
    expect(result?.accounts.map((a) => [a.id, a.addedBy])).toEqual([
      ["a1", "you"],
      ["b1", "other"],
    ]);
    const [mine, theirs] = result?.accounts ?? [];
    expect(mine).toMatchObject({
      balance: 1234.56,
      interestRate: 1.5,
      sharePercent: 30,
      history: [
        { year: 2026, month: 10, value: 1000 },
        { year: 2026, month: 11, value: 1234.56 },
      ],
    });
    // A null is_current is a current account, as the entity's default.
    expect(theirs).toMatchObject({ balance: -4000, isCurrent: true, history: [] });
    expect(JSON.stringify(result)).not.toContain(OTHER);
  });

  it("keeps a mortgage's link only when the linked account is shared too", async () => {
    const mortgage = (id: string, linked: string) =>
      row({
        id,
        user_id: OTHER,
        name: id,
        type: "Mortgage",
        balance: "-1",
        linked_account_id: linked,
      });
    const { manager } = managerReturning([
      mortgage("m1", "p1"),
      row({ id: "p1", user_id: OTHER, name: "Home", type: "Property", balance: "1" }),
      mortgage("m2", "p-not-shared"),
    ]);
    const result = await householdVisibleAccounts(manager, VIEWER);
    expect(result?.accounts.map((a) => [a.id, a.linkedAccountId])).toEqual([
      ["m1", "p1"],
      ["p1", null],
      ["m2", null],
    ]);
  });
});

/** A manager answering the household statement, then the sharers statement. */
const managerWith = (
  household: Array<object>,
  sharers: Array<{ user_id: string; country: string | null }>,
) => {
  const query = vi.fn(async (sql: string, _params?: Array<unknown>) =>
    sql.includes("FOR KEY SHARE") ? household : sharers,
  );
  const manager: EntityManager = Object.assign(Object.create(null), { query });
  return { manager, query };
};

const NONE_KEPT = { retirement_estimate: null, retirement_estimate_at: null };

describe("householdRetirementSources (E34 C6)", () => {
  it("null for a viewer in no household, without reading who shares", async () => {
    const { manager, query } = managerWith([], [{ user_id: OTHER, country: "GB", ...NONE_KEPT }]);
    expect(await householdRetirementSources(manager, VIEWER)).toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("the target as a number and only the sharers, each named you or other, never by id to the caller", async () => {
    const { manager, query } = managerWith(
      [{ household_id: HOUSEHOLD, retirement_target_yearly_gbp: "40000.50" }],
      [
        // No profile saved yet reads as the UK.
        { user_id: VIEWER, country: null, ...NONE_KEPT },
        { user_id: OTHER, country: "GB", ...NONE_KEPT },
      ],
    );
    expect(await householdRetirementSources(manager, VIEWER)).toEqual({
      householdId: HOUSEHOLD,
      targetYearlyGbp: 40_000.5,
      members: [
        { userId: VIEWER, addedBy: "you", kept: null, workedOutAt: null },
        { userId: OTHER, addedBy: "other", kept: null, workedOutAt: null },
      ],
    });
    // The household is the viewer's own; the sharers are read from that household only.
    expect(query.mock.calls[0]?.[1]).toEqual([VIEWER]);
    expect(query.mock.calls[0]?.[0]).toContain(`WHERE v."user_id" = $1`);
    expect(query.mock.calls[1]?.[1]).toEqual([HOUSEHOLD, VIEWER]);
    expect(query.mock.calls[1]?.[0]).toContain(`"shares_retirement_estimate" = true`);
  });

  it("a sharer outside the UK is left out as one who does not share, whoever they are", async () => {
    const household = [{ household_id: HOUSEHOLD, retirement_target_yearly_gbp: null }];
    for (const [mine, theirs, members] of [
      ["IE", "IE", []],
      ["GB", "IE", [{ userId: VIEWER, addedBy: "you", kept: null, workedOutAt: null }]],
      ["IE", "GB", [{ userId: OTHER, addedBy: "other", kept: null, workedOutAt: null }]],
    ] as const) {
      const { manager } = managerWith(household, [
        { user_id: VIEWER, country: mine, ...NONE_KEPT },
        { user_id: OTHER, country: theirs, ...NONE_KEPT },
      ]);
      expect(await householdRetirementSources(manager, VIEWER), `${mine} ${theirs}`).toEqual({
        householdId: HOUSEHOLD,
        targetYearlyGbp: null,
        members,
      });
    }
  });

  it("no target and no sharers: null and an empty list, nothing else", async () => {
    const { manager } = managerWith(
      [{ household_id: HOUSEHOLD, retirement_target_yearly_gbp: null }],
      [],
    );
    expect(await householdRetirementSources(manager, VIEWER)).toEqual({
      householdId: HOUSEHOLD,
      targetYearlyGbp: null,
      members: [],
    });
  });
});

/** One member row of the income comparison sources query. */
const member = (
  user_id: string,
  shares: boolean,
  country: string | null = null,
  slot = user_id === VIEWER ? 2 : 1,
) => ({
  household_id: HOUSEHOLD,
  user_id,
  slot,
  shares_income_comparison: shares,
  country,
});

describe("householdIncomeComparisonSources (E34 C6)", () => {
  it("null for a viewer in no household", async () => {
    const { manager } = managerReturning([]);
    expect(await householdIncomeComparisonSources(manager, VIEWER)).toBeNull();
  });

  it("the pair only when both members have switched the comparison on", async () => {
    const { manager, query } = managerReturning([member(VIEWER, true), member(OTHER, true)]);
    expect(await householdIncomeComparisonSources(manager, VIEWER)).toEqual({
      householdId: HOUSEHOLD,
      pair: { viewerId: VIEWER, otherId: OTHER, viewerSlot: 2, otherSlot: 1 },
    });
    // One statement: the viewer's own membership picks the household, and the rows are held.
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]?.[1]).toEqual([VIEWER]);
    expect(query.mock.calls[0]?.[0]).toContain(`WHERE v."user_id" = $1`);
    expect(query.mock.calls[0]?.[0]).toContain("FOR SHARE");
  });

  it("no pair when either switch is off, whichever it is", async () => {
    for (const [mine, theirs] of [
      [true, false],
      [false, true],
      [false, false],
    ] as const) {
      const { manager } = managerReturning([member(OTHER, theirs), member(VIEWER, mine)]);
      expect(await householdIncomeComparisonSources(manager, VIEWER), `${mine} ${theirs}`).toEqual({
        householdId: HOUSEHOLD,
        pair: null,
      });
    }
  });

  it("no pair when either member is outside the UK, with both switches on", async () => {
    for (const [mine, theirs] of [
      ["IE", "IE"],
      ["GB", "IE"],
      ["IE", "GB"],
    ] as const) {
      const { manager } = managerReturning([
        member(VIEWER, true, mine),
        member(OTHER, true, theirs),
      ]);
      expect(await householdIncomeComparisonSources(manager, VIEWER), `${mine} ${theirs}`).toEqual({
        householdId: HOUSEHOLD,
        pair: null,
      });
    }
  });

  it("no pair for a household of one, even with the switch on", async () => {
    const { manager } = managerReturning([member(VIEWER, true)]);
    expect(await householdIncomeComparisonSources(manager, VIEWER)).toEqual({
      householdId: HOUSEHOLD,
      pair: null,
    });
  });

  it("null when the rows do not include the viewer", async () => {
    const { manager } = managerReturning([member(OTHER, true)]);
    expect(await householdIncomeComparisonSources(manager, VIEWER)).toBeNull();
  });
});

const managerAnswering = (answers: Array<Array<object>>) => {
  let call = 0;
  const query = vi.fn(async (_sql: string, _params: Array<unknown>) => answers[call++] ?? []);
  const manager: EntityManager = Object.assign(Object.create(null), { query });
  return { manager, query };
};

describe("householdBudgetSources (E34 C5)", () => {
  it("is null when the viewer is in no household, and reads nothing else", async () => {
    const { manager, query } = managerAnswering([[]]);
    await expect(householdBudgetSources(manager, VIEWER)).resolves.toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("gives each member only their own shares, and drops one naming nobody in the household", async () => {
    const { manager } = managerAnswering([
      [{ household_id: HOUSEHOLD }],
      [
        { user_id: VIEWER, shares_housing_line: true },
        { user_id: OTHER, shares_housing_line: false },
      ],
      [
        { user_id: OTHER, budget_entry_id: "line-other" },
        { user_id: VIEWER, budget_entry_id: "line-viewer" },
        { user_id: "user_gone", budget_entry_id: "line-gone" },
      ],
      [{ user_id: OTHER, account_id: "account-other" }],
    ]);
    await expect(householdBudgetSources(manager, VIEWER)).resolves.toEqual([
      {
        userId: VIEWER,
        addedBy: "you",
        lines: new Set(["line-viewer", "housing"]),
        accountIds: new Set(),
      },
      {
        userId: OTHER,
        addedBy: "other",
        lines: new Set(["line-other"]),
        accountIds: new Set(["account-other"]),
      },
    ]);
  });

  it("rechecks the owner, income and housing in SQL, and locks nothing", async () => {
    const { manager, query } = managerAnswering([
      [{ household_id: HOUSEHOLD }],
      [{ user_id: VIEWER, shares_housing_line: false }],
    ]);
    await householdBudgetSources(manager, VIEWER);
    const sqls = query.mock.calls.map(([sql]) => sql);
    expect(sqls).toHaveLength(4);
    expect(sqls.join()).not.toMatch(/FOR (KEY )?SHARE|FOR UPDATE/);
    expect(sqls[2]).toContain(`b."user_id" = s."user_id"`);
    expect(sqls[2]).toContain(`b."is_income" = false`);
    expect(sqls[2]).toContain(`b."link_kind" IS DISTINCT FROM 'housing'`);
    expect(sqls[3]).toContain(`a."user_id" = s."user_id"`);
    expect(query.mock.calls.map(([, params]) => params)).toEqual([
      [VIEWER],
      [HOUSEHOLD, VIEWER],
      [HOUSEHOLD],
      [HOUSEHOLD],
    ]);
  });
});
