import { MAX_WORK_LOG_ROWS } from "@flump/mcp";
import { Between, DataSource, IsNull, Not } from "typeorm";
import type { FindManyOptions } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { Invoice } from "../../entities/invoice.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import type { FeatureStatesService } from "../../features/feature-states.service";
import { ALL_AREAS_ON, FakeFeatureStates } from "../../testing/feature-states";
import { AgentDataService } from "./agent-data.service";
import { FinancialPictureService } from "./financial-picture.service";

/** The service with its picture loader built from the same mocks (old positional order). */
function agentData(
  budget: never,
  tax: never,
  transactions: never,
  finance: never,
  profile: never,
  accounts: never,
  details: never,
  plans: never,
  workLog: ConstructorParameters<typeof AgentDataService>[7] = {
    findAndCount: async () => [[], 0],
    find: async () => [],
  },
  budgetEntries: ConstructorParameters<typeof AgentDataService>[8] = {
    findAndCount: async () => [[], 0],
    find: async () => [],
  },
  invoices: ConstructorParameters<typeof AgentDataService>[9] = {
    findAndCount: async () => [[], 0],
  },
  invoicingSettings: ConstructorParameters<typeof AgentDataService>[10] = {
    findOne: async () => null,
  },
  goals: ConstructorParameters<typeof AgentDataService>[11] = { find: async () => [] },
  profiles: ConstructorParameters<typeof AgentDataService>[12] = {
    findOne: async () => null,
    manager: new DataSource({ type: "postgres" }).manager,
  },
  features: FeatureStatesService = ALL_AREAS_ON,
): AgentDataService {
  const picture = new FinancialPictureService(budget, tax, finance, profile);
  return new AgentDataService(
    tax,
    transactions,
    profile,
    accounts,
    details,
    plans,
    picture,
    workLog,
    budgetEntries,
    invoices,
    invoicingSettings,
    goals,
    profiles,
    features,
    new DataSource({ type: "postgres" }),
  );
}

/** The service over these saved budget and tax rows, with no accounts, profile or plan. */
function serviceWithRows(budgetRows: ReadonlyArray<object>, taxRows: ReadonlyArray<object>) {
  const taxFind = vi.fn(async () => [...taxRows]);
  const service = agentData(
    { find: vi.fn(async () => [...budgetRows]) } as never,
    { find: taxFind } as never,
    {} as never,
    { getAccounts: async () => [], getAccountDetails: async () => [] } as never,
    { getProfile: async () => ({}) } as never,
    {} as never,
    {} as never,
    { findOne: async () => null } as never,
  );
  return { service, taxFind };
}

describe("AgentDataService.getUserFinancialData never exposes receipts (E20-N16, E17-N7)", () => {
  const record = {
    id: "t1",
    userId: "u1",
    type: "expense",
    source: "self-employed",
    category: "travel",
    name: "Train",
    amount: 12,
    frequency: "one-off",
    date: "2026-01-01",
    endDate: null,
    notes: null,
    receiptFilename: "r.pdf",
    receiptMimeType: "application/pdf",
    receiptData: "BASE64BLOB",
  };

  const build = () => serviceWithRows([], [record]);

  it("has no receipt* key in the provider output", async () => {
    const data = await build().service.getUserFinancialData("u1");
    const records = (data.taxRecords ?? []) as unknown as Array<Record<string, unknown>>;
    expect(records).toHaveLength(1);
    for (const r of records) {
      expect(Object.keys(r).filter((k) => k.startsWith("receipt"))).toEqual([]);
    }
    const json = JSON.stringify(data.taxRecords);
    expect(json).not.toContain("BASE64BLOB");
    expect(json).not.toContain("receipt");
    expect(json).not.toContain("userId");
    expect(records[0]).toMatchObject({ id: "t1", name: "Train", amount: 12 });
  });

  it("selects tax-record columns explicitly, with no receipt column", async () => {
    const { service, taxFind } = build();
    await service.getUserFinancialData("u1");
    const opts = (taxFind.mock.calls[0] as unknown as [{ select: Record<string, boolean> }])[0];
    expect(opts.select.id).toBe(true);
    expect(Object.keys(opts.select).filter((c) => c.startsWith("receipt"))).toEqual([]);
  });
});

describe("AgentDataService.getUserFinancialData never reads notes into the AI input (H1)", () => {
  it("drops budget and tax notes at the source, whatever the personal details setting", async () => {
    const budgetRow = {
      id: "b1",
      userId: "u1",
      category: "housing",
      name: "Rent",
      amount: "900.00",
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
      notes: "Landlord is J Smith",
    };
    const taxRow = {
      id: "t1",
      userId: "u1",
      type: "income",
      source: "rental",
      category: "rental_income",
      name: "Flat 2",
      amount: 800,
      frequency: "monthly",
      date: "2026-04-06",
      endDate: null,
      notes: "tenant K Jones",
    };
    const data = await serviceWithRows([budgetRow], [taxRow]).service.getUserFinancialData("u1");
    expect(data.budgetEntries).toHaveLength(1);
    expect(data.budgetEntries?.[0]?.name).toBe("Rent");
    expect("notes" in (data.budgetEntries?.[0] ?? {})).toBe(false);
    expect(data.taxRecords?.[0]).toMatchObject({ name: "Flat 2", notes: null });
    const json = JSON.stringify(data);
    expect(json).not.toContain("J Smith");
    expect(json).not.toContain("K Jones");
  });
});

function serviceWith(profile: Record<string, unknown>) {
  return agentData(
    { find: vi.fn(async () => []) } as never,
    { find: vi.fn(async () => []) } as never,
    {} as never,
    { getAccounts: async () => [], getAccountDetails: async () => [] } as never,
    { getProfile: async () => profile } as never,
    {} as never,
    {} as never,
    { findOne: async () => null } as never,
  );
}

describe("AgentDataService.getUserFinancialData profile facts (E23)", () => {
  it("passes saved facts through without the baseline's defaults", async () => {
    const data = await serviceWith({}).getUserFinancialData("u1");
    expect(data.profileFacts).toEqual({
      annualSalary: null,
      employmentType: null,
      taxRegion: null,
      studentLoanPlans: null,
      pensionPercent: null,
      isSalarySacrifice: null,
      monthlyTakeHome: null,
      housingStatus: null,
      monthlyHousingCost: null,
      // No mortgageType: the engine reads each mortgage account's own type (leftovers, item 3).
      propertyOwnershipShare: null,
    });
  });

  it("carries the saved Breathing room choices, and none when none are saved", async () => {
    expect((await serviceWith({}).getUserFinancialData("u1")).breathingRoomChoices).toEqual({
      excludedAccountIds: [],
      keptIncomeIds: [],
    });
    const saved = {
      breathingRoomExcludedAccountIds: ["isa"],
      breathingRoomKeptIncomeIds: ["lodger"],
    };
    expect((await serviceWith(saved).getUserFinancialData("u1")).breathingRoomChoices).toEqual({
      excludedAccountIds: ["isa"],
      keptIncomeIds: ["lodger"],
    });
  });

  it("carries the saved net worth choices, and the defaults when none are saved", async () => {
    expect((await serviceWith({}).getUserFinancialData("u1")).netWorthBasis).toEqual({
      countProperty: true,
      countStudentLoan: false,
      countPension: false,
    });
    const saved = {
      netWorthCountsProperty: false,
      netWorthCountsStudentLoan: true,
      netWorthCountsPension: true,
    };
    expect((await serviceWith(saved).getUserFinancialData("u1")).netWorthBasis).toEqual({
      countProperty: false,
      countStudentLoan: true,
      countPension: true,
    });
    expect(await serviceWith(saved).getNetWorthBasis("u1")).toEqual({
      countProperty: false,
      countStudentLoan: true,
      countPension: true,
    });
  });

  it("builds the baseline from saved facts only: no invented salary or defaults (SA-2, AI-1, AI-2)", async () => {
    const service = serviceWith({});
    const { baseline } = await service.getUserFinancialData("u1");
    // 0 is "no salary known", never the 45,000 display default; no pension is assumed.
    expect(baseline.annualGrossSalary).toBe(0);
    expect(baseline.pensionContributionPct).toBe(0);
    expect(baseline.employerPensionMatchPct).toBe(0);
    expect(baseline.age).toBeUndefined();
    expect(baseline.totalCashSavings).toBeUndefined();
    expect(baseline.totalPensionPot).toBeUndefined();
    expect(baseline.monthlyOtherOutgoings).toBeUndefined();
  });

  it("reads profile facts without defaults: unanswered stays null (audit slice 3)", async () => {
    const facts = await serviceWith({}).getProfileFacts("u1");
    expect(facts.annualSalary).toBeNull();
    expect(facts.employmentType).toBeNull();
    expect(facts.taxRegion).toBeNull();
    expect(facts.propertyOwnershipShare).toBeNull();
  });

  it("returns the picture built from the same rows (audit slice 3)", async () => {
    // No accounts or budget: net worth is a real £0 and the budget is unknown, never £0.
    const data = await serviceWith({
      annualSalary: 24_000,
      pensionPercent: 4,
    }).getUserFinancialData("u1");
    expect(data.picture.netWorth.netWorth).toBe(0);
    expect(data.picture.budget.status).toBe("unknown");
    // 24,000 x 4 / 100 / 12 = 80.
    expect(data.picture.pensionContributionMonthly).toBe(80);
  });

  it("maps a saved salary, region and pension", async () => {
    const data = await serviceWith({
      annualSalary: "38000",
      employmentType: "employed",
      taxRegion: "SCOTLAND",
      studentLoanPlans: ["PLAN_2"],
      pensionPercent: 5,
      isSalarySacrifice: false,
    }).getUserFinancialData("u1");
    expect(data.profileFacts).toMatchObject({
      annualSalary: 38_000,
      taxRegion: "SCOTLAND",
      studentLoanPlans: ["PLAN_2"],
      pensionPercent: 5,
    });
  });

  it("passes a typed take-home through when no salary is saved (slice 6)", async () => {
    const data = await serviceWith({
      monthlyTakeHome: "2450.00",
    }).getUserFinancialData("u1");
    expect(data.profileFacts?.annualSalary).toBeNull();
    expect(data.profileFacts?.monthlyTakeHome).toBe(2450);
  });
});

describe("AgentDataService.getUserFinancialData retirement plan and birth year (E33)", () => {
  // Retirement is open to everyone the beta lets in (owner, 20 Nov 2026, superseding RD9).
  const savedRow = {
    id: "plan-1",
    userId: "u1",
    retirementAge: 66,
    planToAge: 95,
    target: { kind: "typed", yearlyAmount: 24_000 },
    housingOverride: null,
    statePensionAge: 67,
    // numericTransformer turns decimal columns into numbers; the shared formatter also
    // converts the rate columns itself, so a string that slipped through still arrives as a number.
    statePensionAnnualForecastGbp: 11_502.4,
    statePensionQualifyingYears: 30,
    growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
    inflationRate: "0.0250",
    cashSavingsNominalRate: null,
    realRentGrowthRate: "0.0100",
    excludedAccountIds: ["acc-2"],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-02-01T00:00:00Z"),
  };

  function serviceWith(
    profile: Record<string, unknown>,
    row: Record<string, unknown> | null,
    features?: FeatureStatesService,
    accounts: Array<object> = [],
  ) {
    const writes = {
      save: vi.fn(),
      insert: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
    };
    const findOne = vi.fn(async () => row);
    const service = agentData(
      { find: vi.fn(async () => []) } as never,
      { find: vi.fn(async () => []) } as never,
      {} as never,
      {
        getAccounts: async () => accounts,
        getAccountDetails: async () => [],
      } as never,
      { getProfile: async () => profile } as never,
      {} as never,
      {} as never,
      { findOne, ...writes } as never,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      features,
    );
    return { service, findOne, writes };
  }

  it("carries the saved plan with numeric figures and the saved birth year, scoped by user", async () => {
    const { service, findOne } = serviceWith({ birthYear: 1970 }, savedRow);
    const data = await service.getUserFinancialData("u1");
    expect(findOne).toHaveBeenCalledWith({ where: { userId: "u1" } });
    expect(data.birthYear).toBe(1970);
    expect(data.retirementPlan).toEqual({
      retirementAge: 66,
      planToAge: 95,
      target: { kind: "typed", yearlyAmount: 24_000 },
      housingOverride: null,
      statePensionAge: 67,
      statePensionAnnualForecastGbp: 11_502.4,
      statePensionQualifyingYears: 30,
      growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
      inflationRate: 0.025,
      cashSavingsNominalRate: null,
      realRentGrowthRate: 0.01,
      excludedAccountIds: ["acc-2"],
      spendingSteps: [],
      finalSalaryPensions: [],
    });
    // No row id, user id or timestamps go to the tools.
    expect(JSON.stringify(data.retirementPlan)).not.toContain("u1");
  });

  it("carries the spending changes only while their area is on", async () => {
    const row = { ...savedRow, spendingSteps: [{ fromAge: 75, yearlyAmount: 20_000 }] };
    const stepsWith = async (features: FeatureStatesService) =>
      (await serviceWith({}, row, features).service.getUserFinancialData("u1")).retirementPlan
        ?.spendingSteps;
    expect(await stepsWith(ALL_AREAS_ON)).toEqual(row.spendingSteps);
    expect(await stepsWith(new FakeFeatureStates(new Set(["retirementSpendingByAge"])))).toEqual(
      [],
    );
  });

  it("carries the final salary pensions only while their area is on", async () => {
    const finalSalaryPensions = [
      { fromAge: 65, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: true },
    ];
    const row = { ...savedRow, finalSalaryPensions };
    const pensionsWith = async (features: FeatureStatesService) =>
      (await serviceWith({}, row, features).service.getUserFinancialData("u1")).retirementPlan
        ?.finalSalaryPensions;
    expect(await pensionsWith(ALL_AREAS_ON)).toEqual(finalSalaryPensions);
    expect(await pensionsWith(new FakeFeatureStates(new Set(["retirementFinalSalary"])))).toEqual(
      [],
    );
  });

  it("counts the Lifetime ISA bonus only for someone with one while its area is on", async () => {
    const accounts = [{ id: "acc-1", type: "Saving", accountSubtype: "lifetime_isa", balance: 1 }];
    const off = new FakeFeatureStates(new Set(["retirementLifetimeIsa"]));
    const cases = [
      { features: ALL_AREAS_ON, rows: accounts, counted: true },
      { features: ALL_AREAS_ON, rows: [], counted: false },
      { features: off, rows: accounts, counted: false },
    ];
    for (const { features, rows, counted } of cases) {
      const { service } = serviceWith({}, savedRow, features, rows);
      expect((await service.getUserFinancialData("u1")).countLifetimeIsaBonus).toBe(counted);
    }
  });

  it("leaves the plan null and writes nothing when none is saved", async () => {
    const { service, writes } = serviceWith({}, null);
    const data = await service.getUserFinancialData("u1");
    expect(data.retirementPlan).toBeNull();
    expect(data.birthYear).toBeNull();
    for (const fn of Object.values(writes)) {
      expect(fn).not.toHaveBeenCalled();
    }
  });

  it("reads and passes the plan for any account, with no list to be on", async () => {
    const { service, findOne } = serviceWith({ birthYear: 1970 }, savedRow);
    const data = await service.getUserFinancialData("u2");
    expect(findOne).toHaveBeenCalled();
    expect(data.retirementPlan?.retirementAge).toBe(66);
    expect(data.birthYear).toBe(1970);
  });

  it("passes the workplace pension with the plan, for any account", async () => {
    const profile = {
      annualSalary: "40000",
      employmentType: "employed",
      pensionPercent: 6,
      pensionEmployerPercent: 4,
    };
    const allowed = await serviceWith(profile, null).service.getUserFinancialData("u1");
    expect(allowed.workplacePension).toMatchObject({
      annualSalary: 40_000,
      employeePercent: 6,
      employerPercent: 4,
    });
    const other = await serviceWith(profile, null).service.getUserFinancialData("u2");
    expect(other.workplacePension).toMatchObject({ annualSalary: 40_000 });
  });

  it("passes no birth year for a saved 0 or a negative year", async () => {
    // A birth year is a whole positive number; 0 and -1970 are not years anyone was born in.
    for (const birthYear of [0, -1970]) {
      const data = await serviceWith({ birthYear }, null).service.getUserFinancialData("u2");
      expect(data.birthYear).toBeNull();
    }
  });
});

function build(
  query = vi.fn(async (): Promise<Array<unknown>> => []),
  workLog?: ConstructorParameters<typeof AgentDataService>[7],
  invoices?: ConstructorParameters<typeof AgentDataService>[9],
  invoicingSettings?: ConstructorParameters<typeof AgentDataService>[10],
) {
  const qb = {
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    getMany: vi.fn(async () => []),
  };
  const accountFind = vi.fn(async () => [
    {
      id: "a1",
      name: "n",
      type: "Mortgage",
      balance: "10.5",
      interestRate: null,
      monthlyContribution: "3",
      termMonths: 12,
      fixedRateEndDate: null,
      currency: "GBP",
      isCurrent: null,
    },
  ]);
  const service = agentData(
    {} as never,
    { createQueryBuilder: () => qb } as never,
    {} as never,
    {} as never,
    { getProfile: async () => ({}) } as never,
    { find: accountFind } as never,
    { query } as never,
    {} as never,
    workLog,
    undefined,
    invoices,
    invoicingSettings,
  );
  return { service, query, qb, accountFind };
}

describe("AgentDataService ranged MCP reads (E17 re-plan PR B, unit)", () => {
  it("binds the user id as $1 and never queries for an empty or inverted range", async () => {
    const { service, query } = build();
    expect(
      await service.getAccountSnapshots("u1", {
        from: "2025-06",
        to: "2025-01",
      }),
    ).toEqual([]);
    expect(await service.getAccountSnapshots("u1", { from: "bad", to: "2025-01" })).toEqual([]);
    expect(
      await service.getAccountSnapshots("u1", {
        from: "2025-01",
        to: "2025-02",
        accountIds: [],
      }),
    ).toEqual([]);
    expect(query).not.toHaveBeenCalled();
    await service.getAccountSnapshots("u1", {
      from: "2025-01",
      to: "2025-02",
      accountIds: ["x"],
    });
    expect(query).not.toHaveBeenCalled(); // no valid uuid left, so no query
    const id = "0A1B2C3D-0000-4000-8000-000000000001";
    await service.getAccountSnapshots("u1", {
      from: "2025-01",
      to: "2025-02",
      accountIds: ["x", id],
    });
    const [sql, params] = query.mock.calls[0] as unknown as [string, Array<unknown>];
    expect(params).toEqual(["u1", 2025 * 12, 2025 * 12 + 1, [id.toLowerCase()]]);
    expect(sql).toContain("= ANY($4::uuid[])");
    expect(sql).toContain('a."user_id" = $1');
    expect(sql).toContain('d."user_id" = $1');
  });

  it("maps coverage rows, including the text form of a Postgres array", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        {
          accountId: "a1",
          first: 24_300,
          last: 24_305,
          recorded: "3",
          sources: "{manual,connected}",
        },
      ])
      .mockResolvedValueOnce([{ accountId: "a1", from: 24_301, to: 24_303 }]);
    const { service } = build(query);
    expect(await service.getDataCoverage("u1")).toEqual([
      {
        accountId: "a1",
        firstMonth: "2025-01",
        lastMonth: "2025-06",
        recordedMonths: 3,
        gaps: [{ from: "2025-02", to: "2025-04" }],
        sources: ["connected", "manual"],
      },
    ]);
  });

  it("returns no rows and runs no query when no account id is a whole UUID", async () => {
    const { service, query } = build();
    const id = "0a1b2c3d-0000-4000-8000-000000000001";
    // Text before or after a UUID makes it not a UUID.
    expect(
      await service.getAccountSnapshots("u1", {
        from: "2025-01",
        to: "2025-02",
        accountIds: [`x${id}`, `${id}x`, "not-an-id"],
      }),
    ).toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it("gives an account with no gaps and no recorded sources empty lists", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        {
          accountId: "a1",
          first: 24_300,
          last: 24_300,
          recorded: 1,
          sources: null,
        },
        {
          accountId: "a2",
          first: 24_300,
          last: 24_300,
          recorded: 1,
          sources: "{}",
        },
        {
          accountId: "a3",
          first: 24_300,
          last: 24_300,
          recorded: 1,
          sources: ["manual"],
        },
      ])
      .mockResolvedValueOnce([]);
    const { service } = build(query);
    const coverage = await service.getDataCoverage("u1");
    // 24300 = 2025 * 12 + 0, which is January 2025.
    expect(coverage).toEqual([
      {
        accountId: "a1",
        firstMonth: "2025-01",
        lastMonth: "2025-01",
        recordedMonths: 1,
        gaps: [],
        sources: [],
      },
      {
        accountId: "a2",
        firstMonth: "2025-01",
        lastMonth: "2025-01",
        recordedMonths: 1,
        gaps: [],
        sources: [],
      },
      {
        accountId: "a3",
        firstMonth: "2025-01",
        lastMonth: "2025-01",
        recordedMonths: 1,
        gaps: [],
        sources: ["manual"],
      },
    ]);
  });

  it("reads no tax records for a date with anything before or after YYYY-MM-DD, or no such day", async () => {
    const { service, qb } = build();
    expect(
      await service.getTaxRecords("u1", {
        fromDate: "2025-02-29",
        toDate: "2026-03-31",
      }),
    ).toEqual([]);
    expect(
      await service.getTaxRecords("u1", {
        fromDate: "2025-04-01",
        toDate: "2026-04-31",
      }),
    ).toEqual([]);
    expect(
      await service.getTaxRecords("u1", {
        fromDate: "x2025-04-01",
        toDate: "2026-03-31",
      }),
    ).toEqual([]);
    expect(
      await service.getTaxRecords("u1", {
        fromDate: "2025-04-01",
        toDate: "2026-03-31x",
      }),
    ).toEqual([]);
    expect(qb.select).not.toHaveBeenCalled();
  });

  it("selects tax-record columns explicitly, with no receipt or notes column", async () => {
    const { service, qb } = build();
    expect(
      await service.getTaxRecords("u1", {
        fromDate: "x",
        toDate: "2026-03-31",
      }),
    ).toEqual([]);
    await service.getTaxRecords("u1", {
      fromDate: "2025-04-01",
      toDate: "2026-03-31",
    });
    const cols = (qb.select.mock.calls[0] as unknown as [Array<string>])[0];
    expect(cols).toContain("t.id");
    expect(cols.filter((c) => /receipt|notes/i.test(c))).toEqual([]);
    expect(qb.where).toHaveBeenCalledWith("t.user_id = :userId", {
      userId: "u1",
    });
  });

  it("returns accounts without connection ids and with numbers", async () => {
    const { service, accountFind } = build();
    const [a] = await service.getAccounts("u1");
    expect(a).toMatchObject({
      balance: 10.5,
      monthlyContribution: 3,
      interestRate: null,
      isCurrent: true,
    });
    expect(a).not.toHaveProperty("connectionId");
    expect((accountFind.mock.calls[0] as unknown as [{ where: unknown }])[0].where).toEqual({
      userId: "u1",
      closedOn: IsNull(),
    });
  });

  it("reads closed accounts apart, for this user only", async () => {
    const { service, accountFind } = build();
    await service.getClosedAccounts("u1");
    expect(accountFind).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1", closedOn: Not(IsNull()) } }),
    );
  });
});

describe("AgentDataService.getAccounts carries joint ownership (E34)", () => {
  it("selects and returns ownership and sharePercent, so MCP reads count the user's share", async () => {
    const accountFind = vi.fn(async () => [
      {
        id: "a1",
        name: "Joint saver",
        type: "Saving",
        balance: "10000",
        interestRate: null,
        monthlyContribution: null,
        termMonths: null,
        fixedRateEndDate: null,
        currency: "GBP",
        isCurrent: true,
        ownership: "joint",
        sharePercent: 40,
      },
    ]);
    const service = agentData(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { getProfile: async () => ({}) } as never,
      { find: accountFind } as never,
      {} as never,
      {} as never,
    );
    const [a] = await service.getAccounts("u1");
    expect(a).toMatchObject({ ownership: "joint", sharePercent: 40 });
    const select = (
      accountFind.mock.calls[0] as unknown as [{ select: Record<string, boolean> }]
    )[0].select;
    expect(select).toMatchObject({ ownership: true, sharePercent: true });
  });

  it("selects and returns a mortgage's repayment type and a card's 0% end date (leftovers 3, 6)", async () => {
    const row = {
      balance: "-1000",
      interestRate: null,
      monthlyContribution: null,
      termMonths: null,
      fixedRateEndDate: null,
      currency: "GBP",
      isCurrent: true,
      ownership: "sole",
      sharePercent: null,
    };
    const accountFind = vi.fn(async () => [
      {
        ...row,
        id: "m1",
        name: "Home",
        type: "Mortgage",
        repaymentType: "interest-only",
      },
      {
        ...row,
        id: "c1",
        name: "Card",
        type: "Credit Card",
        promoZeroPercentUntil: "2027-02-01",
      },
    ]);
    const service = agentData(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { getProfile: async () => ({}) } as never,
      { find: accountFind } as never,
      {} as never,
      {} as never,
    );
    const [m, c] = await service.getAccounts("u1");
    expect(m).toMatchObject({
      repaymentType: "interest-only",
      promoZeroPercentUntil: null,
    });
    expect(c).toMatchObject({
      repaymentType: null,
      promoZeroPercentUntil: "2027-02-01",
    });
    const select = (
      accountFind.mock.calls[0] as unknown as [{ select: Record<string, boolean> }]
    )[0].select;
    expect(select).toMatchObject({
      repaymentType: true,
      promoZeroPercentUntil: true,
    });
  });
});

const optionsOf = (find: ReturnType<typeof vi.fn>) =>
  (find.mock.calls[0] as unknown as [Record<string, unknown>])[0];

describe("AgentDataService.queryTransactions", () => {
  function build(rows: Array<Record<string, unknown>> = []) {
    const find = vi.fn(async () => rows);
    const service = agentData(
      {} as never,
      {} as never,
      { find } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    return { service, find };
  }

  it("reads only the caller's transactions, newest first, 30 by default", async () => {
    const { service, find } = build();
    await service.queryTransactions("u1", {});
    expect(optionsOf(find)).toEqual({
      where: { userId: "u1" },
      order: { timestamp: "DESC" },
      take: 30,
    });
  });

  it("narrows by account and category, and keeps the user filter", async () => {
    const { service, find } = build();
    await service.queryTransactions("u1", {
      accountId: "a1",
      category: "Food",
      limit: 5,
    });
    expect(optionsOf(find)).toMatchObject({
      where: { userId: "u1", accountId: "a1", category: "Food" },
      take: 5,
    });
  });

  it("filters by a date range, an open start or an open end", async () => {
    const start = "2026-01-01T00:00:00.000Z";
    const end = "2026-01-31T23:59:59.000Z";
    const cases: Array<[Record<string, string>, Record<string, unknown>]> = [
      [
        { startDate: start, endDate: end },
        { type: "between", value: [new Date(start), new Date(end)] },
      ],
      [{ startDate: start }, { type: "moreThanOrEqual", value: new Date(start) }],
      [{ endDate: end }, { type: "lessThanOrEqual", value: new Date(end) }],
      [{}, {}],
    ];
    for (const [filters, expected] of cases) {
      const { service, find } = build();
      await service.queryTransactions("u1", filters);
      const where = optionsOf(find).where as Record<string, unknown>;
      expect(where.userId).toBe("u1");
      if (Object.keys(expected).length === 0) {
        expect(where).not.toHaveProperty("timestamp");
      } else {
        expect(where.timestamp).toMatchObject(expected);
      }
    }
  });

  it("returns each transaction with a numeric amount (0 when unreadable) and an ISO time", async () => {
    const { service } = build([
      {
        id: "t1",
        userId: "u1",
        accountId: "a1",
        amount: "-42.50",
        description: "Shop",
        category: "Food",
        timestamp: new Date("2026-01-05T10:00:00.000Z"),
      },
      {
        id: "t2",
        userId: "u1",
        accountId: "a1",
        amount: "not a number",
        description: "Odd",
        category: null,
        timestamp: new Date("2026-01-04T10:00:00.000Z"),
      },
    ]);
    expect(await service.queryTransactions("u1", {})).toEqual([
      {
        id: "t1",
        accountId: "a1",
        amount: -42.5,
        description: "Shop",
        category: "Food",
        timestamp: "2026-01-05T10:00:00.000Z",
      },
      {
        id: "t2",
        accountId: "a1",
        amount: 0,
        description: "Odd",
        category: null,
        timestamp: "2026-01-04T10:00:00.000Z",
      },
    ]);
  });
});

/** A work log row as the repository returns it (the decimal transformer gives numbers). */
const workLogRow = (over: Partial<WorkLogEntry> = {}): WorkLogEntry => ({
  id: "w1",
  userId: "u1",
  date: "2026-01-12",
  description: "Site visit",
  hoursWorked: 7.5,
  hourlyRate: 45,
  // 7.5 hours at £45 an hour = £337.50.
  amount: 337.5,
  clientName: "Private client",
  incomeSource: "self-employed",
  invoiceId: null,
  notes: "private note",
  createdAt: new Date("2026-01-12T09:00:00.000Z"),
  updatedAt: new Date("2026-01-12T09:30:00.123Z"),
  ...over,
});

function workLogService(rows: Array<WorkLogEntry> = [], total = rows.length) {
  const findAndCount = vi.fn(
    async (_options?: FindManyOptions<WorkLogEntry>): Promise<[Array<WorkLogEntry>, number]> => [
      rows,
      total,
    ],
  );
  const { service } = build(undefined, { findAndCount, find: async () => [] });
  return { service, findAndCount };
}

describe("AgentDataService.getWorkLogEntries (change-set spec PR C, unit)", () => {
  const JANUARY = {
    fromDate: "2026-01-01",
    toDate: "2026-01-31",
    limit: MAX_WORK_LOG_ROWS,
  };

  it("filters by the caller's user id and the date range in the query, never selecting notes", async () => {
    const { service, findAndCount } = workLogService([
      workLogRow(),
      workLogRow({ id: "w2", invoiceId: "inv-1" }),
    ]);
    const out = await service.getWorkLogEntries("u1", JANUARY);
    const options = findAndCount.mock.calls[0]?.[0];
    expect(options?.where).toEqual({
      userId: "u1",
      date: Between("2026-01-01", "2026-01-31"),
    });
    expect(options?.select).not.toHaveProperty("notes");
    expect(options?.select).not.toHaveProperty("userId");
    expect(out).toEqual({
      entries: [
        {
          id: "w1",
          date: "2026-01-12",
          description: "Site visit",
          clientName: "Private client",
          hoursWorked: 7.5,
          hourlyRate: 45,
          amount: 337.5,
          billed: false,
          updatedAt: "2026-01-12T09:30:00.123Z",
        },
        expect.objectContaining({ id: "w2", billed: true }),
      ],
      total: 2,
    });
    expect(JSON.stringify(out)).not.toMatch(/private note/);
  });

  it("reads at most 500 rows in SQL and reports the full count from the separate count", async () => {
    const { service, findAndCount } = workLogService([workLogRow()], 1234);
    const out = await service.getWorkLogEntries("u1", JANUARY);
    expect(findAndCount.mock.calls[0]?.[0]).toMatchObject({
      take: 500,
      order: { date: "ASC", id: "ASC" },
      where: { userId: "u1" },
    });
    expect(out.total).toBe(1234);
    expect(out.entries).toHaveLength(1);
  });

  it("clamps the limit to 1..500, never to TypeORM's take: 0 (no limit)", async () => {
    const { service, findAndCount } = workLogService();
    await service.getWorkLogEntries("u1", { ...JANUARY, limit: 501 });
    await service.getWorkLogEntries("u1", { ...JANUARY, limit: 0 });
    await service.getWorkLogEntries("u1", { ...JANUARY, limit: 20 });
    expect(findAndCount.mock.calls.map((c) => c[0]?.take)).toEqual([500, 1, 20]);
  });

  it("narrows by billed both ways in the query", async () => {
    const { service, findAndCount } = workLogService();
    await service.getWorkLogEntries("u1", { ...JANUARY, billed: true });
    await service.getWorkLogEntries("u1", { ...JANUARY, billed: false });
    expect(findAndCount.mock.calls[0]?.[0]?.where).toHaveProperty("invoiceId", Not(IsNull()));
    expect(findAndCount.mock.calls[1]?.[0]?.where).toHaveProperty("invoiceId", IsNull());
  });

  it("never queries for a malformed or impossible date", async () => {
    const { service, findAndCount } = workLogService();
    for (const range of [
      { ...JANUARY, fromDate: "2026-1-1" },
      { ...JANUARY, fromDate: "2026-02-30" },
      { ...JANUARY, toDate: "2026-13-01" },
      { ...JANUARY, toDate: "2027-02-29" },
    ]) {
      expect(await service.getWorkLogEntries("u1", range)).toEqual({
        entries: [],
        total: 0,
      });
    }
    expect(findAndCount).not.toHaveBeenCalled();
    await service.getWorkLogEntries("u1", { ...JANUARY, toDate: "2028-02-29" });
    expect(findAndCount).toHaveBeenCalledTimes(1);
  });
});

const invoiceRow = (over: Partial<Invoice> = {}): Invoice =>
  Object.assign(new Invoice(), {
    id: "i1",
    userId: "u1",
    invoiceNumber: "INV-0007",
    status: "draft",
    clientName: "Acme Ltd",
    clientEmail: "accounts@example.invalid",
    clientAddress: "1 High Street",
    issueDate: "2026-02-01",
    dueDate: "2026-03-03",
    paidDate: null,
    subtotal: 1,
    vatRatePct: 20,
    vatAmount: 1,
    total: 1,
    notes: "private note",
    taxRecordId: null,
    createdAt: new Date("2026-02-01T09:00:00.000Z"),
    updatedAt: new Date("2026-02-01T09:30:00.456Z"),
    ...over,
  });

const linkedEntry = (over: Partial<WorkLogEntry>): WorkLogEntry =>
  Object.assign(new WorkLogEntry(), over);

function invoiceService(rows: Array<Invoice>, entries: Array<WorkLogEntry>) {
  const findAndCount = vi.fn(
    async (_options?: FindManyOptions<Invoice>): Promise<[Array<Invoice>, number]> => [
      rows,
      rows.length,
    ],
  );
  const find = vi.fn(async () => entries);
  const findOne = vi.fn(async () => null);
  const { service } = build(
    undefined,
    { findAndCount: async () => [[], 0], find },
    { findAndCount },
    { findOne },
  );
  return { service, findAndCount, find, findOne };
}

describe("AgentDataService.getInvoices (change-set spec PR F, unit)", () => {
  it("works a draft's totals out from its entries and keeps a void invoice's stored figures", async () => {
    const { service, findAndCount, find } = invoiceService(
      [
        invoiceRow(),
        invoiceRow({
          id: "i2",
          status: "void",
          subtotal: 100,
          vatRatePct: null,
          vatAmount: 0,
          total: 100,
          invoiceNumber: "2025-17",
          voidedEntryIds: ["w8", "w9"],
        }),
      ],
      [
        linkedEntry({ id: "w1", invoiceId: "i1", hoursWorked: 7.5, amount: 337.5 }),
        linkedEntry({ id: "w2", invoiceId: "i1", hoursWorked: 2, amount: 90.25 }),
      ],
    );
    const out = await service.getInvoices("u1", { status: "draft", limit: 500 });
    // By hand: subtotal 337.50 + 90.25 = 427.75; VAT 20% of 427.75 = 85.55 exactly; total
    // 427.75 + 85.55 = 513.30. The stored 1/1/1 on the draft are not read.
    expect(out.invoices[0]).toMatchObject({
      id: "i1",
      lineCount: 2,
      subtotal: 427.75,
      vatRatePct: 20,
      vatAmount: 85.55,
      total: 513.3,
      workLogEntryIds: ["w1", "w2"],
      updatedAt: "2026-02-01T09:30:00.456Z",
    });
    expect(out.invoices[0]?.ownNumber).toBe(false);
    // A void invoice holds no entries: its stored figures and the count of what it billed.
    expect(out.invoices[1]).toMatchObject({
      lineCount: 2,
      subtotal: 100,
      total: 100,
      workLogEntryIds: [],
      ownNumber: true,
    });
    expect(out.settingsUpdatedAt).toBeNull();
    const options = findAndCount.mock.calls[0]?.[0];
    expect(options?.where).toEqual({ userId: "u1", status: "draft" });
    expect(options?.select).not.toHaveProperty("clientEmail");
    expect(options?.select).not.toHaveProperty("clientAddress");
    expect(options?.select).not.toHaveProperty("notes");
    expect(find.mock.calls[0]).toEqual([
      expect.objectContaining({
        where: expect.objectContaining({ userId: "u1" }),
        order: { date: "ASC", id: "ASC" },
      }),
    ]);
    expect(JSON.stringify(out)).not.toMatch(/example\.invalid|High Street|private note/);
  });

  it("clamps the limit to 1..500 and reads no entries for no invoices", async () => {
    const { service, findAndCount, find } = invoiceService([], []);
    await service.getInvoices("u1", { limit: 0 });
    await service.getInvoices("u1", { limit: 900 });
    expect(findAndCount.mock.calls.map((c) => c[0]?.take)).toEqual([1, 500]);
    expect(findAndCount.mock.calls[0]?.[0]?.where).toEqual({ userId: "u1" });
    expect(find).not.toHaveBeenCalled();
  });
});
