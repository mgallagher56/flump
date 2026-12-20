import { selectNetWorthTrend } from "@flump/finance-engine";
import { countFigures, expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import type { DebtSummary } from "~/utils/debtSummary";
import { HomeDashboard, selectSectionCards } from "./HomeDashboard";
import type { HomeDashboardProps } from "./HomeDashboard";
import { showHideButton } from "./HomeDashboard.styles";

// The global test setup stubs Link to its children; these tests need real anchors.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const mockUpdateProfile = vi.hoisted(() => vi.fn());
const mockMarkChecklistStep = vi.hoisted(() => vi.fn().mockResolvedValue({}));
const ALL_ENABLED = ["accounts", "budget", "savings", "pension", "mortgage", "tax", "debt"];
const mockEnabledPages = vi.hoisted(() => ({ current: null as Array<string> | null }));
const mockEmploymentType = vi.hoisted(() => ({ current: null as string | null }));
/** The saved section order; empty means the default order. */
const mockSavedOrder = vi.hoisted(() => ({ current: [] as Array<string> }));

vi.mock("~/hooks/useUserProfile", async (importOriginal) => {
  const actual: any = await importOriginal();
  const { useState } = await import("react");
  return {
    ...actual,
    useUserProfile: () => {
      const [widgets, setWidgets] = useState<Array<string>>([
        "accounts",
        "budget",
        "debt",
        "savings",
        "pension",
        "mortgage",
        "tax",
      ]);
      const [order, setOrder] = useState<Array<string>>(mockSavedOrder.current);
      return {
        profile: {
          id: "1",
          userId: "u1",
          firstName: "Alex",
          currency: "GBP",
          enabledPages: mockEnabledPages.current ?? ALL_ENABLED,
          employmentType: mockEmploymentType.current,
          dashboardWidgets: widgets,
          dashboardWidgetOrder: order,
        },
        updateProfile: async (updates: {
          dashboardWidgets?: Array<string>;
          dashboardWidgetOrder?: Array<string>;
        }) => {
          await mockUpdateProfile(updates);
          if (updates.dashboardWidgets) {
            setWidgets(updates.dashboardWidgets);
          }
          if (updates.dashboardWidgetOrder) {
            setOrder(updates.dashboardWidgetOrder);
          }
        },
        markChecklistStep: mockMarkChecklistStep,
      };
    },
  };
});

const debtSummary: DebtSummary = {
  totalDebt: 8000,
  debtCount: 2,
  highInterestCount: 1,
  monthlyMinimumTotal: 250,
  monthlyMinimumEstimated: false,
  debtFreeDate: "March 2029",
  debts: [],
};

/** A user with savings, a pension, a mortgage, tax records and no consumer debt. */
const noDebt: HomeDashboardProps = {
  checklistProps: {
    hasAccounts: true,
    hasProfile: true,
    hasBudget: true,
    hasSavings: true,
    hasPension: true,
    hasMortgageAccount: true,
    hasRunForecast: false,
    hasTax: true,
    completedSteps: ["accounts", "budget", "savings", "pension", "mortgage", "tax"],
  },
  checkIn: { currentMonth: "2026-11", lastCheckInMonth: "2026-10" },
  netWorthPrior: { month: "2026-10", netWorth: 49_680 },
  accountsData: { netWorth: 50_000, homeEstimate: 0, accountsCount: 5 },
  budgetData: {
    budgetKnown: true,
    monthlyIncome: 4000,
    monthlyExpenses: 2500,
    monthlySurplus: 1500,
    monthsOfCover: 6.2,
  },
  savingsData: { totalSavingsBalance: 20_000, accountsCount: 2 },
  pensionData: {
    totalPensionBalance: 30_000,
    potsCount: 1,
    employeePercent: 5,
    employerPercent: 3,
  },
  mortgageData: { mortgageBalance: 150_000, hasMortgageAccount: true },
  taxData: { estimatedTaxDue: 2400, recordsCount: 5 },
  debtData: null,
};

/** The same user paying off cards and a loan. */
const withDebt: HomeDashboardProps = {
  ...noDebt,
  accountsData: { netWorth: -2000, homeEstimate: 0, accountsCount: 4 },
  debtData: debtSummary,
  // The loader passes the picture's figure for the strip beside the summary (27 November 2026).
  consumerDebtTotal: debtSummary.totalDebt,
};

/** Straight after onboarding: nothing added yet. */
const nearEmpty: HomeDashboardProps = {
  checklistProps: {
    hasAccounts: false,
    hasProfile: true,
    hasBudget: false,
    hasMortgageAccount: false,
    hasRunForecast: false,
    completedSteps: [],
  },
  checkIn: { currentMonth: "2026-11", lastCheckInMonth: null },
  accountsData: { netWorth: 0, accountsCount: 0 },
  budgetData: { budgetKnown: false, monthlyIncome: 0, monthlyExpenses: 0, monthlySurplus: null },
  savingsData: { totalSavingsBalance: 0, accountsCount: 0 },
  pensionData: {
    totalPensionBalance: 0,
    potsCount: 0,
    employeePercent: null,
    employerPercent: null,
  },
  mortgageData: { mortgageBalance: 0, hasMortgageAccount: false },
  taxData: { estimatedTaxDue: null, recordsCount: 0 },
  debtData: null,
};

const renderDashboard = (props: HomeDashboardProps) =>
  render(
    <MemoryRouter>
      <HomeDashboard {...props} />
    </MemoryRouter>,
  );

const FORBIDDEN = /module|widget|baseline|Welcome back|bank feeds/i;

/** Every word a person can see or hear: text, aria-labels and titles. */
const userFacingText = (root: HTMLElement): string =>
  [
    root.textContent ?? "",
    ...Array.from(root.querySelectorAll("[aria-label],[title]")).map(
      (el) => `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("title") ?? ""}`,
    ),
  ].join(" ");

/** The h1, the hero and the KPI strip: what fits in the first view. */
const firstViewFigures = (container: HTMLElement): number => {
  const hero = screen.getByTestId("hero-figure");
  const strip = hero.nextElementSibling as HTMLElement;
  const h1 = container.querySelector("h1") as HTMLElement;
  return countFigures(h1) + countFigures(hero) + countFigures(strip);
};

/** Net worth as a figure, and as a label beside a figure. */
const netWorthCount = (container: HTMLElement) =>
  container.querySelectorAll('[data-figure="netWorth"]').length;
const netWorthLabels = () =>
  screen.queryAllByText(/^Net worth(, including your home estimate)?$/).length;

describe.each([
  ["with debt", withDebt],
  ["without debt", noDebt],
])("HomeDashboard, a user %s", (_name, props) => {
  beforeEach(() => window.localStorage.clear());

  it("keeps to the page rules: figure budget, one hero, one notice after the h1", () => {
    const { container } = renderDashboard(props);
    expectPageRules(container, { maxFigures: 12, maxNotSet: 3, projectionNotices: 1 });
    // The hero plus its one delta and three supporting figures.
    expect(firstViewFigures(container)).toBeLessThanOrEqual(5);
  });

  it('is "Your money" with nothing above the h1 and no forbidden words', () => {
    const { container } = renderDashboard(props);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toContain("Your money");
    expect(container.querySelector("[data-notice]")?.compareDocumentPosition(h1)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
    expect(userFacingText(container)).not.toMatch(FORBIDDEN);
  });

  it("shows net worth once, in the hero, with one delta", () => {
    const { container } = renderDashboard(props);
    expect(netWorthCount(container)).toBe(1);
    expect(netWorthLabels()).toBe(1);
    expect(
      screen
        .getByTestId("hero-figure")
        .contains(container.querySelector('[data-figure="netWorth"]') as HTMLElement),
    ).toBe(true);
    expect(screen.getByTestId("hero-figure").textContent).toMatch(/since October/);
  });

  it("draws section cards, each with one link", () => {
    const { container } = renderDashboard(props);
    const cards = container.querySelectorAll("[data-section-card]");
    expect(cards.length).toBeGreaterThan(0);
    for (const card of Array.from(cards)) {
      expect(within(card as HTMLElement).getAllByRole("link")).toHaveLength(1);
    }
  });

  it("never colours money red or green and never adds a plus sign", () => {
    const { container } = renderDashboard(props);
    for (const el of Array.from(container.querySelectorAll("[data-tone]"))) {
      expect(el.getAttribute("data-tone")).not.toMatch(/danger|positive/);
    }
    expect(container.textContent).not.toMatch(/\+£/);
  });
});

/** A one-part sum working for a widget, ending on the amount given. */
const w = (figureLabel: string, amount = 100) => ({
  kind: "sum" as const,
  figureLabel,
  parts: [{ labelKey: "a", label: "Part", sign: "+" as const, amount }],
  total: amount,
});

describe("HomeDashboard", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockUpdateProfile.mockReset();
    mockUpdateProfile.mockResolvedValue(undefined);
  });

  it("labels the home estimate in the hero, with or without a delta (D3)", () => {
    const withHome = { ...noDebt, accountsData: { ...noDebt.accountsData, homeEstimate: 310_000 } };
    const { unmount } = renderDashboard(withHome);
    const hero = screen.getByTestId("hero-figure");
    expect(hero.textContent).toContain("Net worth, including your home estimate");
    expect(hero.textContent).toMatch(/since October/);
    unmount();
    renderDashboard({ ...withHome, netWorthPrior: null });
    expect(screen.getByTestId("hero-figure").textContent).toContain(
      "Net worth, including your home estimate",
    );
  });

  it("draws the trend bars inside the hero beside the figure, and none without a trend", () => {
    const trend = selectNetWorthTrend([
      { month: "2026-09", netWorth: 48_800, allCarried: false },
      { month: "2026-10", netWorth: 49_680, allCarried: false },
      { month: "2026-11", netWorth: 50_000, allCarried: false },
    ]);
    const { unmount } = renderDashboard({ ...noDebt, netWorthTrend: trend });
    const hero = screen.getByTestId("hero-figure");
    const bars = within(hero).getByTestId("net-worth-trend");
    expect(bars.querySelectorAll("rect[data-month]")).toHaveLength(3);
    expect(within(bars).getByText("November 2026, the latest: £50,000")).toBeDefined();
    expect(within(bars).queryByText(/^Today:/)).toBeNull();
    // The one delta stays; the bars add no second change figure.
    expect(hero.textContent).toMatch(/since October/);
    unmount();
    renderDashboard({ ...noDebt, netWorthTrend: null });
    expect(screen.queryByTestId("net-worth-trend")).toBeNull();
    expect(screen.getByTestId("hero-figure").textContent).not.toContain("check-in");
  });

  it("shows equal last two bars and Today: figure when this month has no check-in and is unchanged", () => {
    const trend = selectNetWorthTrend(
      [
        { month: "2026-09", netWorth: 48_800, allCarried: false },
        { month: "2026-10", netWorth: 50_000, allCarried: false },
      ],
      { now: { month: "2026-11", netWorth: 50_000 } },
    );
    renderDashboard({
      ...noDebt,
      netWorthPrior: { month: "2026-10", netWorth: 50_000 },
      netWorthTrend: trend,
    });
    const hero = screen.getByTestId("hero-figure");
    expect(hero.textContent).toContain("Same as October");
    const rects = [
      ...within(hero).getByTestId("net-worth-trend").querySelectorAll("rect[data-month]"),
    ];
    expect(rects).toHaveLength(3);
    expect(rects[1]?.getAttribute("height")).toBe(rects[2]?.getAttribute("height"));
    expect(within(hero).getByText("Today: £50,000")).toBeDefined();
  });

  it("links to Net worth history below the hero, after the check-in row, with or without a trend", () => {
    const trend = selectNetWorthTrend([
      { month: "2026-10", netWorth: 49_680, allCarried: false },
      { month: "2026-11", netWorth: 50_000, allCarried: false },
    ]);
    const { unmount } = renderDashboard({ ...noDebt, netWorthTrend: trend });
    const link = screen.getByRole("link", { name: "Net worth history" });
    expect(link.getAttribute("href")).toBe("/app/accounts/history");
    // Your accounts comes first on the same line: Home is its main way in (owner, 12 Dec 2026).
    const accounts = screen.getByRole("link", { name: "Your accounts" });
    expect(accounts.getAttribute("href")).toBe("/app/accounts");
    expect(accounts.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(
      screen.getByTestId("monthly-check-in-card").compareDocumentPosition(accounts) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // Not a Tab stop inside the hero: a keyboard user reaches the check-in row first.
    expect(
      within(screen.getByTestId("hero-figure")).queryByRole("link", { name: "Net worth history" }),
    ).toBeNull();
    expect(
      screen.getByTestId("hero-figure").compareDocumentPosition(link) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      screen.getByTestId("monthly-check-in-card").compareDocumentPosition(link) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    unmount();
    renderDashboard({ ...noDebt, netWorthTrend: null });
    expect(screen.getByRole("link", { name: "Net worth history" }).getAttribute("href")).toBe(
      "/app/accounts/history",
    );
  });

  it("offers Log work after the check-in row with the invoicing switch on, and only then", () => {
    mockEnabledPages.current = [...ALL_ENABLED, "invoicing"];
    const { unmount } = renderDashboard(noDebt);
    const logWork = screen.getByRole("link", { name: "Log work" });
    expect(logWork.getAttribute("href")).toBe("/app/invoicing#log-work");
    expect(
      screen.getByTestId("monthly-check-in-card").compareDocumentPosition(logWork) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    unmount();
    // Self Assessment on and self-employed main work, switch off: not offered (owner, 16 Dec 2026).
    mockEnabledPages.current = ALL_ENABLED;
    mockEmploymentType.current = "self-employed";
    renderDashboard(noDebt);
    expect(screen.queryByRole("link", { name: "Log work" })).toBeNull();
    mockEmploymentType.current = null;
    mockEnabledPages.current = null;
  });

  it("leaves out the accounts links whose areas are not open", () => {
    render(
      <MemoryRouter>
        <RolloutFeaturesContext.Provider value={["pay", "budget", "accountsList"]}>
          <HomeDashboard {...noDebt} />
        </RolloutFeaturesContext.Provider>
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Your accounts" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Net worth history" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Log work" })).toBeNull();
  });

  it("has no history link when net worth is unknown", () => {
    renderDashboard({
      ...noDebt,
      checklistProps: { ...noDebt.checklistProps, hasAccounts: false },
      accountsData: { netWorth: null, accountsCount: 0 },
    });
    expect(screen.queryByRole("link", { name: "Net worth history" })).toBeNull();
  });

  it("drops the trend bars when net worth is unknown", () => {
    const trend = selectNetWorthTrend([
      { month: "2026-09", netWorth: 1, allCarried: false },
      { month: "2026-10", netWorth: 2, allCarried: false },
      { month: "2026-11", netWorth: 3, allCarried: false },
    ]);
    renderDashboard({
      ...noDebt,
      checklistProps: { ...noDebt.checklistProps, hasAccounts: false },
      accountsData: { netWorth: null, accountsCount: 0 },
      netWorthTrend: trend,
    });
    expect(screen.queryByTestId("net-worth-trend")).toBeNull();
  });

  it("net worth choices: one quiet line under the hero, and no home label once property is left out", () => {
    renderDashboard({
      ...noDebt,
      accountsData: {
        ...noDebt.accountsData,
        homeEstimate: 310_000,
        leftOut: ["property", "mortgage"],
      },
    });
    const hero = screen.getByTestId("hero-figure");
    expect(hero.textContent).toContain("Net worth");
    expect(hero.textContent).not.toContain("including your home estimate");
    expect(screen.getByTestId("dashboard-net-worth-basis").textContent).toBe(
      "Not counting your property or mortgage. Change what counts",
    );
  });

  it("net worth choices: no line when nothing is left out", () => {
    renderDashboard(noDebt);
    expect(screen.queryByTestId("dashboard-net-worth-basis")).toBeNull();
  });

  it("shows the debt card instead of a band above the hero, with no judgement", () => {
    const { container } = renderDashboard(withDebt);
    expect(screen.getByTestId("widget-card-debt")).toBeTruthy();
    expect(screen.queryByText(/Unsecured debt/i)).toBeNull();
    expect(container.textContent).not.toMatch(/high APR/i);
    expect(screen.getByText("What you owe")).toBeTruthy();
  });

  it("shows all enabled sections the user has figures for in the default order", () => {
    renderDashboard(withDebt);
    expect(screen.getByTestId("widget-card-debt")).toBeTruthy();
    expect(screen.getByTestId("widget-card-mortgage")).toBeTruthy();
    expect(screen.getByTestId("widget-card-savings")).toBeTruthy();
    expect(screen.getByTestId("widget-card-pension")).toBeTruthy();
    expect(selectSectionCards(["budget", "tax"])).toEqual(["tax", "budget"]);
  });

  it("draws no Accounts card, even when an older save ticked it (owner, 12 Dec 2026)", () => {
    // The mocked profile's saved sections still name "accounts", as older saves do.
    renderDashboard(withDebt);
    expect(screen.queryByTestId("widget-card-accounts")).toBeNull();
    expect(screen.getByTestId("widget-card-debt")).toBeTruthy();
    // The hero's figure and Your accounts link are its way in.
    expect(screen.getByRole("link", { name: "Your accounts" })).toBeDefined();
  });

  it("folds the unverified tax estimate into the one notice", () => {
    renderDashboard({
      ...noDebt,
      savingsData: { totalSavingsBalance: 0, accountsCount: 0 },
      checklistProps: { ...noDebt.checklistProps, hasSavings: false },
    });
    expect(screen.getByTestId("widget-card-tax")).toBeTruthy();
    expect(document.querySelectorAll('[data-notice="projection"]')).toHaveLength(1);
    expect(
      (document.querySelector('[data-notice="projection"]') as HTMLElement).textContent,
    ).toMatch(/^Unverified estimate\./);
  });

  it("after onboarding, with income but no spending, shows the income and asks for spending", () => {
    renderDashboard({
      ...noDebt,
      budgetData: {
        budgetKnown: true,
        hasIncome: true,
        hasSpending: false,
        monthlyIncome: 2085,
        monthlyExpenses: 0,
        // The loader's surplus is income minus nothing here; the dashboard must not show it.
        monthlySurplus: 2085,
      },
    });
    expect(screen.getByText("Income in your budget")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Add your spending to see what is left over each month" }),
    ).toBeTruthy();
    expect(screen.queryByText(/Left over each month/)).toBeNull();
    expect(document.querySelector('[data-figure="budget.surplus"]')).toBeNull();
    expect(screen.queryByText("Add your budget to see what is left over each month")).toBeNull();
  });

  it("puts the sections button in the Your sections heading row, icon only below md", () => {
    renderDashboard(noDebt);
    const button = screen.getByRole("button", { name: "Choose what shows here" });
    const sectionHeader = document.getElementById("dashboard-sections-header");
    expect(sectionHeader?.contains(button)).toBe(true);
    expect(screen.getByRole("heading", { level: 1 }).closest("header")?.contains(button)).toBe(
      false,
    );
    for (const cls of showHideButton().split(" ")) {
      expect(button.classList).toContain(cls);
    }
    expect(showHideButton()).toMatch(/mdDown:w_touch/);
  });

  it("keeps the add-your-budget prompt when the budget has no income either", () => {
    renderDashboard({
      ...noDebt,
      budgetData: {
        budgetKnown: false,
        monthlyIncome: 0,
        monthlyExpenses: 0,
        monthlySurplus: null,
      },
    });
    expect(screen.getByText("Add your budget to see what is left over each month")).toBeTruthy();
    expect(screen.queryByText("Income in your budget")).toBeNull();
  });

  it("shows no notice when every card is a saved fact", () => {
    renderDashboard({ ...noDebt, taxData: { estimatedTaxDue: null, recordsCount: 0 } });
    expect(document.querySelector('[data-notice="projection"]')).toBeNull();
  });

  it("shows the setup row and the check-in row when they apply", () => {
    renderDashboard({
      ...noDebt,
      checklistProps: { ...noDebt.checklistProps, completedSteps: [], hasSavings: false },
    });
    expect(screen.getByRole("button", { name: /Finish setting up/ })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Setup progress" })).toBeTruthy();
    expect(screen.getByTestId("monthly-check-in-card")).toBeTruthy();
  });

  it("persists Not for me step skips through markChecklistStep and transitions to Setup finished", async () => {
    mockMarkChecklistStep.mockClear();
    renderDashboard({
      ...noDebt,
      // This month is checked in, so no check-in row competes with the finished row.
      checkIn: { currentMonth: "2026-11", lastCheckInMonth: "2026-11" },
      checklistProps: {
        ...noDebt.checklistProps,
        completedSteps: ["budget", "accounts", "pension"],
        hasSavings: false,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Finish setting up/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Not for me, skip Add your savings rates" }),
    );
    await waitFor(() => expect(mockMarkChecklistStep).toHaveBeenCalledWith("savings", true));
    expect(screen.getByTestId("setup-checklist-finished")).toBeTruthy();
  });

  it("shows one notice: the check-in row replaces Setup finished once setup is done (P27)", async () => {
    renderDashboard({
      ...noDebt,
      checkIn: { currentMonth: "2026-11", lastCheckInMonth: "2026-10" },
      checklistProps: {
        ...noDebt.checklistProps,
        completedSteps: ["budget", "accounts", "pension"],
        hasSavings: false,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Finish setting up/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Not for me, skip Add your savings rates" }),
    );
    await waitFor(() => expect(screen.queryByTestId("setup-checklist")).toBeNull());
    expect(screen.getByText("Last check-in: October 2026")).toBeTruthy();
  });

  it("says Start monthly check-in, then Continue check-in once this month's is part done (CH-3)", () => {
    const start = renderDashboard({ ...noDebt });
    expect(screen.getByRole("link", { name: "Start monthly check-in" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Continue check-in" })).toBeNull();
    start.unmount();
    renderDashboard({
      ...noDebt,
      checkIn: { currentMonth: "2026-11", lastCheckInMonth: "2026-10", partDone: true },
    });
    expect(screen.getByRole("link", { name: "Continue check-in" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Start monthly check-in" })).toBeNull();
    // Matter-of-fact: nothing about a missed or unfinished month.
    expect(screen.getByTestId("monthly-check-in-card").textContent).not.toMatch(
      /unfinished|overdue|streak|missed|still/i,
    );
  });

  it("hides the check-in row once this month is recorded", () => {
    renderDashboard({
      ...noDebt,
      checkIn: { currentMonth: "2026-11", lastCheckInMonth: "2026-11" },
    });
    expect(screen.queryByTestId("monthly-check-in-card")).toBeNull();
  });

  it("leads nowhere closed from a near-empty dashboard while Accounts is not open", () => {
    render(
      <MemoryRouter>
        <RolloutFeaturesContext.Provider value={["pay", "budget"]}>
          <HomeDashboard {...nearEmpty} />
        </RolloutFeaturesContext.Provider>
      </MemoryRouter>,
    );
    expect(screen.getByText("Your net worth shows here once accounts open in Flump.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Add an account" })).toBeNull();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).not.toContain(
      "/app/accounts",
    );
  });

  it("keeps a near-empty dashboard to one hero prompt, one strip prompt and one empty state", () => {
    const { container } = renderDashboard(nearEmpty);
    expectPageRules(container, { maxFigures: 0, maxNotSet: 1, projectionNotices: 0 });
    expect(screen.getByText("Add an account to see your net worth.")).toBeTruthy();
    expect(screen.getByText("Add your budget to see what is left over each month")).toBeTruthy();
    expect(screen.getByText("Nothing to show yet")).toBeTruthy();
    expect(container.querySelector('[data-tone="hero"]')).toBeNull();
    expect(userFacingText(container)).not.toMatch(FORBIDDEN);
  });

  it("hides a section through Choose what shows here and writes only dashboardWidgets", async () => {
    renderDashboard(withDebt);
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Cards and loans/ }));
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
    const payload = mockUpdateProfile.mock.calls[0]?.[0];
    expect(Object.keys(payload)).toEqual(["dashboardWidgets"]);
    expect(payload.dashboardWidgets).not.toContain("debt");
    // The mocked save still names "accounts" (an older pick): the new save leaves it out.
    expect(payload.dashboardWidgets).not.toContain("accounts");
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByTestId("widget-card-debt")).toBeNull());
  });

  it("keeps saved sections for switched-off pages when another section is toggled", async () => {
    mockEnabledPages.current = ["accounts", "budget", "savings", "pension", "tax", "debt"];
    try {
      renderDashboard(withDebt);
      fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
      const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Cards and loans/ }));
      await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
      const payload = mockUpdateProfile.mock.calls[0]?.[0];
      expect(payload.dashboardWidgets).not.toContain("debt");
      // The mortgage page is off, but its saved choice survives for when it is switched back on.
      expect(payload.dashboardWidgets).toContain("mortgage");
    } finally {
      mockEnabledPages.current = null;
    }
  });

  it("restores the choice and says the dashboard is unchanged when saving fails", async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error("offline"));
    renderDashboard(withDebt);
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Cards and loans/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /We could not save that change\. Your dashboard is unchanged\. Try again\./,
    );
    expect(
      (within(dialog).getByRole("checkbox", { name: /^Cards and loans/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it("marks as showing exactly the sections the dashboard draws, first rows first", () => {
    renderDashboard(withDebt);
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    const drawn = Array.from(document.querySelectorAll("[data-section-card]")).map((card) =>
      card.getAttribute("data-section-card"),
    );
    const showing = within(dialog)
      .getAllByText("Showing")
      .map((el) => (el as HTMLElement).id.replaceAll(/^widget-visibility-|-status$/g, ""));
    expect(showing).toEqual(drawn);
    // Rows follow the card order, so the shown sections are the first ticked rows.
    const rows = within(dialog)
      .getAllByRole("checkbox")
      .map((box) => (box as HTMLElement).id.replace(/^widget-visibility-/, ""));
    expect(rows.slice(0, drawn.length)).toEqual(drawn);
  });

  it("allows unticking and re-ticking any section without a four-widget cap", async () => {
    renderDashboard(withDebt);
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    for (const name of [/^Savings/, /^Budget/, /^Self Assessment/]) {
      fireEvent.click(within(dialog).getByRole("checkbox", { name }));
    }
    const savings = within(dialog).getByRole("checkbox", {
      name: /^Savings/,
    }) as HTMLInputElement;
    await waitFor(() => expect(savings.checked).toBe(false));
    expect(savings.disabled).toBe(false);
    // Accounts is no section, so the panel never offers it.
    expect(within(dialog).queryByRole("checkbox", { name: /^Accounts/ })).toBeNull();
  });

  it("shows the all-hidden empty state that reopens the choices", async () => {
    renderDashboard(noDebt);
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    for (const box of within(dialog).getAllByRole("checkbox")) {
      fireEvent.click(box);
    }
    await waitFor(() => expect(screen.getByText(/Every section is hidden/)).toBeTruthy());
  });

  it("draws the cards in the saved order, with sections it does not name after them", () => {
    // An older saved order still names accounts: it is read past.
    mockSavedOrder.current = ["tax", "accounts", "budget"];
    try {
      renderDashboard(withDebt);
      const drawn = Array.from(document.querySelectorAll("[data-section-card]")).map((card) =>
        card.getAttribute("data-section-card"),
      );
      expect(drawn).toEqual(["tax", "budget", "debt", "mortgage", "savings", "pension"]);
    } finally {
      mockSavedOrder.current = [];
    }
  });

  it("moves a section from the chooser and writes only dashboardWidgetOrder", async () => {
    renderDashboard(withDebt);
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move Budget up" }));
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
    const payload = mockUpdateProfile.mock.calls[0]?.[0];
    expect(Object.keys(payload)).toEqual(["dashboardWidgetOrder"]);
    // Default: debt, mortgage, savings, pension, tax, budget. Budget swaps with tax.
    expect(payload.dashboardWidgetOrder).toEqual([
      "debt",
      "mortgage",
      "savings",
      "pension",
      "budget",
      "tax",
    ]);
    const drawn = Array.from(document.querySelectorAll("[data-section-card]")).map((card) =>
      card.getAttribute("data-section-card"),
    );
    expect(drawn.indexOf("budget")).toBeLessThan(drawn.indexOf("tax"));
  });

  it("keeps a hidden section's place in the order", async () => {
    renderDashboard(withDebt);
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /^Cards and loans/ }));
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
    fireEvent.click(within(dialog).getByRole("button", { name: "Move Mortgage up" }));
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(2));
    const order = mockUpdateProfile.mock.calls[1]?.[0].dashboardWidgetOrder;
    expect(order.slice(0, 2)).toEqual(["mortgage", "debt"]);
  });

  it("moves past a switched-off page in one step and keeps that page's place", async () => {
    // Mortgage page off: the panel shows debt, savings, ... Savings up swaps with debt; mortgage,
    // between them in the full order, stays second.
    mockEnabledPages.current = ["accounts", "budget", "savings", "pension", "tax", "debt"];
    try {
      renderDashboard(withDebt);
      fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
      const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
      fireEvent.click(within(dialog).getByRole("button", { name: "Move Savings up" }));
      await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
      expect(mockUpdateProfile.mock.calls[0]?.[0].dashboardWidgetOrder.slice(0, 3)).toEqual([
        "savings",
        "mortgage",
        "debt",
      ]);
    } finally {
      mockEnabledPages.current = null;
    }
  });

  it("puts the default order back and saves it", async () => {
    mockSavedOrder.current = ["budget"];
    try {
      renderDashboard(withDebt);
      fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
      const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
      fireEvent.click(within(dialog).getByRole("button", { name: "Reset to default order" }));
      await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1));
      expect(mockUpdateProfile.mock.calls[0]?.[0]).toEqual({ dashboardWidgetOrder: [] });
      await waitFor(() =>
        expect(
          document.querySelector("[data-section-card]")?.getAttribute("data-section-card"),
        ).toBe("debt"),
      );
    } finally {
      mockSavedOrder.current = [];
    }
  });

  it("puts the order back and says the dashboard is unchanged when saving the order fails", async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error("offline"));
    renderDashboard(withDebt);
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move Mortgage up" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /We could not save that change\. Your dashboard is unchanged\. Try again\./,
    );
    expect(document.querySelector("[data-section-card]")?.getAttribute("data-section-card")).toBe(
      "debt",
    );
  });

  it("keeps the order in this session only when choices are not persisted", async () => {
    renderDashboard({ ...withDebt, persistVisibility: false });
    fireEvent.click(screen.getByRole("button", { name: /Choose what shows here/ }));
    const dialog = screen.getByRole("dialog", { name: "Choose what shows here" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move Mortgage up" }));
    await waitFor(() =>
      expect(document.querySelector("[data-section-card]")?.getAttribute("data-section-card")).toBe(
        "mortgage",
      ),
    );
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });

  it("shows the stale-rates banner when the calendar is past the latest supported tax year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2028-06-01T12:00:00Z"));
    try {
      renderDashboard(noDebt);
      expect(screen.getByText(/Using 2027\/28 rates/)).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the provisional-rates banner during a provisional tax year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    try {
      renderDashboard(noDebt);
      expect(
        screen.getByText(/2027\/28 rates are provisional: announced but not yet confirmed\./)
          .textContent,
      ).toBe("2027/28 rates are provisional: announced but not yet confirmed. Figures may change.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a short budget shows the shortfall with no minus and the shortfall's working", () => {
    // As Budget's hero (Marc, 16 Dec 2026): the label says it is short, so no minus says it again.
    const { container } = renderDashboard({
      ...withDebt,
      budgetData: {
        ...withDebt.budgetData,
        monthlyExpenses: 4400,
        monthlySurplus: -400,
        surplusWorking: w("left over each month", -400),
        shortfallWorking: w("short each month", 400),
      },
    });
    expect(screen.getByText("Short each month")).toBeDefined();
    const figure = container.querySelector('[data-figure="budget.surplus"]');
    expect(figure?.textContent).toBe("£400");
    expect(figure?.getAttribute("data-figure-sign")).toBe("-1");
    expect(
      screen.getByRole("button", { name: "How short each month is worked out" }),
    ).toBeDefined();
  });

  it("wires FigureWorking across hero, strip and section widgets", () => {
    renderDashboard({
      ...withDebt,
      accountsData: { ...withDebt.accountsData, netWorthWorking: w("net worth", -2000) },
      budgetData: {
        ...withDebt.budgetData,
        surplusWorking: w("left over each month", 1500),
        outgoingsWorking: w("spending each month", 2500),
      },
      debtData: {
        ...debtSummary,
        workings: {
          totalDebt: w("total you owe", 8000),
          debtFreeDate: {
            kind: "formula",
            figureLabel: "debt-free date",
            sentence: "Paying minimum payments gives March 2029.",
          },
          monthlyMinimumTotal: w("paying each month", 250),
        },
      },
      consumerDebtWorking: w("what you owe", 8000),
      savingsData: { ...withDebt.savingsData, working: w("savings and investments", 20_000) },
      pensionData: { ...withDebt.pensionData, potsWorking: w("pension pots", 30_000) },
      mortgageData: { ...withDebt.mortgageData, working: w("mortgage balance", 150_000) },
      taxData: { ...withDebt.taxData, working: w("tax due this tax year", 2400) },
    });
    expect(screen.getByRole("button", { name: "How net worth is worked out" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How left over each month is worked out" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "How what you owe is worked out" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How spending each month is worked out" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "How debt-free date is worked out" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How savings and investments is worked out" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "How pension pots is worked out" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How mortgage balance is worked out" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How tax due this tax year is worked out" }),
    ).toBeDefined();

    // Without debt, PensionWidget shows paid in, as a share of pay (from picture.pensionRateShare).
    const noDebtView = renderDashboard({
      ...noDebt,
      pensionData: {
        ...noDebt.pensionData,
        potsWorking: w("pension pots", 30_000),
        rateShare: {
          employeePercent: 5,
          employerPercent: 3,
          total: 8,
          working: {
            kind: "formula",
            figureLabel: "paid in as a share of pay",
            sentence: "5% your contribution + 3% employer contribution = 8% of your pay.",
            total: 8,
          },
        },
      },
    });
    expect(
      within(noDebtView.container).getByRole("button", {
        name: "How paid in as a share of pay is worked out",
      }),
    ).toBeDefined();
  });

  describe("Me / Household switch", () => {
    it("does not show the Me / Household switch when householdView is null", () => {
      renderDashboard({ ...noDebt, householdView: null });
      expect(screen.queryByRole("tablist", { name: "Whose figures to show" })).toBeNull();
      expect(screen.queryByRole("tab", { name: "Household" })).toBeNull();
    });

    it("shows the Me / Household switch when householdView is given", () => {
      renderDashboard({ ...noDebt, householdView: { withName: "Sam", view: null } });
      const tablist = screen.getByRole("tablist", { name: "Whose figures to show" });
      expect(within(tablist).getByRole("tab", { name: "Me" }).getAttribute("aria-selected")).toBe(
        "true",
      );
      expect(
        within(tablist).getByRole("tab", { name: "Household" }).getAttribute("aria-selected"),
      ).toBe("false");
    });
  });
});
