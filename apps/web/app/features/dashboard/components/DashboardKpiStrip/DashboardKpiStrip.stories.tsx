import type { FigureWorking } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DashboardKpiStrip } from "./DashboardKpiStrip";

const meta: Meta<typeof DashboardKpiStrip> = {
  title: "3. Patterns/Dashboard/DashboardKpiStrip",
  component: DashboardKpiStrip,
  parameters: { layout: "padded" },
  args: {
    monthlySurplus: 1500,
    totalOwed: null,
    pensionPot: 30_000,
  },
};

export default meta;
type Story = StoryObj<typeof DashboardKpiStrip>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const WithPension: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Left over each month")[0]).toBeDefined();
    await expect(canvas.getAllByText("Pension pots")[0]).toBeDefined();
  },
};

export const WithDebt: Story = {
  args: { totalOwed: 8000 },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("What you owe")[0]).toBeDefined();
  },
};

export const Shortfall: Story = { args: { monthlySurplus: 250, short: true } };

export const NoBudget: Story = {
  args: { monthlySurplus: null },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getAllByText("Add your budget to see what is left over each month")[0],
    ).toBeDefined();
  },
};

export const BudgetOnly: Story = {
  args: { pensionPot: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Left over each month")[0]).toBeDefined();
    await expect(canvas.queryByText("Not set")).toBeNull();
  },
};

const leftOverWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "left over each month",
  parts: [
    { labelKey: "in", label: "money in", sign: "+", amount: 4000 },
    { labelKey: "out", label: "going out", sign: "-", amount: 2500 },
  ],
  total: 1500,
  resultLabel: "left over each month",
};

const pensionPotsWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "pension pots",
  parts: [{ labelKey: "p1", label: "Workplace pension", sign: "+", amount: 30_000 }],
  total: 30_000,
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", {
    name: "How left over each month is worked out",
  })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "home-left-over-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Money in £4,000");
  await expect(dialog).toHaveTextContent("=equals Left over each month £1,500");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { firstWorking: leftOverWorking, secondWorking: pensionPotsWorking },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
