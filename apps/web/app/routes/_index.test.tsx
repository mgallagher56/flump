import type { FeatureKey } from "@flump/api-contract";
import {
  buildFinancialPicture,
  financialPictureInputFromRows,
  getCurrentUKTaxYear,
} from "@flump/finance-engine";
import type { ReactNode } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { loadHomeApps } from "~/features/ai-connections/waitingApps.server";
import { loadWorkspacePicture } from "~/services/backend-client.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { loader } from "./_index";

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    redirect: actual.redirect,
    useNavigate: () => vi.fn(),
    useLoaderData: vi.fn(),
    Link: ({
      children,
      to,
      style,
      className,
    }: {
      children: ReactNode;
      to: string;
      style?: any;
      className?: string;
    }) => (
      <a className={className} href={to} style={style}>
        {children}
      </a>
    ),
  };
});

vi.mock("~/utils/auth.server", () => ({
  getAuthSession: vi.fn().mockResolvedValue({ user: null, accessToken: null }),
}));

vi.mock("~/services/backend-client.server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/services/backend-client.server")>();
  return { ...actual, loadWorkspacePicture: vi.fn(actual.loadWorkspacePicture) };
});

vi.mock("~/services/root-features.server", () => ({
  loadRootFeatures: vi.fn().mockResolvedValue(null),
}));

vi.mock("~/features/ai-connections/waitingApps.server", () => ({
  loadHomeApps: vi.fn().mockResolvedValue({ waiting: [], hasApproved: false, features: null }),
}));

vi.mock("~/features/dashboard/components/HomeDashboard/HomeDashboard", () => ({
  HomeDashboard: () => <div id="mock-home-dashboard">Mock Dashboard</div>,
}));

/**
 * The shared loader's result for these rows: the rows as given and the picture the engine builds
 * from them, as `loadWorkspacePicture` returns it.
 */
const loaderArgs = (url: string) =>
  ({ request: new Request(url), params: {}, context: {} }) as never;

function mockWorkspace(rows: any) {
  const picture = rows.user
    ? buildFinancialPicture(
        financialPictureInputFromRows({
          profile: rows.userProfile ?? null,
          accounts: rows.accounts ?? [],
          accountDetails: rows.accountDetails ?? [],
          budgetEntries: rows.budgetEntries ?? [],
          taxRecords: rows.taxRecords ?? [],
        }),
      )
    : null;
  return vi.mocked(loadWorkspacePicture).mockResolvedValueOnce({
    closedAccounts: [],
    ...rows,
    picture,
  });
}

const openWith = async (introsSeen: Array<string>, accounts: Array<object> = []) => {
  mockWorkspace({
    user: { id: "u1", email: "real@example.com" },
    accounts,
    accountDetails: [],
    budgetEntries: [],
    taxRecords: [],
    userProfile: { onboardingCompleted: false, introsSeen },
  });
  return loader(loaderArgs("http://localhost/"));
};
const location = (result: unknown) =>
  result instanceof Response ? result.headers.get("Location") : null;

const at = async (overrides: object) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-14T12:00:00Z"));
  try {
    mockWorkspace({
      user: { id: "u1", email: "real@example.com" },
      accounts: [],
      accountDetails: [],
      budgetEntries: [],
      taxRecords: [],
      userProfile: { onboardingCompleted: true },
      ...overrides,
    });
    const data: unknown = await loader(loaderArgs("http://localhost/"));
    return data;
  } finally {
    vi.useRealTimers();
  }
};

describe("_index route", () => {
  it("sends signed-out ?demo=true to the marketing site like any visitor (the sandbox is gone)", async () => {
    const request = new Request("http://localhost/?demo=true");
    const result = (await loader({ request, params: {}, context: {} } as any)) as Response;
    expect(result.status).toBe(302);
    expect(result.headers.get("Location")).toBe("http://localhost:3001");
  });

  it("signed-in ?demo=true returns the real workspace, never demo data", async () => {
    mockWorkspace({
      user: { id: "u1", email: "real@example.com" },
      accounts: [],
      accountDetails: [],
      budgetEntries: [],
      taxRecords: [],
      userProfile: { onboardingCompleted: true },
    } as any);
    const data = (await loader(loaderArgs("http://localhost/?demo=true"))) as any;
    expect(data.user.email).toBe("real@example.com");
    expect(JSON.stringify(data)).not.toContain("demo@flump.app");
    expect(data).not.toHaveProperty("isDemo");
  });

  it("gives way to Clear view when it is chosen and open", async () => {
    vi.mocked(loadRootFeatures).mockResolvedValueOnce(["clearView"]);
    const chosen = { onboardingCompleted: true, clearView: true };
    expect(location(await at({ accessToken: "token-clear", userProfile: chosen }))).toBe(
      "/app/clear-view",
    );
  });

  it("opens set-up until it is finished or left with Save and exit", async () => {
    expect(location(await openWith([]))).toBe("/app/welcome");
    expect(location(await openWith(["tour"]))).toBe("/app/onboarding");
    expect(await openWith(["tour", "setup"])).toMatchObject({
      user: { email: "real@example.com" },
      finishSetupAt: "/app/onboarding",
    });
    // Once something is added, the checklist asks for the rest in the row's place.
    const cash = { id: "a1", name: "Everyday", type: "Current", balance: 100 };
    expect(await openWith(["tour", "setup"], [cash])).toMatchObject({ finishSetupAt: null });
  });

  it("marks the budget step from saved rows or the finished wizard, never the stored default flag", async () => {
    const run = async (budgetEntries: Array<unknown>, steps: Array<string> = []) => {
      mockWorkspace({
        user: { id: "u1", email: "real@example.com" },
        accounts: [],
        accountDetails: [],
        budgetEntries,
        taxRecords: [],
        userProfile: { onboardingCompleted: true, setupChecklistCompletedSteps: steps },
      } as any);
      const request = new Request("http://localhost/");
      return ((await loader({ request, params: {}, context: {} } as any)) as any).hasBudget;
    };
    // An old row still flagged as a default is a saved row like any other (system audit
    // leftovers, item 5): the flag is not read.
    expect(
      await run([{ id: "b1", name: "Rent", category: "housing", amount: 900, isDefault: true }]),
    ).toBe(true);
    expect(await run([])).toBe(false);
    expect(await run([], ["budget"])).toBe(true);
  });

  it("never invents an estimated tax due figure from tax records", async () => {
    mockWorkspace({
      user: { id: "u1", email: "real@example.com" },
      accounts: [],
      accountDetails: [],
      budgetEntries: [],
      taxRecords: [{ type: "income", amount: 100_000, date: "2019-05-01", frequency: "annual" }],
      userProfile: { onboardingCompleted: true },
    } as any);
    const request = new Request("http://localhost/");
    const data = (await loader({ request, params: {}, context: {} } as any)) as any;
    expect(data.taxData.estimatedTaxDue).toBeNull();
  });

  it("estimates tax due from the engine for current-year rental income (C-11)", async () => {
    const year = getCurrentUKTaxYear();
    const date = `${year.slice(0, 4)}-05-01`;
    const record = (id: string, type: string, category: string, amount: number) => ({
      id,
      userId: "u1",
      type,
      source: "rental",
      category,
      name: category,
      amount,
      frequency: "annual",
      date,
      endDate: `${Number(year.slice(0, 4)) + 1}-04-05`,
    });
    mockWorkspace({
      user: { id: "u1", email: "real@example.com" },
      accounts: [],
      accountDetails: [],
      budgetEntries: [],
      taxRecords: [
        record("r1", "income", "rental_income", 12_000),
        record("r2", "expense", "repairs_maintenance", 2000),
      ],
      userProfile: {
        onboardingCompleted: true,
        annualSalary: 30_000,
        employmentType: "employed",
        taxRegion: "SCOTLAND",
      },
    } as any);
    const data = (await loader({
      request: new Request("http://localhost/"),
      params: {},
      context: {},
    } as any)) as any;
    // Scottish rates on non-savings income (owner decision 7). Salary 30,000 is taxable 17,430,
    // past the basic band's top (16,956 in 2026/27, 14,921 in 2025/26), so all 10,000 of rental
    // profit falls in the intermediate band (to 31,092): 10,000 x 21% = 2,100.
    expect(data.taxData.estimatedTaxDue).toBe(2100);
    // The estimate uses Scottish rates, so no England bands note travels with it any more.
    expect(data.taxData.estimatedTaxDueNotes).not.toContain(
      "Uses England, Wales and Northern Ireland Income Tax bands.",
    );
  });

  it("counts the seeded home Property account once in net worth, labelled (D3)", async () => {
    mockWorkspace({
      user: { id: "u1", email: "real@example.com" },
      accounts: [
        { id: "c", name: "Cash", type: "Saving", balance: 21_000 },
        { id: "p", name: "Pension", type: "Pension", balance: 96_000 },
        { id: "m", name: "Mortgage", type: "Mortgage", balance: 186_000 },
        { id: "h", name: "Home (your estimate)", type: "Property", balance: 310_000 },
      ],
      accountDetails: [],
      budgetEntries: [],
      taxRecords: [],
      // A profile homeValue (never stored by the backend) is not added on top.
      userProfile: { onboardingCompleted: true, housingStatus: "mortgage", homeValue: 500_000 },
    } as any);
    const data = (await loader({
      request: new Request("http://localhost/"),
      params: {},
      context: {},
    } as any)) as any;
    // 21,000 cash + 310,000 home - 186,000 mortgage = 145,000; the 96,000 pension is left out
    // by default.
    expect(data.accountsData.netWorth).toBe(145_000);
    expect(data.accountsData.totalAssets).toBe(331_000);
    expect(data.accountsData.homeEstimate).toBe(310_000);
    expect(data.accountsData.leftOut).toEqual(["pension"]);
  });

  it("passes the latest earlier recorded month for the hero delta, and nothing else", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-14T12:00:00Z"));
    try {
      mockWorkspace({
        user: { id: "u1", email: "real@example.com" },
        accounts: [{ id: "c", name: "Cash", type: "Saving", balance: 5320 }],
        accountDetails: [
          { accountId: "c", year: 2026, month: 9, value: 4800 },
          { accountId: "c", year: 2026, month: 10, value: 5000 },
        ],
        budgetEntries: [],
        taxRecords: [],
        userProfile: { onboardingCompleted: true },
      } as any);
      const data = (await loader({
        request: new Request("http://localhost/"),
        params: {},
        context: {},
      } as any)) as any;
      expect(data.netWorthPrior).toEqual({ month: "2026-10", netWorth: 5000 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("counts an account closed since in the month before it closed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-14T12:00:00Z"));
    try {
      mockWorkspace({
        user: { id: "u1", email: "real@example.com" },
        accounts: [{ id: "c", name: "Cash", type: "Saving", balance: 5320 }],
        closedAccounts: [
          { id: "o", name: "Old", type: "Saving", balance: 0, closedOn: "2026-11-02" },
        ],
        // October: 5,000 and 700.
        accountDetails: [
          { accountId: "c", year: 2026, month: 10, value: 5000 },
          { accountId: "o", year: 2026, month: 10, value: 700 },
          { accountId: "o", year: 2026, month: 11, value: 0 },
        ],
        budgetEntries: [],
        taxRecords: [],
        userProfile: { onboardingCompleted: true },
      });
      const data: unknown = await loader(loaderArgs("http://localhost/"));
      expect(data).toMatchObject({
        netWorthPrior: { month: "2026-10", netWorth: 5700 },
        accountsData: { netWorth: 5320 },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("passes the fitted trend bars for the last recorded months plus today's bar, joint share applied", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-14T12:00:00Z"));
    try {
      mockWorkspace({
        user: { id: "u1", email: "real@example.com" },
        // A joint account at the default 50% share: 4,000, 6,000 and 8,000 recorded count as
        // 2,000, 3,000 and 4,000. November (9,000 * 0.5 = 4,500) is not checked in yet, so it is today's bar.
        accounts: [
          { id: "c", name: "Joint", type: "Current Account", balance: 9000, ownership: "joint" },
        ],
        accountDetails: [
          { accountId: "c", year: 2026, month: 8, value: 4000 },
          { accountId: "c", year: 2026, month: 9, value: 6000 },
          { accountId: "c", year: 2026, month: 10, value: 8000 },
        ],
        budgetEntries: [],
        taxRecords: [],
        userProfile: { onboardingCompleted: true },
      } as any);
      const data = (await loader({
        request: new Request("http://localhost/"),
        params: {},
        context: {},
      } as any)) as any;
      // Fitted range 2,000 to 4,500 (spread 2,500): 30, 58, 86, 100.
      expect(
        data.netWorthTrend.bars.map((b: any) => [
          b.month,
          b.netWorth,
          b.fittedHeight,
          b.latest,
          b.isToday,
        ]),
      ).toEqual([
        ["2026-08", 2000, 30, false, false],
        ["2026-09", 3000, 58, false, false],
        ["2026-10", 4000, 86, false, false],
        ["2026-11", 4500, 100, true, true],
      ]);
      expect(data.netWorthTrend.today).toEqual({ month: "2026-11", netWorth: 4500 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("passes trend bars for fewer than three recorded months and null when none are recorded", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-14T12:00:00Z"));
    try {
      mockWorkspace({
        user: { id: "u1", email: "real@example.com" },
        accounts: [{ id: "c", name: "Cash", type: "Saving", balance: 5320 }],
        accountDetails: [
          { accountId: "c", year: 2026, month: 9, value: 4800 },
          { accountId: "c", year: 2026, month: 10, value: 5000 },
        ],
        budgetEntries: [],
        taxRecords: [],
        userProfile: { onboardingCompleted: true },
      } as any);
      const twoRecorded = await loader({
        request: new Request("http://localhost/"),
        params: {},
        context: {},
      } as LoaderFunctionArgs);
      expect(twoRecorded).toMatchObject({
        netWorthTrend: { bars: [{ month: "2026-09" }, { month: "2026-10" }, { month: "2026-11" }] },
      });

      mockWorkspace({
        user: { id: "u1", email: "real@example.com" },
        accounts: [{ id: "c", name: "Cash", type: "Saving", balance: 5320 }],
        accountDetails: [],
        budgetEntries: [],
        taxRecords: [],
        userProfile: { onboardingCompleted: true },
      });
      const noneRecorded = await loader({
        request: new Request("http://localhost/"),
        params: {},
        context: {},
      } as LoaderFunctionArgs);
      expect(noneRecorded).toMatchObject({ netWorthTrend: null });
    } finally {
      vi.useRealTimers();
    }
  });

  it("has no earlier month for the hero delta without a history", async () => {
    mockWorkspace({
      user: { id: "u1", email: "real@example.com" },
      accounts: [{ id: "c", name: "Cash", type: "Saving", balance: 5320 }],
      accountDetails: [],
      budgetEntries: [],
      taxRecords: [],
      userProfile: { onboardingCompleted: true },
    } as any);
    const data = (await loader({
      request: new Request("http://localhost/"),
      params: {},
      context: {},
    } as any)) as any;
    expect(data.netWorthPrior).toBeNull();
  });

  it("rejects when the workspace snapshot fails instead of returning zeroed data", async () => {
    const failure = new Error("snapshot failed");
    vi.mocked(loadWorkspacePicture).mockRejectedValueOnce(failure);
    const request = new Request("http://localhost/");
    await expect(loader({ request, params: {}, context: {} } as any)).rejects.toBe(failure);
  });

  const signedInSnapshot = (overrides: Record<string, unknown> = {}) => ({
    user: { id: "u1", email: "real@example.com" },
    accounts: [],
    accountDetails: [],
    budgetEntries: [],
    taxRecords: [],
    userProfile: { onboardingCompleted: true },
    ...overrides,
  });

  it("signed-in loader returns debtData null when the only liability is a mortgage", async () => {
    mockWorkspace(
      signedInSnapshot({
        accounts: [{ id: "m", name: "Home", type: "Mortgage", balance: -200_000 }],
      }) as any,
    );
    const request = new Request("http://localhost/");
    const data = (await loader({ request, params: {}, context: {} } as any)) as any;
    expect(data.debtData).toBeNull();
  });

  it("signed-in loader computes debtData from consumer debts with no invented figures", async () => {
    mockWorkspace(
      signedInSnapshot({
        accounts: [
          {
            id: "c",
            name: "Card",
            type: "Credit Card",
            balance: -2000,
            interestRate: 20,
            monthlyContribution: 80,
          },
        ],
      }) as any,
    );
    const request = new Request("http://localhost/");
    const data = (await loader({ request, params: {}, context: {} } as any)) as any;
    expect(data.debtData.totalDebt).toBe(2000);
    expect(data.debtData.highInterestCount).toBe(1);
    expect(data.debtData.monthlyMinimumTotal).toBe(80);
    expect(data.debtData.monthlyMinimumEstimated).toBe(false);
    expect(JSON.stringify(data.debtData)).not.toContain("October 2026");
    expect(data.debtData).not.toHaveProperty("interestSaved");
  });

  const loadSignedIn = async (overrides: Record<string, unknown>) => {
    mockWorkspace(signedInSnapshot(overrides) as any);
    const request = new Request("http://localhost/");
    return (await loader({ request, params: {}, context: {} } as any)) as any;
  };

  it("reads the AI apps waiting for approval with the page, so their notice is not late", async () => {
    const app = {
      id: "a",
      clientId: "c",
      clientName: "Claude",
      status: "pending" as const,
      createdAt: "2026-12-24T10:00:00.000Z",
      lastUsedAt: null,
    };
    vi.mocked(loadHomeApps).mockResolvedValueOnce({
      waiting: [app],
      hasApproved: true,
      features: null,
    });
    const home = await loadSignedIn({ accessToken: "token" });
    expect(home.appsWaiting).toEqual([app]);
    expect((await loadSignedIn({ accessToken: null })).appsWaiting).toEqual([]);
  });

  it.each<[string, boolean | null, Array<FeatureKey>, boolean]>([
    ["offers to bring figures in", false, ["aiSetUp", "connectAi", "imports", "plus"], true],
    [
      "offers nothing once an app is approved",
      true,
      ["aiSetUp", "connectAi", "imports", "plus"],
      false,
    ],
    ["offers nothing while an area it needs is closed", false, ["connectAi"], false],
  ])("%s", async (_name, hasApproved, open, offered) => {
    vi.mocked(loadHomeApps).mockResolvedValueOnce({ waiting: [], hasApproved, features: open });
    const home = await loadSignedIn({
      accessToken: "token",
      userProfile: { onboardingCompleted: true, introsSeen: ["tour"] },
    });
    expect(home.canOfferFigures).toBe(offered);
  });

  describe("the cards' graphs", () => {
    const salaried = {
      onboardingCompleted: true,
      annualSalary: 40_000,
      pensionPercent: 5,
      pensionEmployerPercent: 3,
      employmentType: "employed",
    };
    const pot = { id: "p", name: "Pot", type: "Pension", balance: 10_000 };

    it("pays both workplace shares into the pension, in the UK only", async () => {
      // 8% of £40,000 is £3,200 a year: 10,000 + 3,200.
      expect(await at({ accounts: [pot], userProfile: salaried })).toMatchObject({
        cardLines: { pension: { estimate: "£13,200 in Nov 2027" }, savings: null },
      });
      expect(
        await at({ accounts: [pot], userProfile: { ...salaried, country: "IE" } }),
      ).toMatchObject({ cardLines: { pension: null } });
    });

    it("counts an account closed since, and opens the dot before this month's check-in", async () => {
      const rows = {
        accounts: [{ id: "c", name: "Cash", type: "Saving", balance: 5320 }],
        closedAccounts: [
          { id: "o", name: "Old", type: "Saving", balance: 0, closedOn: "2026-11-02" },
        ],
        accountDetails: [
          { accountId: "c", year: 2026, month: 10, value: 5000 },
          { accountId: "o", year: 2026, month: 10, value: 700 },
        ],
      };
      expect(await at({ ...rows, latestCheckInMonth: "2026-10" })).toMatchObject({
        cardLines: {
          savings: { labels: [{ text: "£5.7k" }, { text: "£5.3k" }, {}, {}], checkedIn: false },
        },
      });
      expect(await at({ ...rows, latestCheckInMonth: "2026-11" })).toMatchObject({
        cardLines: { savings: { checkedIn: true } },
      });
    });

    it("estimates a debt only when there is a debt-free date", async () => {
      const card = { id: "c", name: "Card", type: "Credit Card", balance: -2000, interestRate: 0 };
      expect(await at({ accounts: [{ ...card, monthlyContribution: 100 }] })).toMatchObject({
        cardLines: { debt: { estimate: "£800 left in Nov 2027" } },
      });
      const neverPaid = { ...card, interestRate: 40, monthlyContribution: 5 };
      expect(await at({ accounts: [neverPaid] })).toMatchObject({ cardLines: { debt: null } });
    });
  });

  it("a user with 0% pension contribution gets employeePercent 0", async () => {
    const data = await loadSignedIn({
      userProfile: { onboardingCompleted: true, pensionPercent: 0, pensionEmployerPercent: 0 },
    });
    expect(data.pensionData.employeePercent).toBe(0);
    expect(data.pensionData.employerPercent).toBe(0);
  });

  it("keeps stored pension percentages and shows nothing invented when absent", async () => {
    const stored = await loadSignedIn({
      userProfile: { onboardingCompleted: true, pensionPercent: "8", pensionEmployerPercent: "4" },
    });
    expect(stored.pensionData.employeePercent).toBe(8);
    expect(stored.pensionData.employerPercent).toBe(4);

    const absent = await loadSignedIn({ userProfile: { onboardingCompleted: true } });
    expect(absent.pensionData.employeePercent).toBeNull();
    expect(absent.pensionData.employerPercent).toBeNull();
  });

  it("never shows gross as take-home when the employment type is unknown", async () => {
    for (const employmentType of [null, undefined, "other", "retired"]) {
      const data = await loadSignedIn({
        userProfile: {
          onboardingCompleted: true,
          annualSalary: 60_000,
          employmentType,
          pensionPercent: 5,
          isSalarySacrifice: true,
        },
      });
      expect(data.forecastData.estimatedTakeHome).toBeNull();
      expect(data.forecastData.takeHomeMissing).toBe("Add employment type");
    }
  });

  it("names the missing pension details when salary and employment type are known", async () => {
    const data = await loadSignedIn({
      userProfile: { onboardingCompleted: true, annualSalary: 60_000, employmentType: "employed" },
    });
    expect(data.forecastData.estimatedTakeHome).toBeNull();
    expect(data.forecastData.takeHomeMissing).toBe(
      "Add pension percentage and salary sacrifice status",
    );
  });

  it("shows a typed take-home as it was entered, with nothing missing", async () => {
    const data = await loadSignedIn({
      userProfile: { onboardingCompleted: true, annualSalary: null, monthlyTakeHome: 2500 },
    });
    // Typed net pay is the take-home itself (owner decision 2 option A): £2,500 a month.
    expect(data.forecastData.estimatedTakeHome).toBe(2500);
    expect(data.forecastData.takeHomeMissing).toBeUndefined();
    // No pension rates were answered: the card shows no 5% and 3% stand-in.
    expect(data.pensionData.employeePercent).toBeNull();
    expect(data.pensionData.employerPercent).toBeNull();
  });

  it("lists every missing take-home input at once", async () => {
    const data = await loadSignedIn({
      userProfile: { onboardingCompleted: true, annualSalary: 60_000 },
    });
    expect(data.forecastData.takeHomeMissing).toBe(
      "Add employment type, pension percentage and salary sacrifice status",
    );
  });

  it("treats empty strings as missing", async () => {
    const data = await loadSignedIn({
      userProfile: {
        onboardingCompleted: true,
        annualSalary: 60_000,
        employmentType: "",
        pensionPercent: "",
      },
    });
    expect(data.forecastData.estimatedTakeHome).toBeNull();
    expect(data.forecastData.takeHomeMissing).toBe(
      "Add employment type, pension percentage and salary sacrifice status",
    );
  });

  it("only counts tax records dated in the current tax year", async () => {
    const currentYear = getCurrentUKTaxYear();
    const startYear = Number(currentYear.slice(0, 4));
    const data = await loadSignedIn({
      taxRecords: [
        { type: "income", amount: 20_000, date: `${startYear}-06-01`, frequency: "one-off" },
        { type: "expense", amount: 5000, date: `${startYear}-07-01`, frequency: "one-off" },
        { type: "income", amount: 90_000, date: "2019-05-01", frequency: "annual" },
        { type: "income", amount: 11_000, date: `${startYear - 1}-06-01`, frequency: "one-off" },
      ],
    });
    expect(data.taxData.totalIncome).toBe(20_000);
    expect(data.taxData.totalExpenses).toBe(5000);
    expect(data.taxData.netProfit).toBe(15_000);
    expect(data.taxData.recordsCount).toBe(2);
  });

  it("computes take-home below gross for a known employment type", async () => {
    const data = await loadSignedIn({
      userProfile: {
        onboardingCompleted: true,
        annualSalary: 60_000,
        employmentType: "employed",
        pensionPercent: 5,
        isSalarySacrifice: true,
      },
    });
    expect(data.forecastData.estimatedTakeHome).toBeGreaterThan(0);
    expect(data.forecastData.estimatedTakeHome).toBeLessThan(5000);
  });

  it("a missing salary yields no salary and no take-home, never 45,000", async () => {
    const data = await loadSignedIn({ userProfile: { onboardingCompleted: true } });
    expect(data.forecastData.annualSalary).toBeNull();
    expect(data.forecastData.estimatedTakeHome).toBeNull();
    expect(data.forecastData.takeHomeMissing).toBeUndefined();
  });

  it("mortgage rate comes from the account, term is null", async () => {
    const data = await loadSignedIn({
      accounts: [{ id: "m", name: "Home", type: "Mortgage", balance: -200_000, interestRate: 3.9 }],
    });
    expect(data.mortgageData.interestRate).toBe(3.9);
    expect(data.mortgageData.remainingTermYears).toBeNull();
  });

  it("mortgage rate comes only from the account; the term is never stored", async () => {
    const data = await loadSignedIn({
      userProfile: { onboardingCompleted: true },
      accounts: [{ id: "m", name: "Home", type: "Mortgage", balance: -200_000 }],
    });
    expect(data.mortgageData.interestRate).toBeNull();
    expect(data.mortgageData.remainingTermYears).toBeNull();
  });

  it("mortgage rate comes from the residential mortgage, never a buy-to-let one listed first", async () => {
    const data = await loadSignedIn({
      accounts: [
        {
          id: "b",
          name: "Flat 2",
          type: "Mortgage",
          accountSubtype: "btl_mortgage",
          balance: -150_000,
          interestRate: 5.9,
        },
        { id: "m", name: "Nationwide", type: "Mortgage", balance: -200_000, interestRate: 3.9 },
      ],
    });
    expect(data.mortgageData.interestRate).toBe(3.9);
  });

  it("the check-in reminder reads the latest completed check-in, not any balance this month (CH-3)", async () => {
    const thisMonth = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
    })
      .format(new Date())
      .slice(0, 7);
    const [y, m] = thisMonth.split("-").map(Number) as [number, number];
    const data = await loadSignedIn({
      accounts: [{ id: "a", name: "Easy access", type: "Saving", balance: 3000 }],
      // A balance saved this month on its own (an edit, or a new account).
      accountDetails: [{ accountId: "a", year: y, month: m, value: 3000 }],
      latestCheckInMonth: "2026-01",
    });
    expect(data.checkIn.lastCheckInMonth).toBe("2026-01");
    expect(data.checkIn).not.toHaveProperty("lastRecordedMonth");
    expect(vi.mocked(loadWorkspacePicture).mock.calls.at(-1)?.[1]).toMatchObject({
      includeCheckIns: true,
    });
  });

  it("passes partDone from the engine: a started check-in with an account still to do (CH-3)", async () => {
    const thisMonth = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
    })
      .format(new Date())
      .slice(0, 7);
    const [y, m] = thisMonth.split("-").map(Number) as [number, number];
    const workspace = {
      accounts: [
        { id: "a", name: "Easy access", type: "Saving", balance: 3000 },
        { id: "b", name: "Current account", type: "Current", balance: 900 },
      ],
      accountDetails: [{ accountId: "a", year: y, month: m, value: 3000, source: "confirmed" }],
      latestCheckInMonth: "2026-01",
    };
    const started = await loadSignedIn({ ...workspace, latestStartedCheckInMonth: thisMonth });
    expect(started.checkIn.partDone).toBe(true);
    // The same balance with no check-in started this month (an edit wrote it) is not part done.
    const notStarted = await loadSignedIn({ ...workspace, latestStartedCheckInMonth: null });
    expect(notStarted.checkIn.partDone).toBe(false);
  });

  it("mortgage rate is null when the account has none", async () => {
    const data = await loadSignedIn({
      accounts: [{ id: "m", name: "Home", type: "Mortgage", balance: -200_000 }],
    });
    expect(data.mortgageData.interestRate).toBeNull();
  });

  it("savings rate is null with no savings balance rather than a default", async () => {
    const data = await loadSignedIn({ userProfile: { onboardingCompleted: true } });
    expect(data.savingsData.weightedInterestRate).toBeNull();
  });

  it("take-home is null when salary is known but pension percent is unknown", async () => {
    const data = await loadSignedIn({
      userProfile: { onboardingCompleted: true, annualSalary: 50_000, isSalarySacrifice: true },
    });
    expect(data.forecastData.estimatedTakeHome).toBeNull();
    expect(data.pensionData.monthlyContributionEst).toBeNull();
  });

  it("take-home is null when salary-sacrifice status is unknown", async () => {
    const data = await loadSignedIn({
      userProfile: { onboardingCompleted: true, annualSalary: 50_000, pensionPercent: 5 },
    });
    expect(data.forecastData.estimatedTakeHome).toBeNull();
    expect(data.pensionData.isSalarySacrifice).toBeNull();
  });

  it("computes take-home and contribution estimate when salary, percent and status are known", async () => {
    const data = await loadSignedIn({
      userProfile: {
        onboardingCompleted: true,
        annualSalary: 60_000,
        employmentType: "employed",
        pensionPercent: 5,
        isSalarySacrifice: true,
      },
    });
    expect(data.forecastData.estimatedTakeHome).toBeGreaterThan(0);
    expect(data.pensionData.isSalarySacrifice).toBe(true);
    expect(data.pensionData.monthlyContributionEst).toBe(250);
  });

  it("0% pension is known: contribution estimate is 0 and take-home is computed", async () => {
    const data = await loadSignedIn({
      userProfile: {
        onboardingCompleted: true,
        annualSalary: 60_000,
        employmentType: "employed",
        pensionPercent: 0,
        isSalarySacrifice: false,
      },
    });
    expect(data.pensionData.monthlyContributionEst).toBe(0);
    expect(data.forecastData.estimatedTakeHome).toBeGreaterThan(0);
  });

  it("totals savings at the user's share, as the Savings page does (SD-2, JO-3)", async () => {
    // Sole ISA £8,000 counts whole; joint saver £10,000 at 50% counts £5,000.
    // 8,000 + 5,000 = £13,000 (the whole balances would give £18,000).
    const data = await loadSignedIn({
      userProfile: { onboardingCompleted: true },
      accounts: [
        { id: "isa", name: "ISA", type: "Investment", balance: 8000 },
        {
          id: "joint",
          name: "Joint saver",
          type: "Saving",
          balance: 10_000,
          ownership: "joint",
          sharePercent: 50,
        },
      ],
    });
    expect(data.savingsData.totalSavingsBalance).toBe(13_000);
    expect(data.savingsData.accountsCount).toBe(2);
  });

  it("redirects signed-out visitors to the marketing site", async () => {
    const request = new Request("http://localhost/");
    const result = (await loader({ request, params: {}, context: {} } as any)) as Response;
    expect(result.status).toBe(302);
    expect(result.headers.get("Location")).toBe("http://localhost:3001");
  });

  it("includes matching pension and mortgage balances from the picture", async () => {
    const data = await loadSignedIn({
      userProfile: {
        onboardingCompleted: true,
        pensionPercent: 5,
        pensionEmployerPercent: 3,
      },
      accounts: [
        {
          id: "pen-1",
          name: "Workplace pension",
          type: "Pension",
          balance: 20_000,
          ownership: "joint",
          sharePercent: 50,
        },
        {
          id: "mtg-1",
          name: "Home mortgage",
          type: "Mortgage",
          balance: -200_000,
          ownership: "joint",
          sharePercent: 50,
        },
      ],
    });
    expect(data.pensionData.totalPensionBalance).toBe(20_000);
    expect(data.pensionData.potsWorking.total).toBe(data.pensionData.totalPensionBalance);
    expect(data.mortgageData.mortgageBalance).toBe(100_000);
    expect(data.mortgageData.working.total).toBe(data.mortgageData.mortgageBalance);
  });
});
