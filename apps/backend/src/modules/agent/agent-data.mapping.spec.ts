import { randomUUID } from "node:crypto";
import { getRepositoryToken } from "@nestjs/typeorm";
import { IsNull, Not } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { Transaction } from "../../entities/transaction.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { agentDataWith } from "../../testing/agent-data";
import { UserProfileService } from "../profile/user-profile.service";
import { FinancialPictureService } from "./financial-picture.service";

interface Fakes {
  taxRows?: ReadonlyArray<object>;
  transactions?: ReadonlyArray<object>;
  accounts?: ReadonlyArray<object>;
  planRow?: object | null;
  profileRow?: object | null;
  workRows?: ReadonlyArray<object>;
  workTotal?: number;
  budgetRows?: ReadonlyArray<object>;
  budgetTotal?: number;
  invoiceRows?: ReadonlyArray<object>;
  settingsRow?: object | null;
  goalRows?: ReadonlyArray<object>;
  loaded?: object;
  queries?: ReadonlyArray<ReadonlyArray<object>>;
  areaOn?: boolean;
}

async function build(fakes: Fakes = {}) {
  const results = [...(fakes.queries ?? [])];
  const qb = {
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    getMany: vi.fn(async () => [...(fakes.taxRows ?? [])]),
  };
  const spies = {
    qb,
    transactionFind: vi.fn(async () => [...(fakes.transactions ?? [])]),
    accountFind: vi.fn(async () => [...(fakes.accounts ?? [])]),
    query: vi.fn(async (_sql: string, _params: Array<unknown>) => [...(results.shift() ?? [])]),
    planFind: vi.fn(async () => fakes.planRow ?? null),
    load: vi.fn(async () => fakes.loaded),
    workFindAndCount: vi.fn(async () => [[...(fakes.workRows ?? [])], fakes.workTotal ?? 0]),
    workFind: vi.fn(async () => [...(fakes.workRows ?? [])]),
    budgetFindAndCount: vi.fn(async () => [[...(fakes.budgetRows ?? [])], fakes.budgetTotal ?? 0]),
    budgetFind: vi.fn(async () => [...(fakes.budgetRows ?? [])]),
    invoiceFind: vi.fn(async () => [[...(fakes.invoiceRows ?? [])], 9]),
    settingsFind: vi.fn(async () => fakes.settingsRow ?? null),
    goalFind: vi.fn(async () => [...(fakes.goalRows ?? [])]),
    profileFind: vi.fn(async () => fakes.profileRow ?? null),
    isEnabled: vi.fn(async () => fakes.areaOn ?? true),
  };
  const service = await agentDataWith([
    [getRepositoryToken(TaxRecord), { createQueryBuilder: () => qb }],
    [getRepositoryToken(Transaction), { find: spies.transactionFind }],
    [UserProfileService, {}],
    [getRepositoryToken(Account), { find: spies.accountFind }],
    [getRepositoryToken(AccountDetail), { query: spies.query }],
    [getRepositoryToken(RetirementPlan), { findOne: spies.planFind }],
    [FinancialPictureService, { load: spies.load }],
    [
      getRepositoryToken(WorkLogEntry),
      { findAndCount: spies.workFindAndCount, find: spies.workFind },
    ],
    [
      getRepositoryToken(BudgetEntry),
      { findAndCount: spies.budgetFindAndCount, find: spies.budgetFind },
    ],
    [getRepositoryToken(Invoice), { findAndCount: spies.invoiceFind }],
    [getRepositoryToken(InvoicingSettings), { findOne: spies.settingsFind }],
    [getRepositoryToken(AccountGoal), { find: spies.goalFind }],
    [getRepositoryToken(UserProfile), { findOne: spies.profileFind }],
    [FeatureStatesService, { isEnabled: spies.isEnabled }],
  ]);
  return { service, ...spies };
}

const NOTHING = { balances: [], total: 0 };
const WHEN = new Date("2026-03-04T05:06:07.008Z");

describe("account reads", () => {
  const select = {
    id: true,
    name: true,
    type: true,
    childMoney: true,
    heldBefore: true,
    balance: true,
    interestRate: true,
    monthlyContribution: true,
    termMonths: true,
    fixedRateEndDate: true,
    currency: true,
    isCurrent: true,
    closedOn: true,
    ownership: true,
    sharePercent: true,
    repaymentType: true,
    promoZeroPercentUntil: true,
    createdAt: true,
  };

  it("returns every saved field, with numbers for money and nulls for what is unset", async () => {
    const set = {
      id: "a1",
      name: "Child saver",
      type: "Saving",
      childMoney: true,
      heldBefore: true,
      balance: "120.25",
      interestRate: "4.5",
      monthlyContribution: "30",
      termMonths: 24,
      fixedRateEndDate: "2027-01-02",
      currency: "EUR",
      isCurrent: false,
      closedOn: "2026-02-03",
      ownership: "joint",
      sharePercent: 35,
      repaymentType: "repayment",
      promoZeroPercentUntil: "2026-09-10",
    };
    const unset = {
      id: "a2",
      name: "Plain",
      type: "Current",
      balance: "7",
      termMonths: null,
      fixedRateEndDate: null,
      currency: "GBP",
      ownership: "sole",
      sharePercent: null,
    };
    const { service } = await build({ accounts: [set, unset] });
    expect(await service.getAccounts("u1")).toStrictEqual([
      { ...set, balance: 120.25, interestRate: 4.5, monthlyContribution: 30 },
      {
        ...unset,
        childMoney: false,
        heldBefore: false,
        balance: 7,
        interestRate: null,
        monthlyContribution: null,
        isCurrent: true,
        closedOn: null,
        repaymentType: null,
        promoZeroPercentUntil: null,
      },
    ]);
  });

  it.each([
    ["getAccounts", IsNull()],
    ["getClosedAccounts", Not(IsNull())],
  ] as const)("%s reads the caller's rows, oldest first", async (method, closedOn) => {
    const { service, accountFind } = await build();
    await service[method]("u1");
    expect(accountFind.mock.calls).toEqual([
      [{ where: { userId: "u1", closedOn }, select, order: { createdAt: "ASC" } }],
    ]);
  });
});

describe("getBalances", () => {
  const range = { from: "2025-03", to: "2025-03", limit: 10 };

  it.each([
    ["from after to", { from: "2025-04", to: "2025-03" }],
    ["an unreadable from", { from: "x", to: "2025-03" }],
    ["an unreadable to", { from: "2025-03", to: "x" }],
    ["no account ids", { accountIds: [] }],
    ["only ids that are not ids", { accountIds: ["nope"] }],
  ])("answers %s with nothing and runs no query", async (_name, over) => {
    const { service, query } = await build();
    expect(await service.getBalances("u1", { ...range, ...over })).toStrictEqual(NOTHING);
    expect(query).not.toHaveBeenCalled();
  });

  it("reads one month when from equals to, for every open account", async () => {
    const { service, query } = await build();
    expect(await service.getBalances("u1", range)).toStrictEqual(NOTHING);
    // March 2025 is 2025 * 12 + 2 = 24302.
    expect(query.mock.calls[0]?.[1]).toStrictEqual(["u1", 24_302, 24_302, 10]);
    expect(query.mock.calls[0]?.[0]).toContain(
      'WHERE d."user_id" = $1 AND a."closed_on" IS NULL AND (d."year" * 12 + d."month" - 1) BETWEEN $2 AND $3',
    );
    expect(query.mock.calls[0]?.[0]).not.toContain("ANY(");
  });

  it("narrows to the distinct real ids, in lower case, as the fifth parameter", async () => {
    const id = randomUUID();
    const { service, query } = await build();
    await service.getBalances("u1", {
      ...range,
      accountIds: [id.toUpperCase(), "junk", id.toUpperCase()],
    });
    expect(query.mock.calls[0]?.[1]).toStrictEqual(["u1", 24_302, 24_302, 10, [id]]);
    expect(query.mock.calls[0]?.[0]).toContain('AND d."account_id" = ANY($5::uuid[])');
  });

  it.each([
    [0, 1],
    [Number.NaN, 1],
    [-4, 1],
    [2.9, 2],
    [499, 499],
    [500, 500],
    [501, 500],
  ])("turns a limit of %s into %s", async (limit, bounded) => {
    const { service, query } = await build();
    await service.getBalances("u1", { ...range, limit });
    expect(query.mock.calls[0]?.[1][3]).toBe(bounded);
  });

  it("maps rows whether the driver gives text or numbers, with the full count", async () => {
    const { service } = await build({
      queries: [
        [
          {
            id: 4,
            accountId: "a1",
            year: 2025,
            month: 3,
            value: 10.5,
            source: "manual",
            updatedAt: WHEN,
            total: 7,
          },
          {
            id: "5",
            accountId: "a2",
            year: "2025",
            month: "4",
            value: "-3.25",
            source: "connected",
            updatedAt: "2026-01-02T03:04:05Z",
            total: "7",
          },
        ],
      ],
    });
    expect(await service.getBalances("u1", range)).toStrictEqual({
      balances: [
        {
          id: "4",
          accountId: "a1",
          year: 2025,
          month: 3,
          value: 10.5,
          source: "manual",
          updatedAt: "2026-03-04T05:06:07.008Z",
        },
        {
          id: "5",
          accountId: "a2",
          year: 2025,
          month: 4,
          value: -3.25,
          source: "connected",
          updatedAt: "2026-01-02T03:04:05.000Z",
        },
      ],
      total: 7,
    });
  });
});

describe("getSavingsGoals", () => {
  it("returns set and unset goal fields, reading at most 100 of the caller's", async () => {
    const { service, goalFind } = await build({
      goalRows: [
        {
          id: "g1",
          accountId: "a1",
          targetAmount: "1500.5",
          targetDate: "2027-05-06",
          label: "Trip",
          updatedAt: WHEN,
        },
        { id: "g2", accountId: "a2", updatedAt: WHEN },
      ],
    });
    const updatedAt = "2026-03-04T05:06:07.008Z";
    expect(await service.getSavingsGoals("u1")).toStrictEqual([
      {
        id: "g1",
        accountId: "a1",
        targetAmount: 1500.5,
        targetDate: "2027-05-06",
        label: "Trip",
        updatedAt,
      },
      {
        id: "g2",
        accountId: "a2",
        targetAmount: null,
        targetDate: null,
        label: null,
        updatedAt,
      },
    ]);
    expect(goalFind.mock.calls).toEqual([
      [
        {
          where: { userId: "u1" },
          select: {
            id: true,
            accountId: true,
            targetAmount: true,
            targetDate: true,
            label: true,
            updatedAt: true,
          },
          order: { createdAt: "ASC", id: "ASC" },
          take: 100,
        },
      ],
    ]);
  });
});

describe("getPayHours", () => {
  const range = { fromDate: "2026-01-01", toDate: "2026-01-31", limit: 10 };

  it("maps stretches in text or number form and the saved weekly average", async () => {
    const { service, query } = await build({
      queries: [
        [
          {
            id: "h1",
            periodStart: "2026-01-05",
            periodEnd: "2026-01-11",
            hours: "31.5",
            updatedAt: "2026-01-12T00:00:00Z",
            total: "3",
          },
          {
            id: "h2",
            periodStart: "2026-01-12",
            periodEnd: "2026-01-18",
            hours: 40,
            updatedAt: WHEN,
            total: 3,
          },
        ],
        [{ logged: "37.5" }],
      ],
    });
    expect(await service.getPayHours("u1", range)).toStrictEqual({
      entries: [
        {
          id: "h1",
          periodStart: "2026-01-05",
          periodEnd: "2026-01-11",
          hours: 31.5,
          updatedAt: "2026-01-12T00:00:00.000Z",
        },
        {
          id: "h2",
          periodStart: "2026-01-12",
          periodEnd: "2026-01-18",
          hours: 40,
          updatedAt: "2026-03-04T05:06:07.008Z",
        },
      ],
      total: 3,
      loggedHoursAWeek: 37.5,
    });
    expect(query.mock.calls.map((c) => c[1])).toStrictEqual([
      ["u1", "2026-01-01", "2026-01-31", 10],
      ["u1"],
    ]);
  });

  it.each([
    ["no profile row", [], null],
    ["no saved average", [{ logged: null }], null],
    ["an average of nought", [{ logged: 0 }], 0],
  ])("with %s and no stretches", async (_name, profile, loggedHoursAWeek) => {
    const { service } = await build({ queries: [[], profile] });
    expect(await service.getPayHours("u1", range)).toStrictEqual({
      entries: [],
      total: 0,
      loggedHoursAWeek,
    });
  });

  it.each([
    [-1, 0],
    [0, 0],
    [1, 1],
    [500, 500],
    [501, 500],
  ])("turns a limit of %s into %s", async (limit, bounded) => {
    const { service, query } = await build();
    await service.getPayHours("u1", { ...range, limit });
    expect(query.mock.calls[0]?.[1][3]).toBe(bounded);
  });
});

describe("getCheckIns", () => {
  it("maps finished and unfinished months", async () => {
    const { service } = await build({
      queries: [
        [
          { month: "2026-03", completedAt: WHEN, accounts: 2 },
          { month: "2026-02", completedAt: "2026-02-28T12:00:00Z", accounts: "3" },
          { month: "2026-01", completedAt: null, accounts: "0" },
        ],
      ],
    });
    expect(await service.getCheckIns("u1", { limit: 3 })).toStrictEqual([
      { month: "2026-03", completedAt: "2026-03-04T05:06:07.008Z", accountsWithBalance: 2 },
      { month: "2026-02", completedAt: "2026-02-28T12:00:00.000Z", accountsWithBalance: 3 },
      { month: "2026-01", completedAt: null, accountsWithBalance: 0 },
    ]);
  });

  it.each([
    [-1, 0],
    [0, 0],
    [120, 120],
    [121, 120],
  ])("turns a limit of %s into %s", async (limit, bounded) => {
    const { service, query } = await build();
    expect(await service.getCheckIns("u1", { limit })).toStrictEqual([]);
    expect(query.mock.calls[0]?.[1]).toStrictEqual(["u1", bounded]);
  });
});

describe("getCheckInDay", () => {
  it.each([
    ["the day the person chose", { checkInDay: 25 }, 25],
    ["no day chosen", { checkInDay: null }, null],
    ["no profile yet", null, null],
  ])("reads %s", async (_case, profileRow, day) => {
    const { service } = await build({ profileRow });
    expect(await service.getCheckInDay("u1")).toBe(day);
  });
});

describe("getYearPlanChoices", () => {
  it.each([
    [{ yearStartMonth: 4 }, 4],
    [{ yearStartMonth: null }, null],
    [null, null],
  ])("reads the month a year starts in from %j", async (profileRow, startMonth) => {
    const { service } = await build({ profileRow });
    expect(await service.getYearPlanChoices("u1")).toMatchObject({ startMonth });
  });
});

const nullProfile = {
  birthYear: null,
  employmentType: null,
  annualSalary: null,
  payFrequency: "monthly",
  paidTwiceAMonth: false,
  payBasis: "salary",
  hourlyRate: null,
  usualHoursAWeek: null,
  loggedHoursAWeek: null,
  payDayAmount: null,
  monthlyTakeHome: null,
  secondIncomeMonthly: null,
  hasRentalIncome: false,
  rentalIncomeMonthly: null,
  pensionPercent: null,
  pensionEmployerPercent: null,
  isSalarySacrifice: null,
  isSalarySacrificeEmployerNi: false,
  taxRegion: null,
  studentLoanPlans: null,
  housingStatus: null,
  monthlyHousingCost: null,
  hasMortgage: false,
  propertyOwnershipShare: 100,
  monthlyOtherOutgoings: null,
  taxPotAccountId: null,
  taxPotPaymentsOnAccount: false,
  breathingRoomTargetMonths: null,
  goalOrder: [],
  updatedAt: "2026-03-04T05:06:07.008Z",
};

const emptyPlan = {
  retirementAge: null,
  planToAge: null,
  targetYearlyGbp: null,
  targetFromBudget: false,
  targetBudgetLines: null,
  excludedAccountIds: [],
  statePensionAge: null,
  statePensionAnnualForecastGbp: null,
  statePensionQualifyingYears: null,
  growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
  inflationRate: 0.02,
  spendingSteps: [],
  finalSalaryPensions: [],
  updatedAt: null,
};

describe("getEditableDetails", () => {
  it("returns every saved profile figure", async () => {
    const saved = {
      birthYear: 1988,
      employmentType: "employed",
      annualSalary: "41000",
      payFrequency: "weekly",
      payBasis: "hourly",
      hourlyRate: "21",
      usualHoursAWeek: "37",
      loggedHoursAWeek: "36",
      payDayAmount: "800",
      monthlyTakeHome: "2600",
      secondIncomeMonthly: "150",
      hasRentalIncome: true,
      rentalIncomeMonthly: "900",
      pensionPercent: "5",
      pensionEmployerPercent: "3",
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
      taxRegion: "SCOTLAND",
      studentLoanPlans: ["PLAN_2"],
      housingStatus: "renting",
      monthlyHousingCost: "1100",
      hasMortgage: true,
      propertyOwnershipShare: "60",
      monthlyOtherOutgoings: "250",
      taxPotAccountId: "11111111-1111-4111-8111-111111111111",
      taxPotPaymentsOnAccount: true,
      breathingRoomTargetMonths: 6,
      goalOrder: [
        { kind: "debt", id: "d1" },
        { kind: "goal", id: "g1" },
        { kind: "goal", id: "gone" },
      ],
      updatedAt: WHEN,
    };
    const { service, profileFind, planFind } = await build({
      profileRow: saved,
      goalRows: [{ id: "g1", accountId: "a1", label: null, targetAmount: 500 }],
      accounts: [
        { id: "a1", name: "Saver", type: "Saving" },
        { id: "d1", name: "Card", type: "Credit Card" },
      ],
    });
    const out = await service.getEditableDetails("u1");
    expect(out.profile).toStrictEqual({
      ...saved,
      goalOrder: saved.goalOrder.slice(0, 2),
      paidTwiceAMonth: false,
      annualSalary: 41_000,
      hourlyRate: 21,
      usualHoursAWeek: 37,
      loggedHoursAWeek: 36,
      payDayAmount: 800,
      monthlyTakeHome: 2600,
      secondIncomeMonthly: 150,
      rentalIncomeMonthly: 900,
      pensionPercent: 5,
      pensionEmployerPercent: 3,
      monthlyHousingCost: 1100,
      propertyOwnershipShare: 60,
      monthlyOtherOutgoings: 250,
      updatedAt: "2026-03-04T05:06:07.008Z",
    });
    expect(planFind.mock.calls).toEqual([[{ where: { userId: "u1" } }]]);
    expect(profileFind.mock.calls).toStrictEqual([
      [
        {
          where: { userId: "u1" },
          select: Object.fromEntries(
            ["id", ...Object.keys(nullProfile).filter((key) => key !== "paidTwiceAMonth")].map(
              (key) => [key, true],
            ),
          ),
        },
      ],
    ]);
  });

  it("returns nulls and defaults for a profile with nothing saved, and the default plan", async () => {
    const { service, accountFind, budgetFind } = await build({ profileRow: { updatedAt: WHEN } });
    expect(await service.getEditableDetails("u1")).toStrictEqual({
      profile: nullProfile,
      retirementPlan: emptyPlan,
    });
    expect(accountFind).not.toHaveBeenCalled();
    expect(budgetFind).not.toHaveBeenCalled();
  });

  it("returns no profile when there is no row", async () => {
    const { service } = await build();
    expect((await service.getEditableDetails("u1")).profile).toBeNull();
  });

  it("returns the saved plan, keeping only the ids the caller owns", async () => {
    const [account, gone, line, changed, goneLine] = Array.from({ length: 5 }, () => randomUUID());
    const { service, accountFind, budgetFind } = await build({
      accounts: [{ id: account }],
      budgetRows: [{ id: line }, { id: changed }],
      planRow: {
        retirementAge: 61,
        planToAge: 93,
        target: {
          kind: "budget",
          lineSettings: [
            { budgetEntryId: line, status: "stops" },
            { budgetEntryId: changed, status: { monthlyAmount: "45.5" } },
            { budgetEntryId: goneLine, status: "stays" },
          ],
        },
        excludedAccountIds: [account, gone, account, "junk"],
        statePensionAge: 68,
        statePensionAnnualForecastGbp: "11000.5",
        statePensionQualifyingYears: 31,
        growthRates: { lower: "0.01", middle: "0.04", higher: "0.07" },
        inflationRate: "0.031",
        spendingSteps: [{ fromAge: 75, yearlyAmount: 18_000 }],
        updatedAt: WHEN,
      },
    });
    expect((await service.getEditableDetails("u1")).retirementPlan).toStrictEqual({
      retirementAge: 61,
      planToAge: 93,
      targetYearlyGbp: null,
      targetFromBudget: true,
      targetBudgetLines: [
        { budgetEntryId: line, status: "stops" },
        { budgetEntryId: changed, status: "changes", monthlyAmount: 45.5 },
      ],
      excludedAccountIds: [account, account],
      statePensionAge: 68,
      statePensionAnnualForecastGbp: 11_000.5,
      statePensionQualifyingYears: 31,
      growthRates: { lower: 0.01, middle: 0.04, higher: 0.07 },
      inflationRate: 0.031,
      spendingSteps: [{ fromAge: 75, yearlyAmount: 18_000 }],
      finalSalaryPensions: [],
      updatedAt: "2026-03-04T05:06:07.008Z",
    });
    expect(accountFind.mock.calls).toMatchObject([
      [{ where: { userId: "u1", id: { type: "in", value: [account, gone] } } }],
    ]);
    expect(accountFind.mock.calls).toEqual([[expect.objectContaining({ select: { id: true } })]]);
    expect(budgetFind.mock.calls).toMatchObject([
      [{ where: { userId: "u1", id: { type: "in", value: [line, changed, goneLine] } } }],
    ]);
  });

  it("returns a typed target, and defaults where a saved plan holds no rates", async () => {
    const { service, budgetFind } = await build({
      planRow: {
        target: { kind: "typed", yearlyAmount: 24_000 },
        growthRates: null,
        inflationRate: null,
        excludedAccountIds: null,
        updatedAt: WHEN,
      },
    });
    expect((await service.getEditableDetails("u1")).retirementPlan).toStrictEqual({
      ...emptyPlan,
      targetYearlyGbp: 24_000,
      updatedAt: "2026-03-04T05:06:07.008Z",
    });
    expect(budgetFind).not.toHaveBeenCalled();
  });
});

describe("getEditableDetails while an area is off", () => {
  it("leaves out the tax pot, the target and the order saved before it closed", async () => {
    const { service } = await build({
      areaOn: false,
      profileRow: {
        taxPotAccountId: "11111111-1111-4111-8111-111111111111",
        taxPotPaymentsOnAccount: true,
        breathingRoomTargetMonths: 6,
        goalOrder: [{ kind: "debt", id: "d1" }],
        updatedAt: WHEN,
      },
      accounts: [{ id: "d1", name: "Card", type: "Credit Card" }],
    });
    expect((await service.getEditableDetails("u1")).profile).toStrictEqual(nullProfile);
  });

  it("leaves out the spending changes and final salary pensions saved before it closed", async () => {
    const { service, isEnabled } = await build({
      areaOn: false,
      planRow: {
        spendingSteps: [{ fromAge: 75, yearlyAmount: 18_000 }],
        finalSalaryPensions: [
          { fromAge: 65, yearlyAmount: 9000, risesWithPrices: true, paidFromSalary: false },
        ],
        updatedAt: WHEN,
      },
    });
    expect((await service.getEditableDetails("u1")).retirementPlan).toMatchObject({
      spendingSteps: [],
      finalSalaryPensions: [],
    });
    expect(isEnabled).toHaveBeenCalledWith("retirementSpendingByAge", "u1");
    expect(isEnabled).toHaveBeenCalledWith("retirementFinalSalary", "u1");
  });
});

describe("getAccountSnapshots", () => {
  const range = { from: "2025-03", to: "2025-03" };

  it("reads one month when from equals to, then maps text to numbers", async () => {
    const { service, query } = await build({
      queries: [
        [
          { accountId: "a1", year: "2025", month: "3", value: "12.5", source: "manual" },
          { accountId: "a2", year: 2025, month: 2, value: -4, source: "backfill" },
        ],
      ],
    });
    expect(await service.getAccountSnapshots("u1", range)).toStrictEqual([
      { accountId: "a1", year: 2025, month: 3, value: 12.5, source: "manual" },
      { accountId: "a2", year: 2025, month: 2, value: -4, source: "backfill" },
    ]);
    expect(query.mock.calls[0]?.[1]).toStrictEqual(["u1", 24_302, 24_302]);
    expect(query.mock.calls[0]?.[0]).not.toContain("ANY(");
    expect(query.mock.calls[0]?.[0]).toContain(
      'SELECT d."account_id" AS "accountId", d."year", d."month", d."value", d."source" FROM',
    );
  });

  it.each([
    ["from after to", { from: "2025-04", to: "2025-03" }],
    ["an unreadable from", { from: "x", to: "2025-03" }],
    ["an unreadable to", { from: "2025-03", to: "x" }],
    ["no account ids", { accountIds: [] }],
  ])("answers %s with nothing and runs no query", async (_name, over) => {
    const { service, query } = await build();
    expect(await service.getAccountSnapshots("u1", { ...range, ...over })).toStrictEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it("narrows to the distinct real ids, in lower case", async () => {
    const id = randomUUID();
    const { service, query } = await build();
    await service.getAccountSnapshots("u1", {
      ...range,
      accountIds: [id.toUpperCase(), "junk", id.toUpperCase()],
    });
    expect(query.mock.calls[0]?.[1]).toStrictEqual(["u1", 24_302, 24_302, [id]]);
    expect(query.mock.calls[0]?.[0]).toContain('AND d."account_id" = ANY($4::uuid[])');
  });
});

describe("getTaxRecords", () => {
  it("returns every field except notes, with a numeric amount", async () => {
    const row = {
      id: "t1",
      type: "income",
      source: "rental",
      category: "rent",
      name: "Flat",
      amount: "812.4",
      frequency: "monthly",
      date: "2026-04-06",
      endDate: "2027-04-05",
      accountId: "a1",
      updatedAt: WHEN,
      notes: "private",
    };
    const { service, qb } = await build({ taxRows: [row] });
    const { notes: _notes, ...sent } = row;
    expect(
      await service.getTaxRecords("u1", { fromDate: "2026-04-06", toDate: "2027-04-05" }),
    ).toStrictEqual([{ ...sent, amount: 812.4, updatedAt: "2026-03-04T05:06:07.008Z" }]);
    expect(qb.select.mock.calls).toStrictEqual([
      [
        [
          "t.id",
          "t.type",
          "t.source",
          "t.category",
          "t.name",
          "t.amount",
          "t.frequency",
          "t.date",
          "t.endDate",
          "t.accountId",
          "t.updatedAt",
        ],
      ],
    ]);
  });
});

describe("getBudgetEntries", () => {
  it("returns every saved field and the full count, with changes holding only month and amount", async () => {
    const row = {
      id: "b1",
      category: "housing",
      name: "Rent",
      amount: "900.5",
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
      ownership: "joint",
      sharePercent: 45,
      linkKind: "housing",
      linkAccountId: null,
      startMonth: "2026-01",
      endMonth: "2026-12",
      amountChanges: [{ month: "2026-06", amount: 950, extra: "x" }],
      dueMonths: [3, 9],
      oneOff: false,
      paymentDay: 14,
      updatedAt: WHEN,
    };
    const { service, budgetFindAndCount } = await build({ budgetRows: [row], budgetTotal: 12 });
    expect(await service.getBudgetEntries("u1", { limit: 20 })).toStrictEqual({
      entries: [
        {
          ...row,
          amount: 900.5,
          amountChanges: [{ month: "2026-06", amount: 950 }],
          updatedAt: "2026-03-04T05:06:07.008Z",
        },
      ],
      total: 12,
    });
    expect(budgetFindAndCount.mock.calls).toEqual([
      [
        {
          where: { userId: "u1" },
          select: Object.fromEntries(Object.keys(row).map((key) => [key, true])),
          order: { createdAt: "ASC", id: "ASC" },
          take: 20,
        },
      ],
    ]);
  });

  it.each([
    [0, 1],
    [Number.NaN, 1],
    [-3, 1],
    [3.9, 3],
    [500, 500],
    [501, 500],
  ])("turns a limit of %s into %s", async (limit, take) => {
    const { service, budgetFindAndCount } = await build();
    await service.getBudgetEntries("u1", { limit });
    expect(budgetFindAndCount.mock.calls).toEqual([[expect.objectContaining({ take })]]);
  });
});

describe("getInvoices", () => {
  const row = {
    id: "i1",
    invoiceNumber: "BILL-12",
    status: "paid",
    clientName: "Acme",
    issueDate: "2026-02-01T00:00:00",
    dueDate: "2026-03-03T00:00:00",
    paidDate: "2026-03-02T00:00:00",
    subtotal: "200",
    vatRatePct: null,
    vatAmount: "40",
    total: "240",
    taxRecordId: "t1",
    updatedAt: WHEN,
  };

  it("returns stored figures without entries, plain dates, and the settings version", async () => {
    const { service, invoiceFind, workFind, settingsFind } = await build({
      invoiceRows: [
        row,
        {
          ...row,
          id: "i2",
          status: "void",
          invoiceNumber: "INV-3",
          paidDate: null,
          taxRecordId: null,
        },
      ],
      workRows: [{ id: "w0", invoiceId: null, hoursWorked: 1, amount: 1 }],
      settingsRow: { id: "s1", updatedAt: WHEN, invoicePrefix: "BILL-" },
    });
    const sent = {
      id: "i1",
      invoiceNumber: "BILL-12",
      ownNumber: false,
      status: "paid",
      clientName: "Acme",
      issueDate: "2026-02-01",
      dueDate: "2026-03-03",
      paidDate: "2026-03-02",
      lineCount: 0,
      subtotal: 200,
      vatRatePct: null,
      vatAmount: 40,
      total: 240,
      inSelfAssessment: true,
      workLogEntryIds: [],
      updatedAt: "2026-03-04T05:06:07.008Z",
    };
    expect(await service.getInvoices("u1", { limit: 5 })).toStrictEqual({
      invoices: [
        sent,
        {
          ...sent,
          id: "i2",
          status: "void",
          invoiceNumber: "INV-3",
          ownNumber: true,
          paidDate: null,
          inSelfAssessment: false,
        },
      ],
      total: 9,
      settingsUpdatedAt: "2026-03-04T05:06:07.008Z",
    });
    expect(invoiceFind.mock.calls).toStrictEqual([
      [
        {
          where: { userId: "u1" },
          select: Object.fromEntries(
            [...Object.keys(row), "voidedEntryIds"].map((key) => [key, true]),
          ),
          order: { issueDate: "DESC", id: "DESC" },
          take: 5,
        },
      ],
    ]);
    expect(workFind.mock.calls).toMatchObject([
      [
        {
          where: { userId: "u1", invoiceId: { type: "in", value: ["i1", "i2"] } },
          select: { id: true, invoiceId: true, hoursWorked: true, amount: true },
          order: { date: "ASC", id: "ASC" },
        },
      ],
    ]);
    expect(settingsFind.mock.calls).toStrictEqual([
      [{ where: { userId: "u1" }, select: { id: true, updatedAt: true, invoicePrefix: true } }],
    ]);
  });

  it("works totals out from entries held as text, with the VAT rate as a number", async () => {
    const { service } = await build({
      invoiceRows: [{ ...row, vatRatePct: "20" }],
      workRows: [{ id: "w1", invoiceId: "i1", hoursWorked: "2", amount: "150.50" }],
    });
    // VAT 20% of 150.50 = 30.10; total 150.50 + 30.10 = 180.60.
    expect((await service.getInvoices("u1", { limit: 5 })).invoices).toMatchObject([
      {
        lineCount: 1,
        subtotal: 150.5,
        vatRatePct: 20,
        vatAmount: 30.1,
        total: 180.6,
        workLogEntryIds: ["w1"],
      },
    ]);
  });

  it.each([
    [Number.NaN, 1],
    [-2, 1],
    [4.7, 4],
    [501, 500],
  ])("turns a limit of %s into %s", async (limit, take) => {
    const { service, invoiceFind } = await build();
    await service.getInvoices("u1", { limit });
    expect(invoiceFind.mock.calls).toEqual([[expect.objectContaining({ take })]]);
  });
});

describe("getWorkLogEntries", () => {
  const range = { fromDate: "2026-01-01", toDate: "2026-01-31", limit: 9 };

  it("returns plain dates and numbers, selecting only what the tool sends", async () => {
    const { service, workFindAndCount } = await build({
      workRows: [
        {
          id: "w1",
          date: "2026-01-12T00:00:00",
          description: "Visit",
          clientName: null,
          hoursWorked: "7.5",
          hourlyRate: "40",
          amount: "300",
          invoiceId: "i1",
          updatedAt: WHEN,
        },
      ],
      workTotal: 4,
    });
    expect(await service.getWorkLogEntries("u1", range)).toStrictEqual({
      entries: [
        {
          id: "w1",
          date: "2026-01-12",
          description: "Visit",
          clientName: null,
          hoursWorked: 7.5,
          hourlyRate: 40,
          amount: 300,
          billed: true,
          updatedAt: "2026-03-04T05:06:07.008Z",
        },
      ],
      total: 4,
    });
    expect(workFindAndCount.mock.calls).toEqual([
      [
        expect.objectContaining({
          select: {
            id: true,
            date: true,
            description: true,
            clientName: true,
            hoursWorked: true,
            hourlyRate: true,
            amount: true,
            invoiceId: true,
            updatedAt: true,
          },
        }),
      ],
    ]);
  });

  it.each([
    [Number.NaN, 1],
    [-2, 1],
    [4.7, 4],
  ])("turns a limit of %s into %s", async (limit, take) => {
    const { service, workFindAndCount } = await build();
    await service.getWorkLogEntries("u1", { ...range, limit });
    expect(workFindAndCount.mock.calls).toEqual([[expect.objectContaining({ take })]]);
  });
});

describe("getCurrency", () => {
  it.each([
    ["the saved currency", { currency: "EUR" }, "EUR"],
    ["pounds with no profile", null, "GBP"],
  ])("answers %s", async (_name, profileRow, currency) => {
    const { service, profileFind } = await build({ profileRow });
    expect(await service.getCurrency("u1")).toBe(currency);
    expect(profileFind.mock.calls).toStrictEqual([
      [{ where: { userId: "u1" }, select: { id: true, currency: true } }],
    ]);
  });
});

const loadedWith = (profile: object | undefined, closedAccounts: ReadonlyArray<object> = []) => ({
  rows: {
    profile,
    accounts: [],
    closedAccounts,
    accountDetails: [],
    budgetEntries: [],
    taxRecords: [
      {
        id: "t1",
        type: "expense",
        source: "self-employed",
        category: "travel",
        name: "Train",
        amount: 12,
        frequency: "one-off",
        date: "2026-01-01",
        endDate: "2026-01-02",
        notes: "private",
        userId: "u1",
      },
    ],
  },
  picture: { marker: "picture" },
});

describe("getUserFinancialData", () => {
  it.each([
    ["the saved currency", { currency: "EUR" }, "EUR"],
    ["pounds for an empty currency", { currency: "" }, "GBP"],
    ["pounds with no profile", undefined, "GBP"],
  ])("answers %s", async (_name, profile, currency) => {
    const { service, load } = await build({ loaded: loadedWith(profile) });
    const data = await service.getUserFinancialData("u1");
    expect(data.currency).toBe(currency);
    expect(load.mock.calls).toStrictEqual([["u1"]]);
  });

  it("sends tax records without notes or owner, and the picture as loaded", async () => {
    const { service } = await build({ loaded: loadedWith({}) });
    const data = await service.getUserFinancialData("u1");
    expect(data.taxRecords).toStrictEqual([
      {
        id: "t1",
        type: "expense",
        source: "self-employed",
        category: "travel",
        name: "Train",
        amount: 12,
        frequency: "one-off",
        date: "2026-01-01",
        endDate: "2026-01-02",
        notes: null,
      },
    ]);
    expect(data.picture).toStrictEqual({ marker: "picture" });
  });

  it("has no closed accounts key when none are closed, and the list when one is", async () => {
    const open = await build({ loaded: loadedWith({}) });
    const none = await open.service.getUserFinancialData("u1");
    expect(Object.keys(none)).not.toContain("closedAccounts");
    const closed = [{ id: "a9" }];
    const shut = await build({ loaded: loadedWith({}, closed) });
    const one = await shut.service.getUserFinancialData("u1");
    expect(one.closedAccounts).toStrictEqual(closed);
  });

  it.each([
    [1970, 1970],
    ["1970", 1970],
    [1, 1],
    [0, null],
    [-5, null],
    [1970.5, null],
    ["abc", null],
    [null, null],
    [undefined, null],
  ])("reads a birth year of %s as %s", async (birthYear, expected) => {
    const { service } = await build({ loaded: loadedWith({ birthYear }) });
    expect((await service.getUserFinancialData("u1")).birthYear).toBe(expected);
  });

  const steps = [{ fromAge: 70, yearlyAmount: 18_000 }];
  it.each([
    ["no spending changes", [], true, [], 0],
    ["changes with their area on", steps, true, steps, 1],
    ["changes with their area off", steps, false, [], 1],
  ])("sends a plan with %s", async (_name, spendingSteps, areaOn, sent, checks) => {
    const { service, isEnabled } = await build({
      loaded: loadedWith({}),
      planRow: {
        userId: "u1",
        growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
        inflationRate: 0.02,
        realRentGrowthRate: 0,
        excludedAccountIds: [],
        spendingSteps,
      },
      areaOn,
    });
    expect((await service.getUserFinancialData("u1")).retirementPlan?.spendingSteps).toStrictEqual(
      sent,
    );
    expect(isEnabled.mock.calls).toStrictEqual(
      Array.from({ length: checks }, () => ["retirementSpendingByAge", "u1"]),
    );
  });
});

describe("queryTransactions", () => {
  it("adds no account, category or date filter that was not asked for", async () => {
    const { service, transactionFind } = await build();
    await service.queryTransactions("u1", { accountId: "", category: "" });
    expect(transactionFind.mock.calls).toStrictEqual([
      [{ where: { userId: "u1" }, order: { timestamp: "DESC" }, take: 30 }],
    ]);
  });
});

describe("getDataCoverage", () => {
  it("strips only the outer braces and quotes of a text array", async () => {
    const { service } = await build({
      queries: [
        [
          {
            accountId: "a1",
            first: "24300",
            last: "24301",
            recorded: "2",
            sources: '{"b{1}x","a"2",}',
          },
        ],
        [],
      ],
    });
    expect((await service.getDataCoverage("u1"))[0]?.sources).toStrictEqual(['a"2', "b{1}x"]);
  });
});
