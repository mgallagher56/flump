import { selectNetWorthTrend, selectPensionRateShare } from "@flump/finance-engine";
import type { FigureWorking } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { SampleModeProvider } from "~/context/SampleModeContext";
import { HomeDashboard } from "./HomeDashboard";
import type { HomeDashboardProps } from "./HomeDashboard";

const userProfile = {
  firstName: "Alex",
  enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage"],
  dashboardWidgets: ["accounts", "budget", "debt", "savings", "pension", "mortgage"],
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
    monthlySurplus: 1500,
    monthsOfCover: 6.2,
  },
  savingsData: { totalSavingsBalance: 20_000, accountsCount: 2 },
  pensionData: {
    totalPensionBalance: 30_000,
    potsCount: 1,
    employeePercent: 5,
    employerPercent: 3,
    rateShare: selectPensionRateShare(5, 3),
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
    // "Choose what shows here" sits in the Your sections heading, beside the cards it changes.
    const [button] = canvas.getAllByRole("button", { name: "Choose what shows here" });
    await expect(button?.closest("#dashboard-sections-header")).not.toBeNull();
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
    await expect(bars?.querySelectorAll("rect")).toHaveLength(7);
    await expect(
      within(bars as HTMLElement).getByText("November 2026, the latest: £50,000"),
    ).toBeInTheDocument();
    await expect(canvas.getAllByText("£320 since October")[0]).toBeDefined();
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
    consumerDebtTotal: 8000,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("What you owe")[0]).toBeDefined();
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
    budgetData: { budgetKnown: false, monthlyIncome: 0, monthlyExpenses: 0, monthlySurplus: null },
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

export const Sample: Story = {
  args: { isSample: true },
  decorators: [
    (Story) => (
      <SampleModeProvider value>
        <Story />
      </SampleModeProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryAllByRole("link", { name: /Open/ })).toHaveLength(0);
    await expect(canvas.getAllByRole("img", { name: "Locked in this example" })[0]).toBeDefined();
  },
};

// Engine-shaped workings for the strip's left over and what you owe (W5 / G15).
const surplusWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "left over each month",
  parts: [
    { labelKey: "in", label: "money in", sign: "+", amount: 4000 },
    { labelKey: "out", label: "going out", sign: "-", amount: 2500 },
  ],
  total: 1500,
  resultLabel: "left over each month",
};

const consumerDebtWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "what you owe",
  parts: [
    { labelKey: "card", label: "Credit card", sign: "+", amount: 900 },
    { labelKey: "loan", label: "Car loan", sign: "+", amount: 3100 },
  ],
  total: 4000,
  resultLabel: "you owe in total",
  notes: ["Student loans and mortgages are left out."],
};

const withWorkingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", {
    name: "How left over each month is worked out",
  })[0];
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await expect(
    canvas.getAllByRole("button", { name: "How what you owe is worked out" })[0],
  ).toBeDefined();
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Money in £4,000");
  await expect(dialog).toHaveTextContent("=equals Left over each month £1,500");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

/** The strip's left over and what you owe each open the engine's working. */
export const WithWorking: Story = {
  args: {
    budgetData: {
      budgetKnown: true,
      monthlyIncome: 4000,
      monthlyExpenses: 2500,
      monthlySurplus: 1500,
      monthsOfCover: 6.2,
      surplusWorking,
    },
    consumerDebtTotal: 4000,
    consumerDebtWorking,
  },
  globals: { theme: "light" },
  play: withWorkingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
