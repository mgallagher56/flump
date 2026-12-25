import { selectHomeCardLines, selectNetWorthTrend } from "@flump/finance-engine";
import type { FigureWorking } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { homeCardLineViews } from "../../homeCardLines";
import { HomeDashboard } from "./HomeDashboard";
import type { HomeDashboardProps } from "./HomeDashboard";

const userProfile = {
  firstName: "Alex",
  enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage"],
  dashboardWidgets: ["budget", "debt", "savings", "pension", "mortgage"],
};

const populated: HomeDashboardProps = {
  userProfile,
  persistVisibility: false,
  checklistProps: {
    hasAccounts: true,
    hasProfile: true,
    hasBudget: true,
    hasSavings: true,
    hasPension: true,
    hasMortgageAccount: true,
    hasRunForecast: false,
    completedSteps: ["accounts", "budget", "savings", "pension", "mortgage"],
  },
  checkIn: { currentMonth: "2026-11", lastCheckInMonth: "2026-10" },
  netWorthPrior: { month: "2026-10", netWorth: 49_680 },
  accountsData: { netWorth: 50_000, homeEstimate: 0, accountsCount: 4 },
  budgetData: {
    budgetKnown: true,
    monthlyIncome: 4000,
    monthlyExpenses: 2500,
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
  taxData: { estimatedTaxDue: null, recordsCount: 0 },
  debtData: null,
};

const meta: Meta<typeof HomeDashboard> = {
  title: "6. Pages/Dashboard/HomeDashboard",
  tags: ["visual"],
  component: HomeDashboard,
  parameters: { layout: "fullscreen" },
  args: populated,
};

export default meta;
type Story = StoryObj<typeof HomeDashboard>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Populated: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("heading", { level: 1, name: "Your money" })[0]).toBeDefined();
    await expect(canvas.getAllByText("£320 since October")[0]).toBeDefined();
  },
};

/** "Change this page": each card has a handle, a width and a way off. */
export const Arranging: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const button of canvas.getAllByRole("button", { name: "Change this page" })) {
      await userEvent.click(button);
    }
    await expect((await canvas.findAllByRole("button", { name: "Move Budget" }))[0]).toBeVisible();
  },
};

/** Seven recorded months: the trend bars sit beside the net worth figure, the latest solid. */
export const WithTrendBars: Story = {
  args: {
    netWorthTrend: selectNetWorthTrend(
      [
        ["2026-05", 45_200],
        ["2026-06", 46_900],
        ["2026-07", 46_300],
        ["2026-08", 48_000],
        ["2026-09", 48_800],
        ["2026-10", 49_680],
        ["2026-11", 50_000],
      ].map(([month, netWorth]) => ({
        month: String(month),
        netWorth: Number(netWorth),
        allCarried: false,
      })),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [hero] = canvas.getAllByTestId("hero-figure");
    const [bars] = within(hero as HTMLElement).getAllByTestId("net-worth-trend");
    await expect(bars?.querySelectorAll("rect[data-month]")).toHaveLength(7);
    await expect(
      within(bars as HTMLElement).getByText("November 2026, the latest: £50,000"),
    ).toBeInTheDocument();
    await expect(canvas.getAllByText("£320 since October")[0]).toBeDefined();
  },
};

const monthsOf = (accountId: string, latestFirst: ReadonlyArray<number>) =>
  latestFirst.map((value, i) => ({ accountId, year: 2026, month: 11 - i, value }));

export const WithCardGraphs: Story = {
  args: {
    cardLines: homeCardLineViews(
      selectHomeCardLines({
        accounts: [
          { id: "isa", type: "Saving", balance: 20_000, interestRate: 4, monthlyContribution: 300 },
          { id: "pot", type: "Pension", balance: 30_000 },
          {
            id: "home",
            type: "Mortgage",
            balance: 150_000,
            interestRate: 4.5,
            monthlyContribution: 1100,
          },
        ],
        details: [
          ...monthsOf("isa", [20_000, 19_600, 19_300, 18_400, 18_100, 17_700, 17_400]),
          ...monthsOf("home", [150_000, 150_500, 151_050, 151_600, 152_100, 152_650, 153_200]),
        ],
        currentMonth: "2026-11",
        checkedIn: true,
        debts: [],
        asOf: new Date("2026-11-24T12:00:00Z"),
        workplacePensionMonthly: 265,
      }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("£33,180 in Nov 2027")[0]).toBeDefined();
    await expect(canvasElement.querySelector('[data-notice="projection"]')).not.toBeNull();
  },
};

export const WithDebt: Story = {
  args: {
    accountsData: { netWorth: -2000, homeEstimate: 0, accountsCount: 4 },
    netWorthPrior: null,
    debtData: {
      totalDebt: 8000,
      debtCount: 2,
      highInterestCount: 1,
      monthlyMinimumTotal: 250,
      monthlyMinimumEstimated: false,
      debtFreeDate: "March 2029",
      debts: [],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Cards and loans")[0]).toBeDefined();
    await expect(canvasElement.querySelector('[data-notice="projection"]')).not.toBeNull();
  },
};

export const SetupRowExpands: Story = {
  args: {
    checklistProps: { ...populated.checklistProps, completedSteps: [], hasSavings: false },
  },
  beforeEach: () => {
    try {
      window.localStorage.removeItem("flump_setup_checklist_dismissed");
    } catch {
      // Storage may be unavailable in the story runner.
    }
  },
  play: async ({ canvasElement }) => {
    const toggle = within(canvasElement).getAllByRole("button", { name: /Finish setting up/ })[0];
    if (!toggle) {
      throw new Error("Setup row missing");
    }
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", "true"));
  },
};

export const NearlyEmpty: Story = {
  args: {
    checklistProps: {
      hasAccounts: false,
      hasProfile: true,
      hasBudget: false,
      hasMortgageAccount: false,
      hasRunForecast: false,
      completedSteps: [],
    },
    checkIn: null,
    netWorthPrior: null,
    accountsData: { netWorth: 0, accountsCount: 0 },
    budgetData: { budgetKnown: false, monthlyIncome: 0, monthlyExpenses: 0 },
    savingsData: { totalSavingsBalance: 0, accountsCount: 0 },
    pensionData: {
      totalPensionBalance: 0,
      potsCount: 0,
      employeePercent: null,
      employerPercent: null,
    },
    mortgageData: { mortgageBalance: 0, hasMortgageAccount: false },
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("Nothing to show yet")[0]).toBeDefined();
  },
};

// An engine-shaped working for the Budget card's spending each month (W5 / G15).
const outgoingsWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "spending each month",
  parts: [
    { labelKey: "essentials", label: "essential bills and debt", sign: "+", amount: 1800 },
    { labelKey: "discretionary", label: "other spending", sign: "+", amount: 700 },
  ],
  total: 2500,
  resultLabel: "spending each month",
};

const withWorkingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", {
    name: "How spending each month is worked out",
  })[0];
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("£1,800");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

/** The Budget card's spending each month opens the engine's working. */
export const WithWorking: Story = {
  args: {
    budgetData: {
      budgetKnown: true,
      monthlyIncome: 4000,
      monthlyExpenses: 2500,
      monthsOfCover: 6.2,
      outgoingsWorking,
    },
  },
  globals: { theme: "light" },
  play: withWorkingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
