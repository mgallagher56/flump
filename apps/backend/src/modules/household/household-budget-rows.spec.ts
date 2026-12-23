// @vitest-environment node
import { IsNull } from "typeorm";
import type { EntityManager, EntityTarget } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { householdBudgetIn, readHouseholdBudget } from "./household-budget-rows";
import type { HouseholdBudgetSourceMember } from "./household-visibility";

const NOW = new Date("2026-12-22T12:00:00Z");
const YOU = "user_you";
const OTHER = "user_other";

const line = (id: string, fields: Partial<BudgetEntry>): BudgetEntry =>
  Object.assign(new BudgetEntry(), {
    id,
    name: id,
    category: "bills",
    amount: 0,
    frequency: "monthly",
    isIncome: false,
    isEssential: true,
    ownership: "sole",
    sharePercent: null,
    linkKind: null,
    linkAccountId: null,
    startMonth: null,
    endMonth: null,
    amountChanges: [],
    ...fields,
  });
const account = (id: string, fields: Partial<Account>): Account =>
  Object.assign(new Account(), {
    id,
    name: id,
    type: "Saving",
    balance: 0,
    isCurrent: true,
    currency: "GBP",
    ownership: "sole",
    ...fields,
  });

const home = (id: string, currency: string): Account =>
  account(id, { type: "Mortgage", balance: -90_000, monthlyContribution: 500, currency });

interface Saved {
  profile?: Partial<UserProfile>;
  accounts?: Array<Account>;
  lines?: Array<BudgetEntry>;
}
interface RepoOptions {
  where: { userId: string; closedOn?: unknown };
  select?: Record<string, boolean>;
}

/** A manager whose repositories answer by the user id asked for, and record what was asked. */
const managerWith = (saved: Record<string, Saved>) => {
  const calls: Array<{ entity: string } & RepoOptions> = [];
  const repo = (entity: string, rowsOf: (s: Saved | undefined) => Array<unknown>) => ({
    findOne: vi.fn(async (o: RepoOptions) => {
      calls.push({ entity, ...o });
      return rowsOf(saved[o.where.userId])[0] ?? null;
    }),
    find: vi.fn(async (o: RepoOptions) => {
      calls.push({ entity, ...o });
      return rowsOf(saved[o.where.userId]);
    }),
  });
  const repos = new Map<EntityTarget<unknown>, ReturnType<typeof repo>>([
    [UserProfile, repo("UserProfile", (s) => (s?.profile ? [s.profile] : []))],
    [Account, repo("Account", (s) => s?.accounts ?? [])],
    [BudgetEntry, repo("BudgetEntry", (s) => s?.lines ?? [])],
  ]);
  const manager: EntityManager = Object.assign(Object.create(null), {
    getRepository: (entity: EntityTarget<unknown>) => repos.get(entity),
  });
  return { manager, calls };
};

const source = (
  addedBy: "you" | "other",
  lines: Array<string> = [],
  accountIds: Array<string> = [],
): HouseholdBudgetSourceMember => ({
  userId: addedBy === "you" ? YOU : OTHER,
  addedBy,
  lines: new Set(lines),
  accountIds: new Set(accountIds),
});

/** The whole answer, with one euro at 80p for a caller in pounds and £1.25 for one in euros. */
const computeHouseholdBudget = async (...args: Parameters<typeof readHouseholdBudget>) => {
  const read = await readHouseholdBudget(...args);
  const perUnit = new Map(read.viewerCurrency === "GBP" ? [["EUR", 0.8]] : [["GBP", 1.25]]);
  const budget = householdBudgetIn(read, { currency: read.viewerCurrency, perUnit }, args[2]);
  return { budget, yours: read.yours, kept: read.kept };
};

describe("the shared budget's rows (E34 C5)", () => {
  it("reads only the housing facts and currency of a profile, never pay", async () => {
    const { manager, calls } = managerWith({});
    await computeHouseholdBudget(manager, [source("you"), source("other", ["x"])], NOW);
    expect(calls.map((c) => [c.entity, c.where.userId])).toEqual([
      ["UserProfile", YOU],
      ["Account", YOU],
      ["BudgetEntry", YOU],
      ["UserProfile", OTHER],
      ["Account", OTHER],
      ["BudgetEntry", OTHER],
    ]);
    for (const call of calls) {
      if (call.entity === "UserProfile") {
        expect(call.select).toEqual({
          housingStatus: true,
          monthlyHousingCost: true,
          currency: true,
        });
      }
    }
  });

  it("reads open accounts only, so one just closed counts nowhere", async () => {
    const { manager, calls } = managerWith({});
    await computeHouseholdBudget(manager, [source("you"), source("other", ["x"])], NOW);
    expect(calls.flatMap((c) => (c.entity === "Account" ? [c.where] : []))).toEqual([
      { userId: YOU, closedOn: IsNull() },
      { userId: OTHER, closedOn: IsNull() },
    ]);
  });

  it("never reads the other member's rows when they share nothing", async () => {
    const { manager, calls } = managerWith({ [OTHER]: { lines: [line("rent", { amount: 900 })] } });
    const { budget } = await computeHouseholdBudget(manager, [source("you"), source("other")], NOW);
    expect(calls.some((c) => c.where.userId === OTHER)).toBe(false);
    expect(budget.totalMonthly).toBe(0);
    expect(budget.breathingRoomMissing).toBe("both");
  });

  it("counts shared items only: an unshared line or account changes no figure", async () => {
    const { manager } = managerWith({
      [YOU]: {
        lines: [line("water", { amount: 40 }), line("secret", { amount: 500 })],
        accounts: [account("mine", { balance: 100 }), account("hidden", { balance: 9000 })],
      },
      [OTHER]: {
        profile: { housingStatus: "renting", monthlyHousingCost: 760 },
        // Their only saved line is pay: Budget still adds the housing line, and pay goes nowhere.
        lines: [line("pay", { category: "income", isIncome: true, amount: 4321 })],
        accounts: [account("theirs", { balance: 1500 }), account("theirs-2", { balance: 8000 })],
      },
    });
    const { budget, yours } = await computeHouseholdBudget(
      manager,
      [source("you", ["water"], ["mine"]), source("other", ["housing", "pay"], ["theirs"])],
      NOW,
    );
    // By hand: 40 + 760 = 800 a month; 100 + 1,500 = 1,600; 1,600 / 800 = 2 months.
    expect(budget.lines.map((l) => [l.addedBy, l.line, l.monthly])).toEqual([
      ["you", "water", 40],
      ["other", "housing", 760],
    ]);
    expect(budget.breathingRoom).toMatchObject({
      months: 2,
      moneyToDrawOn: 1600,
      monthlyEssentials: 800,
    });
    expect(JSON.stringify({ budget, yours })).not.toMatch(/pay|4321/);
    expect(yours.map((l) => [l.line, l.shared])).toEqual([
      ["water", true],
      ["secret", false],
    ]);
  });

  it("a shared line linked to an unshared account still shows that account's monthly amount", async () => {
    const { manager } = managerWith({
      [OTHER]: {
        lines: [line("saver", { category: "savings", linkKind: "savings", linkAccountId: "acc" })],
        accounts: [account("acc", { balance: 7000, monthlyContribution: 125 })],
      },
    });
    const { budget } = await computeHouseholdBudget(
      manager,
      [source("you"), source("other", ["saver"])],
      NOW,
    );
    expect(budget.totalMonthly).toBe(125);
    // The account itself is not shared, so its £7,000 is drawn on nowhere.
    expect(budget.breathingRoom).toBeNull();
    expect(budget.breathingRoomMissing).toBe("both");
  });

  it("keeps a housing share stoppable when no line reads the saved rent", async () => {
    const { manager } = managerWith({ [YOU]: { lines: [line("water", { amount: 40 })] } });
    const { budget, yours } = await computeHouseholdBudget(
      manager,
      [source("you", ["housing"])],
      NOW,
    );
    expect(budget.lines).toEqual([]);
    expect(yours.map((l) => [l.line, l.monthly, l.shared])).toEqual([
      ["housing", null, true],
      ["water", 40, false],
    ]);
  });

  it("lists the caller's ended line only while it is still shared", async () => {
    const { manager } = managerWith({
      [YOU]: {
        lines: [
          line("ended-shared", { amount: 10, endMonth: "2026-10" }),
          line("ended", { amount: 10, endMonth: "2026-10" }),
          line("later", { amount: 10, startMonth: "2027-02" }),
        ],
      },
    });
    const { budget, yours } = await computeHouseholdBudget(
      manager,
      [source("you", ["ended-shared"])],
      NOW,
    );
    expect(budget.lines).toEqual([]);
    expect(yours.map((l) => [l.line, l.monthly, l.shared])).toEqual([
      ["ended-shared", null, true],
      ["later", null, false],
    ]);
  });

  describe("in two currencies", () => {
    const pounds = {
      lines: [line("water", { amount: 40 })],
      accounts: [account("mine", { balance: 800 })],
    };
    const euros = {
      profile: { housingStatus: "renting", monthlyHousingCost: 900, currency: "EUR" },
      lines: [
        line("groceries", { category: "expenses", amount: 30, frequency: "weekly" }),
        line("secret", { amount: 77 }),
      ],
      accounts: [
        account("theirs", { balance: 2000, currency: "EUR" }),
        account("loan", {
          type: "Loan",
          balance: -500,
          monthlyContribution: 50,
          currency: "EUR",
        }),
      ],
    } satisfies Saved;
    const sharedByOther = [
      ["housing", "groceries"],
      ["theirs", "loan"],
    ] as const;

    it("converts every shared cost, balance and minimum payment, then adds", async () => {
      const { manager } = managerWith({ [YOU]: pounds, [OTHER]: euros });
      const { budget, kept } = await computeHouseholdBudget(
        manager,
        [
          source("you", ["water"], ["mine"]),
          source("other", [...sharedByOther[0]], [...sharedByOther[1]]),
        ],
        NOW,
      );
      // €900 x 0.8 = 720. €30 a week is £24: 24 x 52 / 12 = 104 (€130 a month).
      expect(budget.lines.map((l) => [l.line, l.monthly, l.original])).toEqual([
        ["water", 40, null],
        ["groceries", 104, { amount: 130, currency: "EUR" }],
        ["housing", 720, { amount: 900, currency: "EUR" }],
      ]);
      expect(budget.totalMonthly).toBe(864);
      // 800 + 2,000 x 0.8 = 2,400; 864 + 50 x 0.8 = 904; 2,400 / 904 = 2.65, so 2.7.
      expect(budget.breathingRoom).toMatchObject({
        months: 2.7,
        moneyToDrawOn: 2400,
        monthlyEssentials: 904,
      });
      expect(kept).toEqual(["EUR", "GBP"]);
      expect(JSON.stringify(budget)).not.toMatch(/secret|77/);
    });

    it("gives the other person the same budget in their own currency", async () => {
      const { manager } = managerWith({ [YOU]: euros, [OTHER]: pounds });
      const { budget } = await computeHouseholdBudget(
        manager,
        [source("you", ["housing"]), source("other", ["water"], ["mine"])],
        NOW,
      );
      // €900 as kept; £40 x 1.25 = 50; £800 x 1.25 = 1,000.
      expect(budget.lines.map((l) => [l.line, l.monthly, l.original])).toEqual([
        ["housing", 900, null],
        ["water", 50, { amount: 40, currency: "GBP" }],
      ]);
      expect(budget.breathingRoom).toMatchObject({ moneyToDrawOn: 1000, monthlyEssentials: 950 });
    });

    it("converts a shared account and a linked line kept in euros by someone in pounds", async () => {
      const { manager } = managerWith({
        [OTHER]: {
          lines: [
            line("rent", { amount: 100 }),
            line("saver", { category: "savings", linkKind: "savings", linkAccountId: "acc" }),
          ],
          accounts: [account("acc", { balance: 1000, monthlyContribution: 125, currency: "EUR" })],
        },
      });
      const { budget, kept } = await computeHouseholdBudget(
        manager,
        [source("you"), source("other", ["rent", "saver"], ["acc"])],
        NOW,
      );
      expect(budget.lines.map((l) => [l.line, l.monthly, l.original])).toEqual([
        ["rent", 100, null],
        ["saver", 100, { amount: 125, currency: "EUR" }],
      ]);
      expect(budget.breathingRoom?.moneyToDrawOn).toBe(800);
      expect(kept).toEqual(["EUR", "GBP"]);
    });

    it("converts each of two mortgages in the housing line, with no one original amount", async () => {
      const { manager } = managerWith({
        [OTHER]: {
          profile: { housingStatus: "mortgage" },
          lines: [line("water", { amount: 1 })],
          accounts: [home("first", "GBP"), home("second", "EUR")],
        },
      });
      const { budget, kept } = await computeHouseholdBudget(
        manager,
        [source("you"), source("other", ["housing"])],
        NOW,
      );
      // 500 + 500 x 0.8.
      expect(budget.lines.map((l) => [l.monthly, l.original])).toEqual([[900, null]]);
      expect(kept).toEqual(["EUR", "GBP"]);
    });

    it("gives the caller's own housing in two currencies no amount, never the two added", async () => {
      const { manager } = managerWith({
        [YOU]: {
          profile: { housingStatus: "mortgage" },
          lines: [line("water", { amount: 1 })],
          accounts: [home("first", "GBP"), home("second", "EUR")],
        },
      });
      const { yours } = await computeHouseholdBudget(manager, [source("you")], NOW);
      expect(yours.find((l) => l.line === "housing")).toMatchObject({
        monthly: null,
        severalCurrencies: true,
      });
      expect(yours.find((l) => l.line === "water")).toMatchObject({ severalCurrencies: false });
    });

    it.each([
      ["savings account", { balance: 2000 }, 1600, 100],
      // Its payment is an estimate: 2.5% of 4,000 x 0.8 is 80, so 180 with the water.
      ["debt", { type: "Credit Card", balance: -4000 }, 500, 180],
      // 2.5% of 1,000 x 0.8 is 20, so the floor of 25 applies, in pounds.
      ["small debt", { type: "Credit Card", balance: -1000 }, 500, 125],
    ] satisfies Array<[string, Partial<Account>, number, number]>)(
      "needs a rate when only a shared %s is in euros, and gives no figure without one",
      async (_, fields, moneyToDrawOn, monthlyEssentials) => {
        const { manager } = managerWith({
          [OTHER]: {
            lines: [line("water", { amount: 100 })],
            accounts: [
              account("euros", { ...fields, currency: "EUR" }),
              ...("type" in fields ? [account("pounds", { balance: 500 })] : []),
            ],
          },
        });
        const sources = [source("you"), source("other", ["water"], ["euros", "pounds"])];
        const { budget, kept } = await computeHouseholdBudget(manager, sources, NOW);
        expect(kept).toEqual(["EUR", "GBP"]);
        expect(budget.breathingRoom?.moneyToDrawOn).toBe(moneyToDrawOn);
        expect(budget.breathingRoom?.monthlyEssentials).toBe(monthlyEssentials);
        const read = await readHouseholdBudget(manager, sources, NOW);
        expect(() => householdBudgetIn(read, { currency: "GBP", perUnit: new Map() }, NOW)).toThrow(
          "Exchange rates are not available",
        );
      },
    );

    it("names no currency of an item that is not shared or not counted", async () => {
      const { manager } = managerWith({
        [OTHER]: {
          lines: [
            line("water", { amount: 40 }),
            line("saver", { category: "savings", linkKind: "savings", linkAccountId: "hidden" }),
          ],
          accounts: [
            account("hidden", { balance: 1, monthlyContribution: 5, currency: "EUR" }),
            // Shared, but a home is in no figure here.
            account("home", { type: "Property", balance: 9, currency: "EUR" }),
          ],
        },
      });
      const { kept } = await computeHouseholdBudget(
        manager,
        [source("you"), source("other", ["water"], ["home"])],
        NOW,
      );
      expect(kept).toEqual(["GBP"]);
    });

    it("keeps the caller's own lines in the currency they are kept in", async () => {
      const { manager } = managerWith({
        [YOU]: {
          lines: [
            line("water", { amount: 40 }),
            line("saver", { category: "savings", linkKind: "savings", linkAccountId: "acc" }),
          ],
          accounts: [account("acc", { monthlyContribution: 125, currency: "EUR" })],
        },
      });
      const { yours } = await computeHouseholdBudget(manager, [source("you", ["saver"])], NOW);
      expect(yours.map((l) => [l.line, l.monthly, l.currency, l.shared])).toEqual([
        ["water", 40, "GBP", false],
        ["saver", 125, "EUR", true],
      ]);
    });
  });
});
