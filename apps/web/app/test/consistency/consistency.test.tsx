/**
 * Cross-page consistency harness (E23 section 9.2), web half. For every persona fixture it runs
 * the real loaders on the persona's saved rows, renders the pages that show a derived figure and
 * collects every `[data-figure]` element. Each figure must equal the engine's financial picture,
 * on every surface it appears. The MCP half is packages/mcp/src/__tests__/consistency.test.ts.
 *
 * A page that computes one of these figures locally (or reads it from the browser) drifts from
 * the picture for at least one persona and fails here.
 *
 * Shared test infrastructure, not a component, so the colocation law does not apply.
 */
import {
  buildFinancialPicture,
  categorizeAccountType,
  countsTowardNetWorth,
  financialPictureInputFromRows,
  isBuyToLetAccount,
  isFigureKnown,
  netWorthChoicesAvailable,
  offersAnyNetWorthChoice,
  PortfolioSnapshot,
  resolveNetWorthScope,
  selectLoanToValue,
  withWholeBalances,
} from "@flump/finance-engine";
import type { FinancialPicture, NetWorthBasis } from "@flump/finance-engine";
import { PERSONAS } from "@flump/finance-engine/testing";
import type { PersonaFixture, PersonaName } from "@flump/finance-engine/testing";
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const loaderState = vi.hoisted(() => ({ data: null as unknown }));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    Link: ({ children }: { children: unknown }) => children,
    useLoaderData: () => loaderState.data,
    useRouteLoaderData: () => undefined,
    useLocation: () => ({ pathname: "/", search: "", hash: "", state: null, key: "default" }),
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
    useFetcher: () => ({ state: "idle", data: undefined, submit: vi.fn(), load: vi.fn() }),
    useRevalidator: () => ({ state: "idle", revalidate: vi.fn() }),
  };
});

vi.mock("~/services/backend-client.server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/services/backend-client.server")>();
  return { ...actual, loadWorkspaceSnapshot: vi.fn(), loadWorkspacePicture: vi.fn() };
});

vi.mock("~/hooks/useUserProfile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/hooks/useUserProfile")>();
  const pages = ["accounts", "budget", "savings", "pension", "mortgage", "tax", "debt"];
  return {
    ...actual,
    useUserProfile: () => ({
      profile: { id: "p", userId: "u", enabledPages: pages, dashboardWidgets: pages },
      setProfile: vi.fn(),
      updateProfile: vi.fn().mockResolvedValue({}),
      markChecklistStep: vi.fn().mockResolvedValue({}),
    }),
  };
});

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 500, height: 300 }}>{children}</div>
    ),
  };
});

import AccountDetailContainer from "~/containers/accounts/accountDetailContainer/AccountDetailContainer";
import AccountsContainer from "~/containers/accounts/accountsContainer/AccountsContainer";
import { isLiabilityType } from "~/containers/accounts/utils";
import BudgetContainer from "~/containers/budget/BudgetContainer";
import { DebtContainer } from "~/containers/debt/DebtContainer";
import MortgageContainer from "~/containers/mortgage/MortgageContainer";
import { buildAccountRows } from "~/features/accounts/accountRows";
import { HomeDashboard } from "~/features/dashboard/components/HomeDashboard/HomeDashboard";
import {
  addMonths,
  buildCheckInRows,
  buildSnapshotHistory,
  londonMonth,
} from "~/features/snapshot/snapshotModel";
import { loader as dashboardLoader } from "~/routes/_index";
import { loader as historyLoader } from "~/routes/app.accounts.history";
import { loader as debtLoader } from "~/routes/app.debt";
import { loadWorkspacePicture, loadWorkspaceSnapshot } from "~/services/backend-client.server";

/**
 * The net worth choice combinations: the four property and student loan ones with pensions counted
 * (the personas' own choice), and the defaults, which leave pensions out.
 */
const ALL_BASES: Array<NetWorthBasis> = [
  { countProperty: true, countStudentLoan: false, countPension: false },
  { countProperty: true, countStudentLoan: false, countPension: true },
  { countProperty: true, countStudentLoan: true, countPension: true },
  { countProperty: false, countStudentLoan: false, countPension: true },
  { countProperty: false, countStudentLoan: true, countPension: true },
];

type CaseName = PersonaName | "noIncomeRows";

const isPersonaName = (key: string): key is PersonaName => key in PERSONAS;
/** The persona names, in fixture order. */
const PERSONA_NAMES = Object.keys(PERSONAS).filter(isPersonaName);

/** One budget with essentials but no income row (suggested-rows shape). */
const NO_INCOME_ROWS: PersonaFixture = {
  ...PERSONAS.sam.fixture,
  budget: PERSONAS.sam.fixture.budget.filter((b) => !b.isIncome),
};
/** The nine personas, plus the no-income-row budget. */
const NAMES: Array<CaseName> = [...PERSONA_NAMES, "noIncomeRows"];
const fixtureFor = (name: CaseName): PersonaFixture =>
  name === "noIncomeRows" ? NO_INCOME_ROWS : PERSONAS[name].fixture;

/** The persona's rows as the backend returns them to a loader. */
function workspace(fixture: PersonaFixture) {
  return {
    user: { id: "persona-user", email: "persona@example.test" },
    userProfile: {
      ...fixture.profile,
      // The persona's saved net worth choices, as the profile row holds them.
      netWorthCountsProperty: fixture.netWorthBasis.countProperty,
      netWorthCountsStudentLoan: fixture.netWorthBasis.countStudentLoan,
      netWorthCountsPension: fixture.netWorthBasis.countPension,
      onboardingCompleted: true,
      setupChecklistCompletedSteps: [],
      enabledPages: ["accounts", "budget", "savings", "pension", "mortgage", "tax", "debt"],
    },
    accounts: fixture.accounts,
    closedAccounts: [],
    accountDetails: fixture.details,
    budgetEntries: fixture.budget.map((b) => ({
      ...b,
      userId: "persona-user",
      isPrimaryIncome: false,
      isDefault: false,
      notes: null,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    })),
    taxRecords: fixture.taxRecords,
    bankConnections: [],
  };
}

const args = (path = "/"): LoaderFunctionArgs => ({
  request: new Request(`http://localhost${path}`),
  url: new URL(`http://localhost${path}`),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});

/** A loader's plain answer; throws when it answered with a Response (a redirect) instead. */
function plainOf<T>(result: T | Response): T {
  if (result instanceof Response) {
    throw new Error(`expected data, got a ${result.status} Response`);
  }
  return result;
}

/** The data of a loader's `data(...)` answer; throws when it answered with a Response instead. */
function dataOf<D>(result: { data: D; init: ResponseInit | null } | Response): D {
  if (result instanceof Response) {
    throw new Error(`expected data, got a ${result.status} Response`);
  }
  return result.data;
}

/** The picture's value for each data-figure key, or null when the figure is unknown. */
function expectedFigures(picture: FinancialPicture): Record<string, number | null> {
  const budget = isFigureKnown(picture.budget) ? picture.budget.value : null;
  return {
    netWorth: picture.netWorth.netWorth,
    liquidCash: picture.netWorth.liquidCash,
    "debt.total": picture.debt.consumerDebt,
    "budget.income": budget?.hasIncome ? budget.income : null,
    "budget.outgoings": budget?.outgoings ?? null,
    "budget.savings": budget?.savings ?? null,
    "budget.surplus": budget?.hasIncome ? budget.surplus : null,
    "safeToSpend.weekly": isFigureKnown(picture.safeToSpend)
      ? picture.safeToSpend.value.weekly
      : null,
    "safeToSpend.monthly": isFigureKnown(picture.safeToSpend)
      ? picture.safeToSpend.value.monthly
      : null,
    monthsOfCover: isFigureKnown(picture.monthsOfCover) ? picture.monthsOfCover.value.months : null,
    "monthsOfCover.liquidCash": isFigureKnown(picture.monthsOfCover)
      ? picture.monthsOfCover.value.liquidCash
      : null,
    "monthsOfCover.monthlyEssentials": isFigureKnown(picture.monthsOfCover)
      ? picture.monthsOfCover.value.monthlyEssentials
      : null,
    "tax.estimatedDue": isFigureKnown(picture.estimatedTaxDue)
      ? picture.estimatedTaxDue.value.amount
      : null,
  };
}

interface Reading {
  key: string;
  surface: string;
  text: string;
  value: number;
  decimals: number;
}

/** Reads en-GB figures: "£1,888", "+£800", "minus £300", "4.5 months", "1 year 10 months", "£264.69". */
function parseFigure(el: Element) {
  const text = el.textContent ?? "";
  // "10 years" (after "More than") or "10+ years" is any figure over 120 months: read it as its
  // lower bound, marked with -1.
  const years = text.match(/(\d+)\+? years$/);
  if (years && !/^About/.test(text)) {
    return { value: Number(years[1]) * 12, decimals: -1 };
  }
  // Breathing room from a year: "About 1 year 10 months" is 22 whole months, marked with -2.
  const yearForm = text.match(/(\d+) years?(?: (\d+) months?)?$/);
  if (yearForm) {
    return { value: Number(yearForm[1]) * 12 + Number(yearForm[2] ?? 0), decimals: -2 };
  }
  const match = text.replaceAll(",", "").match(/\d+(\.\d+)?/);
  if (!match) {
    throw new Error(`no number in figure text "${text}"`);
  }
  const negative = /minus|−|-£|^-/.test(text) || el.getAttribute("data-figure-sign") === "-1";
  const n = Number(match[0]);
  return { value: negative ? -n : n, decimals: match[1] ? match[1].length - 1 : 0 };
}

function collect(container: HTMLElement, surface: string): Array<Reading> {
  return Array.from(container.querySelectorAll("[data-figure]")).map((el) => ({
    key: el.getAttribute("data-figure"),
    surface,
    text: el.textContent ?? "",
    ...parseFigure(el),
  }));
}

/** A displayed figure matches when it equals the engine value at the precision shown. */
function matches(reading: Reading, expected: number): boolean {
  if (reading.decimals === -1) {
    return expected > 120 && expected >= reading.value;
  }
  // Breathing room is shown from its one-decimal figure: from a year as the whole months below
  // it (D9), under a year to the nearest half month (owner, 4 December 2026), worked here by hand.
  if (reading.key === "monthsOfCover") {
    const tenths = Math.round(expected * 10) / 10;
    if (reading.decimals === -2) {
      return Math.max(12, Math.floor(tenths)) === reading.value;
    }
    // Above 0 but under a quarter reads "Less than 0.5 months" (the lead-in can sit outside the
    // figure's element, so the 0.5 is what is read).
    if (tenths > 0 && tenths < 0.25) {
      return reading.value === 0.5;
    }
    return Math.round(tenths * 2) / 2 === reading.value;
  }
  const factor = 10 ** reading.decimals;
  return Math.round(expected * factor) / factor === reading.value;
}

beforeEach(() => {
  vi.stubGlobal("ENV", { VITE_API_URL: "https://api.example.test" });
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ltvText = (percent: number) =>
  new RegExp(
    `Loan to value[^\\d]*${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 })
      .format(percent)
      .replace(".", String.raw`\.`)}%`,
  );

describe.each(NAMES)("persona %s: one figure, every surface", (name) => {
  const fixture = fixtureFor(name);
  // Built through the shared row mapper from the rows the loaders get, so a mapping bug shows up.
  const rows = workspace(fixture);
  const picture = buildFinancialPicture(
    financialPictureInputFromRows({
      profile: rows.userProfile,
      accounts: rows.accounts,
      accountDetails: rows.accountDetails,
      budgetEntries: rows.budgetEntries,
      taxRecords: rows.taxRecords,
    }),
  );
  const expected = expectedFigures(picture);

  it("the shared row mapper gives the same picture as the fixture input", () => {
    // The mapper fills in ownership on each row, so both lists of rows are compared by id, amount and months.
    const { budgetRows, budgetRowsEveryMonth, ...figures } = picture;
    const {
      budgetRows: fixtureRows,
      budgetRowsEveryMonth: fixtureRowsEveryMonth,
      ...fixtureFigures
    } = buildFinancialPicture(fixture);
    expect(figures).toEqual(fixtureFigures);
    const key = (rows: typeof budgetRows) =>
      rows.map((r) => [r.id, r.amount, r.linked ?? null, r.startMonth ?? null, r.endMonth ?? null]);
    expect(key(budgetRows)).toEqual(key(fixtureRows));
    expect(key(budgetRowsEveryMonth)).toEqual(key(fixtureRowsEveryMonth));
  });

  beforeEach(() => {
    vi.mocked(loadWorkspaceSnapshot).mockResolvedValue(workspace(fixture));
    vi.mocked(loadWorkspacePicture).mockResolvedValue({ ...workspace(fixture), picture });
  });

  it("dashboard loader returns the picture's figures", async () => {
    const data = plainOf(await dashboardLoader(args()));
    expect(data.accountsData.netWorth).toBe(expected.netWorth);
    expect(data.accountsData.liquidCash).toBe(expected.liquidCash);
    expect(data.budgetData.safeToSpendWeekly).toBe(expected["safeToSpend.weekly"]);
    expect(data.budgetData.monthsOfCover).toBe(expected.monthsOfCover);
    const totals = isFigureKnown(picture.budget) ? picture.budget.value : null;
    expect(data.budgetData.budgetKnown).toBe(totals !== null);
    if (totals) {
      expect(data.budgetData.monthlyIncome).toBe(totals.income);
      expect(data.budgetData.monthlyExpenses).toBe(totals.outgoings);
      expect(data.budgetData.budgetedSavings).toBe(totals.savings);
    }
    expect(data.debtData?.totalDebt ?? 0).toBe(expected["debt.total"]);
  });

  it("debt loader returns the picture's figures", async () => {
    const data = dataOf(await debtLoader(args("/app/debt")));
    expect(data.debtInputs.totalDebt).toBe(expected["debt.total"]);
    expect(data.debtInputs.liquidSavings).toBe(expected.liquidCash);
    const totals = isFigureKnown(picture.budget) ? picture.budget.value : null;
    expect(data.debtInputs.monthlySurplus).toBe(totals?.hasIncome ? totals.surplus : null);
  });

  it("the Debt page shows the picture's total debt", async () => {
    if (expected["debt.total"] === 0) {
      return;
    }
    loaderState.data = dataOf(await debtLoader(args("/app/debt")));
    const page = render(<DebtContainer />);
    const readings = collect(page.container, "debt page").filter((r) => r.key === "debt.total");
    expect(readings.length).toBeGreaterThan(0);
    for (const r of readings) {
      expect(matches(r, expected["debt.total"])).toBe(true);
    }
    page.unmount();
  });

  it("every rendered figure on the dashboard and Budget page equals the picture", async () => {
    const readings: Array<Reading> = [];

    const dashboard = plainOf(await dashboardLoader(args()));
    const home = render(
      <HomeDashboard
        {...dashboard}
        checklistProps={{
          hasAccounts: dashboard.hasAccounts,
          hasBudget: dashboard.hasBudget,
          hasMortgageAccount: dashboard.hasMortgageAccount,
          hasPension: dashboard.hasPension,
          hasProfile: dashboard.hasProfile,
          hasRunForecast: dashboard.hasRunForecast,
          hasSavings: dashboard.hasSavings,
          hasTax: false,
          completedSteps: [],
        }}
        persistVisibility={false}
      />,
    );
    readings.push(...collect(home.container, "dashboard"));
    home.unmount();

    if (fixture.budget.length > 0) {
      loaderState.data = workspace(fixture);
      const budget = render(<BudgetContainer />);
      // Breathing room now sits inline in the page's scenario zone, so one pass reads it.
      readings.push(...collect(budget.container, "budget overview"));
      budget.unmount();
    }

    // Every key the harness knows about, and nothing it does not.
    for (const r of readings) {
      expect(Object.keys(expected)).toContain(r.key);
    }

    const mismatches = readings.filter((r) => {
      const want = expected[r.key];
      return want === null || want === undefined || !matches(r, want);
    });
    expect(
      mismatches.map((r) => `${r.surface} ${r.key}: shows "${r.text}", engine ${expected[r.key]}`),
    ).toEqual([]);

    // Known figures must actually be on screen somewhere (a page cannot pass by hiding them).
    const shown = new Set(readings.map((r) => r.key));
    if (fixture.accounts.length > 0) {
      expect(shown).toContain("netWorth");
    }
    // The Budget page no longer shows safe to spend under its hero (owner, 20 Dec 2026): it read
    // as a second "left over". Its weekly figure stays on the dashboard, checked above.
    expect(shown).not.toContain("safeToSpend.monthly");
    if (expected.monthsOfCover !== null) {
      expect(shown).toContain("monthsOfCover");
    }
    if (expected["budget.surplus"] !== null) {
      expect(shown).toContain("budget.surplus");
    }
  });

  it("dashboard loader: net worth with the home estimate, take-home and estimated tax due", async () => {
    const data = plainOf(await dashboardLoader(args()));
    expect(data.accountsData.homeEstimate).toBe(picture.netWorth.homeEstimate);
    expect(data.accountsData.totalAssets).toBe(picture.netWorth.totalAssets);
    expect(data.budgetData.takeHomeMonthly).toBe(
      isFigureKnown(picture.takeHome) ? picture.takeHome.value.monthly : null,
    );
    expect(data.forecastData.estimatedTakeHome).toBe(data.budgetData.takeHomeMonthly);
    expect(data.taxData.estimatedTaxDue).toBe(expected["tax.estimatedDue"]);
  });

  it("the Mortgage page shows the picture's loan to value, or none when it is unknown", () => {
    loaderState.data = {
      accounts: rows.accounts,
      accountDetails: rows.accountDetails,
      userProfile: rows.userProfile,
    };
    const page = render(<MortgageContainer />);
    // E16 PR 6: loan to value is a KPI in the saved strip, shown once balance, rate and term are
    // saved. With any of them missing the page shows one prompt and no loan to value at all.
    const strip = page.container.querySelector("#mortgage-saved")?.textContent ?? "";
    // R2-7: with no mortgage at all the page shows its EmptyState instead of the prompt.
    const prompt =
      page.container.querySelector("#mortgage-prompt") ??
      page.container.querySelector("#mortgage-empty");
    expect(strip !== "" || prompt !== null).toBe(true);
    // The home's loan to value worked out from the persona's residential rows alone: every buy to
    // let property and mortgage removed before the engine sees them. A rental's value added to the
    // home (or a buy-to-let loan added to the home's) makes the picture differ from this.
    const residentialRows = rows.accounts.filter((a) => !isBuyToLetAccount(a));
    const residentialLtv = selectLoanToValue(
      new PortfolioSnapshot(withWholeBalances(residentialRows), rows.accountDetails),
    );
    expect(picture.loanToValue).toEqual(residentialLtv);
    // Someone with only a buy-to-let mortgage lands on its tab, which measures that mortgage
    // against its rental (slice 4, HM-4). The home has no loan to value then, and the page shows
    // the whole buy-to-let loan over the whole rental value, never a figure that counts the rental
    // as the home.
    if (strip.includes("Buy to let")) {
      expect(isFigureKnown(residentialLtv)).toBe(false);
      const btlRows = withWholeBalances(rows.accounts.filter((a) => isBuyToLetAccount(a)));
      const sum = (type: string) =>
        btlRows
          .filter((a) => a.type === type)
          .reduce((total, a) => total + Math.abs(Number(a.balance)), 0);
      expect(strip).toMatch(ltvText((sum("Mortgage") / sum("Property")) * 100));
      page.unmount();
      return;
    }
    if (strip !== "" && isFigureKnown(residentialLtv)) {
      expect(strip).toMatch(ltvText(residentialLtv.value.percent));
    }
    if (strip !== "" && isFigureKnown(picture.loanToValue)) {
      // R2-7: shown as entered, at most one decimal and no trailing zero ("60%", "62.5%").
      const ltv = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(
        picture.loanToValue.value.percent,
      );
      expect(strip).toMatch(new RegExp(`Loan to value[^\\d]*${ltv.replace(".", String.raw`\.`)}%`));
    }
    if (!isFigureKnown(picture.loanToValue)) {
      expect(strip).not.toMatch(/Loan to value\d/);
    }
    page.unmount();
  });
});

const pictureOf = (name: PersonaName) => buildFinancialPicture(PERSONAS[name].fixture);

describe("renter and homeowner: the figures E16 PR 3 fixed", () => {
  // 310,000 home + 21,000 cash + 96,000 pension - 186,000 mortgage - 1,800 card - 7,200 loan.
  it("the homeowner's net worth counts the home once, 232,000, and LTV is 60%", () => {
    const p = pictureOf("homeowner");
    expect(p.netWorth.netWorth).toBe(232_000);
    expect(p.netWorth.homeEstimate).toBe(310_000);
    expect(isFigureKnown(p.loanToValue) && p.loanToValue.value.percent).toBe(60);
  });

  it("the renter (Sam) has no home estimate and no LTV; neither has tax due", () => {
    const p = pictureOf("sam");
    expect(p.netWorth.homeEstimate).toBe(0);
    expect(p.loanToValue.status).toBe("unknown");
    expect(p.estimatedTaxDue.status).toBe("unknown");
    expect(pictureOf("homeowner").estimatedTaxDue.status).toBe("unknown");
  });
});

/**
 * One balance source (R2-1, D22): the saved account balance is the current balance on every
 * surface. Recorded months are history, and their values differ from today's balances here, so a
 * surface that reads the latest recorded month instead of the saved balance fails.
 *
 * Each case is a persona, whether the current month is recorded, and a net worth basis, so the
 * net worth choices can loop the same checks over every basis by adding cases.
 */
const TODAY = new Date(2026, 10, 14); // 14 November 2026
const CURRENT_MONTH = "2026-11";

type MonthState = "current month not recorded" | "current month recorded";

interface BalanceCase {
  name: PersonaName;
  month: MonthState;
  basis: NetWorthBasis;
}

const BALANCE_CASES: Array<BalanceCase> = (["homeowner", "sam"] as const).flatMap((name) =>
  (["current month not recorded", "current month recorded"] as const).flatMap((month) =>
    ALL_BASES.map((basis) => ({ name, month, basis })),
  ),
);

/**
 * September and October rows whose values differ from the saved balance, plus a November row
 * equal to it when the current month is recorded (a check-in writes both, snapshot-write.ts).
 */
function historyFor(fixture: PersonaFixture, month: MonthState) {
  return fixture.accounts.flatMap((a) => {
    const balance = Number(a.balance);
    const rows = [
      { accountId: a.id, year: 2026, month: 9, value: Math.round(balance * 0.9) },
      { accountId: a.id, year: 2026, month: 10, value: Math.round(balance * 0.95) },
    ];
    if (month === "current month recorded") {
      rows.push({ accountId: a.id, year: 2026, month: 11, value: balance });
    }
    return rows;
  });
}

/** Signed sum of the accounts the basis counts: assets add, amounts owed subtract. */
function countedSum(
  accounts: ReadonlyArray<{ type?: string | null }>,
  amount: (index: number) => number,
  basis: NetWorthBasis,
): number {
  return accounts.reduce((sum, a, i) => {
    const type = String(a.type ?? "");
    if (!countsTowardNetWorth(categorizeAccountType(type), basis)) {
      return sum;
    }
    const value = amount(i);
    return sum + (isLiabilityType(type) ? -Math.abs(value) : value);
  }, 0);
}

/** The hero figure in whole pounds: "£21,000", "minus £186,000". */
const heroPounds = (container: HTMLElement): number => {
  const text = container.querySelector('[data-testid="hero-figure"]')?.textContent ?? "";
  const match = text.replaceAll(",", "").match(/£(\d+)/);
  if (!match) {
    throw new Error(`no pounds in hero "${text}"`);
  }
  return Number(match[1]);
};

describe.each(BALANCE_CASES)(
  "$name, $month, $basis: one balance per account, one net worth",
  ({ name, month, basis }) => {
    const fixture = PERSONAS[name].fixture;
    const details = historyFor(fixture, month);
    const picture = buildFinancialPicture({ ...fixture, details, netWorthBasis: basis });
    const netWorth = picture.netWorth.netWorth;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(TODAY);
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("the recorded history differs from the saved balances, so the checks below can fail", () => {
      const latestRecorded = countedSum(
        fixture.accounts,
        (i) => Math.round(Number(fixture.accounts[i]?.balance) * 0.95),
        basis,
      );
      expect(latestRecorded).not.toBe(netWorth);
    });

    it("the account rows show the saved balances and sum to the picture's net worth", () => {
      const rows = buildAccountRows(fixture.accounts, details, TODAY);
      rows.forEach((row, i) => {
        const saved = Number(fixture.accounts[i]?.balance);
        expect(row.balance).toBe(isLiabilityType(row.type) ? Math.abs(saved) : saved);
      });
      expect(countedSum(rows, (i) => rows[i]?.balance ?? 0, basis)).toBe(netWorth);
    });

    it("the history chart ends on the picture's net worth", () => {
      const history = buildSnapshotHistory(fixture.accounts, details, CURRENT_MONTH, basis);
      expect(history.latest?.month).toBe(CURRENT_MONTH);
      expect(history.latest?.netWorth).toBe(netWorth);
      expect(history.latest?.allCarried).toBe(month === "current month not recorded");
    });

    it("each account page hero shows the saved balance, and they sum to the picture's net worth", () => {
      const heroes = fixture.accounts.map((account) => {
        loaderState.data = {
          account,
          accountDetails: details.filter((d) => d.accountId === account.id),
        };
        const page = render(<AccountDetailContainer />);
        const value = heroPounds(page.container);
        const text = page.container.textContent ?? "";
        if (month === "current month not recorded") {
          // The figure is not from this month, so the hero names the month it is from.
          expect(text).toMatch(/As of [A-Z][a-z]+/);
        } else {
          // Recorded this month: the balance alone, with no month named.
          expect(text).not.toMatch(/As of |Last updated/);
        }
        page.unmount();
        return value;
      });
      fixture.accounts.forEach((account, i) => {
        expect(heroes[i]).toBe(Math.abs(Number(account.balance)));
      });
      expect(countedSum(fixture.accounts, (i) => heroes[i] ?? 0, basis)).toBe(netWorth);
    });
  },
);

/**
 * Net worth choices: under each of the four combinations, every surface that shows net worth
 * equals the picture's figure, for every persona. The choices travel as profile fields, so the
 * loaders must read them from the saved profile, not a default.
 */
const BASIS_CASES = PERSONA_NAMES.flatMap((name) => ALL_BASES.map((basis) => ({ name, basis })));

describe.each(BASIS_CASES)(
  "persona $name, $basis: net worth under the choice",
  ({ name, basis }) => {
    const fixture = PERSONAS[name].fixture;
    const base = workspace(fixture);
    const rows = {
      ...base,
      userProfile: {
        ...base.userProfile,
        netWorthCountsProperty: basis.countProperty,
        netWorthCountsStudentLoan: basis.countStudentLoan,
        netWorthCountsPension: basis.countPension,
      },
    };
    const picture = buildFinancialPicture(
      financialPictureInputFromRows({
        profile: rows.userProfile,
        accounts: rows.accounts,
        accountDetails: rows.accountDetails,
        budgetEntries: rows.budgetEntries,
        taxRecords: rows.taxRecords,
      }),
    );
    const netWorth = picture.netWorth.netWorth;
    const leftOut = resolveNetWorthScope(fixture.accounts, basis).leftOut;

    beforeEach(() => {
      vi.mocked(loadWorkspaceSnapshot).mockResolvedValue(rows);
      vi.mocked(loadWorkspacePicture).mockResolvedValue({ ...rows, picture });
    });

    it("the picture is computed under the saved choice", () => {
      expect(picture.netWorth.basis).toEqual(basis);
      expect(picture.netWorth.leftOut).toEqual(leftOut);
    });

    it("the dashboard hero shows the picture's net worth, and its working says what is left out", async () => {
      const data = plainOf(await dashboardLoader(args()));
      expect(data.accountsData.netWorth).toBe(netWorth);
      expect(data.accountsData.leftOut).toEqual(leftOut);
      const home = render(
        <HomeDashboard
          {...data}
          checklistProps={{
            hasAccounts: data.hasAccounts,
            hasBudget: data.hasBudget,
            hasMortgageAccount: data.hasMortgageAccount,
            hasPension: data.hasPension,
            hasProfile: data.hasProfile,
            hasRunForecast: data.hasRunForecast,
            hasSavings: data.hasSavings,
            hasTax: false,
            completedSteps: [],
          }}
          persistVisibility={false}
        />,
      );
      const figures = collect(home.container, "dashboard").filter((r) => r.key === "netWorth");
      if (fixture.accounts.length > 0) {
        expect(figures.length).toBeGreaterThan(0);
      }
      for (const r of figures) {
        expect(matches(r, netWorth)).toBe(true);
      }
      // No line under the hero since H6 (20 December 2026): the info pop-up says what the figure
      // leaves out, from the engine's working, only when a choice leaves something out.
      expect(home.container.querySelector("#dashboard-net-worth-basis")).toBeNull();
      const notes: ReadonlyArray<string> = data.accountsData.netWorthWorking?.notes ?? [];
      const choicesLeftOut = leftOut.filter((k: string) => k !== "homeValueMissing");
      expect(notes.some((n) => n.includes("chosen not to count"))).toBe(choicesLeftOut.length > 0);
      home.unmount();
    });

    it("the accounts totals show the picture's net worth and link to the choices when one applies", () => {
      if (fixture.accounts.length === 0) {
        return;
      }
      loaderState.data = {
        accounts: rows.accounts,
        accountDetails: rows.accountDetails,
        userProfile: rows.userProfile,
        bankConnections: [],
        bankConnectionsEnabled: false,
        // As the loader returns it: the picture's net worth.
        netWorth: picture.netWorth,
      };
      const page = render(<AccountsContainer />);
      // R2-5: net worth is the accounts page's hero; its value is the paragraph after the label.
      const total = page.container.querySelector("#accounts-net-worth p:not([id])");
      expect(total).not.toBeNull();
      const reading = {
        key: "netWorth",
        surface: "accounts",
        text: "",
        ...parseFigure(total),
      };
      expect(matches(reading, netWorth)).toBe(true);
      const line = page.container.querySelector("#accounts-net-worth-basis");
      // The link follows Settings: offered only with a property, mortgage or student loan account.
      const choices = netWorthChoicesAvailable(fixture.accounts);
      if (offersAnyNetWorthChoice(choices)) {
        expect(line?.textContent).toContain("Change what counts");
      } else {
        expect(line).toBeNull();
      }
      page.unmount();
    });

    it("the history loader passes the choice and the latest point equals the picture", async () => {
      const data = dataOf(await historyLoader(args("/app/accounts/history")));
      expect(data.basis).toEqual(basis);
      // Last month recorded at other values, so the series has a current-month point to check.
      const current = londonMonth();
      const [year, month] = addMonths(current, -1).split("-").map(Number);
      const lastMonth = fixture.accounts.map((a) => ({
        accountId: a.id,
        year,
        month,
        value: Math.round(Number(a.balance) * 0.9),
      }));
      const history = buildSnapshotHistory(fixture.accounts, lastMonth, current, data.basis);
      if (fixture.accounts.length > 0) {
        expect(history.latest?.month).toBe(current);
        expect(history.latest?.netWorth).toBe(netWorth);
      }
    });

    it("the check-in counts exactly the accounts the picture counts", () => {
      const month = londonMonth();
      const checkIn = buildCheckInRows(fixture.accounts, fixture.details, month, month, basis);
      const counted = new Set(checkIn.filter((r) => !r.outsideNetWorth).map((r) => r.accountId));
      const sum = fixture.accounts.reduce((total, a) => {
        if (!counted.has(String(a.id).toLowerCase())) {
          return total;
        }
        const value = Number(a.balance);
        return total + (isLiabilityType(String(a.type)) ? -Math.abs(value) : value);
      }, 0);
      expect(sum).toBe(netWorth);
    });
  },
);
