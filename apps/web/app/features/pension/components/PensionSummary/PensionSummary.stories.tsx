import type { FigureWorking } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { PensionSummary } from "./PensionSummary";

const meta: Meta<typeof PensionSummary> = {
  title: "3. Patterns/Pension/PensionSummary",
  component: PensionSummary,
  parameters: { layout: "padded" },
  args: {
    totalValue: 96_000,
    potsCount: 1,
    monthlyTotal: 532,
    onAddPot: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof PensionSummary>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.

export const Populated: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll("[data-tone='hero']").length).toBeGreaterThan(0);
    await expect(within(canvasElement).getAllByText("Going in each month")[0]).toBeDefined();
    await expect(within(canvasElement).queryAllByText("Income at retirement")).toHaveLength(0);
  },
};

export const NoPots: Story = {
  args: { potsCount: 0, totalValue: 0 },
  play: async ({ canvasElement, args }) => {
    await expect(canvasElement.querySelectorAll("[data-tone='hero']").length).toBe(0);
    within(canvasElement).getAllByRole("button", { name: "Add pension pot" })[0]?.click();
    await expect(args.onAddPot).toHaveBeenCalled();
  },
};

export const NoSalary: Story = {
  args: { monthlyTotal: null },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getAllByText("Add your salary to see what goes in each month")[0],
    ).toBeDefined();
  },
};

export const RatesNotSet: Story = {
  args: { monthlyTotal: null, ratesNotSet: true },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getAllByText(
        "Add your contribution rates to see what goes in each month",
      )[0],
    ).toBeDefined();
  },
};

const pensionWorkings = {
  totalValue: {
    kind: "sum",
    figureLabel: "total in your pots",
    parts: [{ labelKey: "p1", label: "Workplace pension", sign: "+", amount: 96_000 }],
    total: 96_000,
    resultLabel: "in pensions in total",
  },
  monthlyTotal: {
    kind: "sum",
    figureLabel: "going in each month",
    parts: [
      { labelKey: "emp", label: "your 5% contribution", sign: "+", amount: 332 },
      { labelKey: "er", label: "employer 3% contribution", sign: "+", amount: 200 },
    ],
    total: 532,
    resultLabel: "going in each month",
  },
} satisfies { totalValue: FigureWorking; monthlyTotal: FigureWorking };

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", {
    name: "How going in each month is worked out",
  })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "pension-monthly-going-in-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Your 5% contribution £332");
  await expect(dialog).toHaveTextContent("=equals Going in each month £532");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { workings: pensionWorkings },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
