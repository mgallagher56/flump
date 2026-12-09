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
  debtCommitment: 0,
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
    // The sentence is split across Money spans, so the whole paragraph's text is asserted.
    const source = canvas.getByTestId("breathing-room-source");
    await expect(source.textContent).toBe(
      "From your savings of £4,200 and essentials of £2,800 a month. View your savings accounts",
    );
  },
};

/** Opened: the saved figure, where it comes from, and the what-if below it. */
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
  // The section starts closed to its summary (collapsible sections spec, choice C).
  await userEvent.click(canvas.getAllByRole("button", { name: "How long your money lasts" })[0]);
  const trigger = canvas.getAllByRole("button", { name: "How money to draw on is worked out" })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "breathing-room-savings-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Easy Saver £4,200");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { figure: baseFigure },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
