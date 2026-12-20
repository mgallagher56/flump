import type { FigureWorking, SavingsInterestEstimate } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { SavingsSummaryCards } from "./SavingsSummaryCards";

const interestWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "interest earned over the next year",
  parts: [
    { labelKey: "s1", label: "Cash ISA", sign: "+", amount: 127 },
    { labelKey: "s2", label: "Easy access saver", sign: "+", amount: 123 },
  ],
  total: 250,
};

const interest: SavingsInterestEstimate = {
  total: 250,
  isa: 127,
  outsideIsa: 123,
  accountsCounted: 2,
  accountsWithoutRate: 0,
  working: interestWorking,
};

const savingsWorkings = {
  total: {
    kind: "sum",
    figureLabel: "total savings",
    parts: [
      { labelKey: "s1", label: "Cash ISA", sign: "+", amount: 12_000 },
      { labelKey: "s2", label: "Easy access saver", sign: "+", amount: 9000 },
    ],
    total: 21_000,
    resultLabel: "in savings in total",
  },
  monthly: {
    kind: "sum",
    figureLabel: "saved each month",
    parts: [
      { labelKey: "s1", label: "Cash ISA", sign: "+", amount: 200 },
      { labelKey: "s2", label: "Easy access saver", sign: "+", amount: 100 },
    ],
    total: 300,
    resultLabel: "saved each month",
  },
  interest: interestWorking,
  isa: {
    kind: "formula",
    figureLabel: "paid into ISAs this tax year",
    sentence: "£200 a month × 8 months since 6 April = £1,600 paid into adult ISAs.",
  },
} satisfies {
  total: FigureWorking;
  monthly: FigureWorking;
  interest: FigureWorking;
  isa: FigureWorking;
};

const meta: Meta<typeof SavingsSummaryCards> = {
  title: "3. Patterns/Savings/SavingsSummaryCards",
  component: SavingsSummaryCards,
  parameters: { layout: "padded" },
  args: {
    totalSavingsBalance: 21_000,
    accountCount: 2,
    monthlySaving: 300,
    interest,
    isaUsed: 1600,
    hasIsaAccount: true,
  },
};

export default meta;
type Story = StoryObj<typeof SavingsSummaryCards>;

export const Populated: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Total savings")[0]).toBeDefined();
    await expect(canvas.getAllByText("£21,000")[0]).toBeDefined();
  },
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", { name: "How total savings is worked out" })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "savings-total-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Cash ISA £12,000");
  await expect(dialog).toHaveTextContent("=equals Total savings £21,000");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { workings: savingsWorkings },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
