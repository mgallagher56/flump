import { figureKnown, figureUnknown } from "@flump/finance-engine";
import type { EssentialCommitments, MonthsOfCover } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { BreathingRoom } from "./BreathingRoom";

/** Essential spending of £2,800 a month, with no debt or essential savings. */
const commitments: EssentialCommitments = {
  essentialsExcludingDebt: 2800,
  accountMinimums: 0,
  minimumsEstimated: false,
  budgetDebtPayments: 0,
  debtPaymentRowIds: [],
  debtCommitment: 0,
  countedMinimumIds: [],
  countedDebtRowIds: [],
  total: 2800,
  essentialSavings: 0,
};

const workings: MonthsOfCover["workings"] = {
  months: {
    kind: "formula",
    figureLabel: "breathing room",
    sentence: "£4,200 savings ÷ £2,800 essential spending a month = about 1.5 months.",
  },
  liquidCash: {
    kind: "sum",
    figureLabel: "money to draw on",
    parts: [{ labelKey: "s1", label: "Easy Saver", sign: "+", amount: 4200 }],
    total: 4200,
  },
  monthlyEssentials: {
    kind: "sum",
    figureLabel: "essential spending each month",
    parts: [{ labelKey: "e1", label: "Rent and bills", sign: "+", amount: 2800 }],
    total: 2800,
  },
};

const baseFigure = figureKnown<MonthsOfCover>({
  months: 1.5,
  liquidCash: 4200,
  monthlyEssentials: 2800,
  keptIncome: 0,
  monthlyFromSavings: 2800,
  coveredByIncome: false,
  choices: { excludedAccountIds: [], keptIncomeIds: [] },
  commitments,
  workings,
});

const meta: Meta<typeof BreathingRoom> = {
  title: "3. Patterns/Budget/BreathingRoom",
  component: BreathingRoom,
  parameters: { layout: "padded" },
  args: { figure: baseFigure },
};

export default meta;
type Story = StoryObj<typeof BreathingRoom>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("1.5 months")[0]).toBeDefined();
    // Where the figure comes from is in its info button only (owner, 20 Dec 2026).
    await expect(canvas.queryAllByTestId("breathing-room-source")).toHaveLength(0);
  },
};

/** Opened: the saved figure and the what-if below it. */
export const Open: Story = {
  args: { whatIf: <p>The runway what-if sits here.</p> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getAllByRole("button", { name: "How long your money lasts" })[0];
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.getAllByText("Breathing room: about 1.5 months.")[0]).toBeVisible();
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await waitFor(() =>
      expect(canvas.getAllByText("The runway what-if sits here.")[0]).toBeVisible(),
    );
  },
};

export const EssentialsNotSet: Story = {
  args: { figure: figureUnknown(["budgetEssentials"], "not-set") },
  play: async ({ canvasElement }) => {
    // Closed, the summary says what to add.
    await expect(
      within(canvasElement).getAllByText(
        "Add your essential spending to see your Breathing room.",
      )[0],
    ).toBeVisible();
    await expect(
      within(canvasElement).getAllByText("Add your essential spending to see this.")[0],
    ).toBeDefined();
  },
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", { name: "How breathing room is worked out" })[0];
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await expect(trigger).toHaveAttribute("data-working-id", "breathing-room-result-working");
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("£4,200 savings");
  // The pop-up ends with a link to the accounts the figure draws on.
  const link = within(dialog).getByRole("link", { name: "View your savings accounts" });
  await expect(link).toHaveAttribute("href", "/app/savings");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { figure: baseFigure },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
