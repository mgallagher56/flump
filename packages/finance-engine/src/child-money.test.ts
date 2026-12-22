import { describe, expect, it } from "vite-plus/test";
import { selectAccountGroups } from "./account-balance.js";
import { accountCategory } from "./account-category.js";
import {
  accountFieldSet,
  accountFieldsFromValues,
  accountFormFromSaved,
  accountFormIsChildMoney,
  accountFormToSend,
  accountKindOptions,
  newAccountForm,
  SAVINGS_SUBTYPE_OPTIONS,
  withAccountType,
} from "./account-form.js";
import { buildFlumpAiContextPack } from "./ai-context-pack.js";
import { buildCheckInRows, buildCheckInSteps, selectSavedNetWorthSeries } from "./check-in.js";
import { canAccountBeJoint } from "./joint-share.js";
import {
  DEFAULT_NET_WORTH_BASIS,
  joinNetWorthLeftOut,
  netWorthLeftOutNote,
} from "./net-worth-basis.js";
import { selectIsaAllowanceUsed } from "./picture/selectors/isa-allowance-used.js";
import { selectNetWorth } from "./picture/selectors/portfolio-totals.js";
import { selectSavingsTotals } from "./picture/selectors/savings-totals.js";
import { PortfolioSnapshot } from "./portfolio.js";
import { DEFAULT_FINANCIAL_BASELINE } from "./profile.js";
import { buildRetirementPlanInput } from "./retirement-input.js";
import { doesAccountCountTowardsRetirement } from "./retirement.js";
import { selectSavingsGoals } from "./savings-goals.js";
import { selectSavingsPage } from "./savings-page.js";
import { selectDebtsOverTime, selectHoldingsOverTime } from "./snapshot-holdings.js";

/**
 * One household, worked by hand: £1,000 current, £5,000 in the parent's cash ISA and two accounts
 * for a child, £2,000 (a Junior ISA) and £3,000 (investments).
 * The person's own: 1,000 + 5,000 = £6,000. With the child's counted: 6,000 + 2,000 + 3,000 = £11,000.
 */
const household = (childMoney: boolean) => [
  { id: "cur", name: "Current", type: "Current", balance: 1000 },
  {
    id: "isa",
    name: "Cash ISA",
    type: "Saving",
    accountSubtype: "cash_isa",
    balance: 5000,
    monthlyContribution: 100,
  },
  {
    id: "jisa",
    name: "For Sam",
    type: "Saving",
    accountSubtype: childMoney ? "junior_isa" : "easy_access",
    balance: 2000,
    monthlyContribution: 50,
    childMoney,
  },
  { id: "inv", name: "Sam's fund", type: "Investment", balance: 3000, childMoney },
];

/** Recorded months: October 900 + 4,900 + 1,950 + 2,900, November as the balances above. */
const details = [
  { accountId: "cur", year: 2026, month: 10, value: 900 },
  { accountId: "isa", year: 2026, month: 10, value: 4900 },
  { accountId: "jisa", year: 2026, month: 10, value: 1950 },
  { accountId: "inv", year: 2026, month: 10, value: 2900 },
  { accountId: "cur", year: 2026, month: 11, value: 1000 },
  { accountId: "isa", year: 2026, month: 11, value: 5000 },
  { accountId: "jisa", year: 2026, month: 11, value: 2000 },
  { accountId: "inv", year: 2026, month: 11, value: 3000 },
];

const basis = DEFAULT_NET_WORTH_BASIS;
const page = (childMoney: boolean) =>
  selectSavingsPage({
    accounts: household(childMoney),
    details: [],
    savingsBalance: selectSavingsTotals(new PortfolioSnapshot(household(childMoney))).balance,
    savingsBalanceWorking: null,
    isaAllowanceUsed: null,
    isaAllowanceWorking: null,
  });

const send = (
  opened: ReturnType<typeof accountFormFromSaved>,
  current: ReturnType<typeof accountFormFromSaved>,
  editing = true,
) => accountFormToSend({ editing, opened, current, linkedAccountId: "" });
const values = (ukRules: boolean) =>
  accountKindOptions(SAVINGS_SUBTYPE_OPTIONS, null, { ukRules }).map((o) => o.value);
const worth = (childMoney: boolean) =>
  selectSavedNetWorthSeries(household(childMoney), details, "2026-11", basis).map(
    (p) => p.netWorth,
  );

describe("whose money an account is", () => {
  it("is a child's only for a marked savings or investment account", () => {
    expect(accountCategory({ type: "Saving", childMoney: true })).toBe("childSavings");
    expect(accountCategory({ type: "Investment", childMoney: true })).toBe("childSavings");
    expect(accountCategory({ type: "Saving", childMoney: false })).toBe("savings");
    expect(accountCategory({ type: "Investment" })).toBe("investments");
    expect(accountCategory({ type: "Saving", childMoney: null })).toBe("savings");
  });

  it("means nothing on any other type", () => {
    expect(accountCategory({ type: "Current", childMoney: true })).toBe("cash");
    expect(accountCategory({ type: "Pension", childMoney: true })).toBe("pensions");
    expect(accountCategory({ type: "Mortgage", childMoney: true })).toBe("mortgages");
  });
});

describe("net worth", () => {
  it("leaves marked accounts out, and counts them again once the mark is off", () => {
    const marked = selectNetWorth(new PortfolioSnapshot(household(true)), basis);
    expect(marked.netWorth).toBe(6000);
    expect(marked.totalAssets).toBe(6000);
    expect(marked.leftOut).toEqual(["childSavings"]);
    const unmarked = selectNetWorth(new PortfolioSnapshot(household(false)), basis);
    expect(unmarked.netWorth).toBe(11_000);
    expect(unmarked.leftOut).toEqual([]);
  });

  it("cannot be brought in by any net worth choice", () => {
    const all = { countProperty: true, countStudentLoan: true, countPension: true };
    const totals = selectNetWorth(new PortfolioSnapshot(household(true)), { ...basis, ...all });
    expect(totals.netWorth).toBe(6000);
  });

  it("moves the same amount in every past month", () => {
    // October 900 + 4,900 = 5,800, November 6,000; with the child's 1,950 + 2,900 more, 10,650.
    expect(worth(true)).toEqual([5800, 6000]);
    expect(worth(false)).toEqual([10_650, 11_000]);
  });

  it("splits what is owned without the child's money, and says so in the working", () => {
    const series = selectSavedNetWorthSeries(household(true), details, "2026-11", basis);
    const held = selectHoldingsOverTime(series, household(true), ["childSavings"]);
    expect(held.latest?.total).toBe(6000);
    expect(held.latest?.amounts.savings).toBe(5000);
    expect(held.latest?.amounts.investments).toBe(0);
    expect(held.working?.notes).toContain("Children's savings are not included.");
    // What is owed has nothing to say about savings.
    const owed = selectDebtsOverTime(series, household(true), ["childSavings"]);
    expect(owed.working?.notes ?? []).not.toContain("Children's savings are not included.");
  });

  it("never calls the child's money a choice the person made", () => {
    expect(netWorthLeftOutNote([])).toBeNull();
    expect(netWorthLeftOutNote(["childSavings"])).toBe("Children's savings are not included.");
    expect(netWorthLeftOutNote(["pension"])).toBe(
      "Accounts you have chosen not to count (pension) are left out.",
    );
    expect(netWorthLeftOutNote(["pension", "childSavings"])).toBe(
      "Accounts you have chosen not to count (pension) are left out. Children's savings are not included.",
    );
  });
});

describe("the accounts list", () => {
  it("lists a child's accounts by type, savings before investments, whatever their saved order", () => {
    const groups = selectAccountGroups([...household(true)].reverse(), ["childSavings"]);
    expect(groups.children.map((a) => a.id)).toEqual(["jisa", "inv"]);
  });

  it("names them in what net worth leaves out", () => {
    expect(joinNetWorthLeftOut(["childSavings"])).toBe("children's savings");
  });

  it("never offers a child's investments to the retirement plan", () => {
    const offered = [true, false].map((childMoney) => {
      const built = buildRetirementPlanInput({
        plan: {
          retirementAge: 65,
          planToAge: 85,
          target: null,
          statePensionAge: null,
          statePensionAnnualForecastGbp: null,
          statePensionQualifyingYears: null,
        },
        birthYear: 1981,
        now: new Date("2026-11-17T12:00:00Z"),
        accounts: household(childMoney),
      });
      return built.ok ? built.countableAccounts.map((a) => a.id) : null;
    });
    expect(offered).toEqual([["isa"], ["isa", "jisa", "inv"]]);
  });

  it("puts marked accounts in their own group with their own total", () => {
    const groups = selectAccountGroups(household(true), ["childSavings"]);
    expect(groups.own.map((a) => a.id)).toEqual(["cur", "isa"]);
    expect(groups.children.map((a) => a.id)).toEqual(["jisa", "inv"]);
    expect(groups.childrenTotal).toBe(5000);
    expect(groups.notCounted).toEqual([]);
    expect(groups.owe).toEqual([]);
  });

  it("keeps a marked account in its group when its balance is below zero or unknown", () => {
    const groups = selectAccountGroups(
      [
        { id: "a", type: "Saving", childMoney: true, balance: -20 },
        { id: "b", type: "Saving", childMoney: true, balance: null },
      ],
      ["childSavings"],
    );
    expect(groups.children).toHaveLength(2);
    expect(groups.childrenTotal).toBe(-20);
    expect(groups.owe).toEqual([]);
  });
});

describe("the savings page and goals", () => {
  it("keeps the child's money out of the person's totals and lists it apart", () => {
    const marked = page(true);
    expect(marked.total).toBe(5000);
    expect(marked.monthly).toBe(100);
    expect(marked.accounts.map((a) => a.id)).toEqual(["isa"]);
    expect(marked.childAccounts.map((a) => a.id)).toEqual(["jisa", "inv"]);
    expect(marked.childTotal).toBe(5000);
    expect(marked.savedAccounts).toHaveLength(3);
    const unmarked = page(false);
    expect(unmarked.total).toBe(10_000);
    expect(unmarked.monthly).toBe(150);
    expect(unmarked.childAccounts).toEqual([]);
    expect(unmarked.childTotal).toBe(0);
  });

  it("measures a goal on a child's account but never spends it from the person's savings", () => {
    const goals = selectSavingsGoals({
      accounts: household(true),
      details: [],
      goals: [
        { id: "g1", accountId: "jisa", targetAmount: 4000 },
        { id: "g2", accountId: "isa", targetAmount: 1000 },
      ],
      today: { month: 11, year: 2026 },
    });
    const child = goals.goals.find((g) => g.id === "g1");
    expect(child?.percent).toBe(50);
    expect(child?.afterToday).toBeNull();
    expect(child?.afterAtReach).toBeNull();
    // Only the person's own goal comes off their £5,000: 5,000 - 1,000.
    expect(goals.afterAllToday).toBe(4000);
  });

  it("uses none of the person's ISA allowance", () => {
    // 6 April to 19 November is 8 months of paying in: 8 x £100. A marked ISA of any kind adds none.
    const today = new Date(2026, 10, 19);
    const childs = [
      { type: "Saving", accountSubtype: "junior_isa", monthlyContribution: 50, childMoney: true },
      { type: "Saving", accountSubtype: "cash_isa", monthlyContribution: 50, childMoney: true },
    ];
    expect(selectIsaAllowanceUsed([...household(true), ...childs], today)).toBe(800);
  });
});

describe("retirement, the check-in and the AI pack", () => {
  it("never counts a child's money towards retirement, whatever was chosen", () => {
    expect(doesAccountCountTowardsRetirement({ type: "Saving" })).toBe(true);
    expect(doesAccountCountTowardsRetirement({ type: "Saving", childMoney: true })).toBe(false);
    expect(
      doesAccountCountTowardsRetirement({
        type: "Investment",
        childMoney: true,
        countsTowardsRetirement: true,
      }),
    ).toBe(false);
  });

  it("still asks for the balance each month, marked as outside net worth", () => {
    const steps = buildCheckInSteps(household(true), details, "2026-11");
    expect(steps.map((s) => [s.accountId, s.childMoney])).toEqual(
      expect.arrayContaining([
        ["isa", false],
        ["jisa", true],
        ["inv", true],
      ]),
    );
    const rows = buildCheckInRows(household(true), details, "2026-11", "2026-11", basis);
    expect(rows.find((r) => r.accountId === "jisa")?.outsideNetWorth).toBe(true);
    expect(rows.find((r) => r.accountId === "isa")?.outsideNetWorth).toBe(false);
  });

  it("says whose money it is in the pack's account names, and leaves it out of the pack's totals", () => {
    const pack = buildFlumpAiContextPack({
      netWorthBasis: basis,
      baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "u" },
      accounts: household(true),
    });
    const childs = pack.portfolio.accounts.filter((a) => a.name.includes("a child's money"));
    expect(childs.map((a) => a.nominalBalance)).toEqual([2000, 3000]);
    expect(pack.portfolio.netWorth).toBe(6000);
    // The v1 pack's closed list: installed apps refuse a value they do not know.
    expect(pack.portfolio.netWorthLeavesOut).toEqual([]);
  });
});

const read = (value: string | null) =>
  accountFieldsFromValues((key) => (key === "childMoney" ? value : null));

describe("the account form", () => {
  const saved = { id: "a", name: "For Sam", type: "Saving", balance: 100 };

  it("offers the switch for savings and investments only", () => {
    expect(accountFieldSet({ type: "Saving" }).childMoney).toEqual({ fixedOn: false });
    expect(accountFieldSet({ type: "Investment" }).childMoney).toEqual({ fixedOn: false });
    expect(accountFieldSet({ type: "Current" }).childMoney).toBeNull();
    expect(accountFieldSet({ type: "Pension" }).childMoney).toBeNull();
  });

  it("holds the switch on for a Junior ISA, which cannot be joint", () => {
    const junior = { type: "Saving", accountSubtype: "junior_isa" };
    expect(accountFieldSet(junior).childMoney).toEqual({ fixedOn: true });
    expect(accountFormIsChildMoney({ ...junior, childMoney: false })).toBe(true);
    expect(canAccountBeJoint({ name: "For Sam", ...junior })).toBe(false);
  });

  it("offers a Junior ISA under UK rules only", () => {
    expect(values(true)).toContain("junior_isa");
    expect(values(false)).not.toContain("junior_isa");
  });

  it("sends the mark when it changes, either way, and nothing when it does not", () => {
    const off = accountFormFromSaved(saved);
    const on = accountFormFromSaved({ ...saved, childMoney: true });
    expect(send(off, { ...off, childMoney: true })).toEqual({ childMoney: "true" });
    expect(send(on, { ...on, childMoney: false })).toEqual({ childMoney: "false" });
    expect(send(off, off)).toEqual({});
    expect(send(on, on)).toEqual({});
  });

  it("sends the mark with a change to Junior ISA", () => {
    const off = accountFormFromSaved(saved);
    expect(send(off, { ...off, accountSubtype: "junior_isa" })).toEqual({
      accountSubtype: "junior_isa",
      childMoney: "true",
    });
  });

  it("never posts it for a type that cannot be a child's, and says nothing on arriving at one that can", () => {
    const on = accountFormFromSaved({ ...saved, childMoney: true });
    expect(send(on, withAccountType(on, "Current"))).not.toHaveProperty("childMoney");
    const current = accountFormFromSaved({ ...saved, type: "Current" });
    expect(send(current, withAccountType(current, "Saving"))).toEqual({ type: "Saving" });
  });

  it("adds an account with the mark only when it is on", () => {
    const blank = { ...newAccountForm({ initialType: "Saving", initialName: "For Sam" }) };
    expect(send(blank, blank, false)).not.toHaveProperty("childMoney");
    expect(send(blank, { ...blank, childMoney: true }, false)).toMatchObject({
      childMoney: "true",
    });
  });

  it("reads the posted mark back as yes or no", () => {
    expect(read("true")).toEqual({ childMoney: true });
    expect(read("false")).toEqual({ childMoney: false });
    expect(read(null)).toEqual({});
  });
});
