// @vitest-environment node
import { IsNull } from "typeorm";
import type { EntityManager, EntityTarget } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { computeHouseholdBudget } from "./household-budget-rows";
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

describe("computeHouseholdBudget (E34 C5)", () => {
  it("reads only the housing facts of a profile, never pay", async () => {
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
        expect(call.select).toEqual({ housingStatus: true, monthlyHousingCost: true });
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
});
