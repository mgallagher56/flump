import type { DebtPageFigures } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { DebtSummary } from "./DebtSummary";

const meta: Meta<typeof DebtSummary> = {
  title: "3. Patterns/Debt/DebtSummary",
  component: DebtSummary,
  parameters: { layout: "padded" },
  args: {
    totalDebt: 8400,
    debtCount: 2,
    monthlyMinimumTotal: 210,
    debtFreeDate: "August 2028",
    onAddRate: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof DebtSummary>;

// The Storybook decorator renders light and dark side by side.
export const Populated: Story = {
  play: async ({ canvasElement }) => {
    const hero = canvasElement.querySelectorAll("[data-tone='hero']");
    await expect(hero.length).toBeGreaterThan(0);
    await expect(hero[0]?.textContent).toContain("Cards and loans");
  },
};

export const AprNotSet: Story = {
  args: { missingAprCount: 2 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).not.toContain("Not set");
    await expect(canvasElement.textContent).toContain(
      "Add the rate for 2 debts to see your debt-free date",
    );
  },
};

export const PaymentsNeverPayOff: Story = {
  args: { payoffAchievable: false },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain("Not paid off");
  },
};

export const EstimatedMinimums: Story = {
  args: { minimumEstimated: true },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain("some are estimates");
  },
};

export const PromoRateAssumed: Story = {
  args: { promoRevertAssumed: true },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain(
      "After a 0% deal ends we assume 24.9% APR, as no rate for after the deal is saved.",
    );
  },
};

const debtWorkings: DebtPageFigures["workings"] = {
  totalDebt: {
    kind: "sum",
    figureLabel: "cards and loans",
    parts: [
      { labelKey: "c1", label: "Everyday card", sign: "+", amount: 3400 },
      { labelKey: "l1", label: "Car loan", sign: "+", amount: 5000 },
    ],
    total: 8400,
    // As the engine's consumer debt working writes it (buildConsumerDebtWorking).
    resultLabel: "you owe in total",
    notes: ["Student loans and mortgages are left out."],
  },
  debtFreeDate: {
    kind: "formula",
    figureLabel: "debt-free date",
    sentence: "Estimated payoff in August 2028 at minimum payments of £210 a month.",
  },
  monthlyMinimumTotal: {
    kind: "sum",
    figureLabel: "paying each month",
    parts: [
      { labelKey: "c1", label: "Everyday card", sign: "+", amount: 90 },
      { labelKey: "l1", label: "Car loan", sign: "+", amount: 120 },
    ],
    total: 210,
    resultLabel: "a month",
  },
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", { name: "How cards and loans are worked out" })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "debt-total-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Everyday card £3,400");
  await expect(dialog).toHaveTextContent("=equals Cards and loans £8,400");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { workings: debtWorkings },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
