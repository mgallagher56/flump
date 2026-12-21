import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { sampleBudgetEntries } from "../../sampleBudgetEntries";
import { BudgetOverview } from "./BudgetOverview";

const meta: Meta<typeof BudgetOverview> = {
  title: "3. Patterns/Budget/BudgetOverview",
  component: BudgetOverview,
  parameters: { layout: "padded" },
  args: { entries: sampleBudgetEntries() },
};

export default meta;
type Story = StoryObj<typeof BudgetOverview>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Left over")[0]).toBeDefined();
    await expect(canvas.getAllByText("Money in")[0]).toBeDefined();
    await expect(canvas.getAllByText("Going out")[0]).toBeDefined();
    // Savings are their own figure, not part of going out (owner, 21 Dec 2026).
    await expect(canvas.getAllByText("Saved")[0]).toBeDefined();
    // No safe to spend line under the hero (owner, 20 Dec 2026).
    await expect(canvas.queryAllByText(/safe to spend/i)).toHaveLength(0);
  },
};

/** Short: the same colours as any other month, no alarm and no list of services. */
export const ShortEachMonth: Story = {
  args: {
    entries: sampleBudgetEntries().map((e) => (e.id === "i1" ? { ...e, amount: 1800 } : e)),
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("Short")[0]).toBeDefined();
  },
};

const takeHomePicture = buildWorkspacePicture({
  userProfile: {
    annualSalary: 38_000,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: 5,
    isSalarySacrifice: false,
  },
  budgetEntries: sampleBudgetEntries(),
});

/**
 * With saved pay details, money in comes from take-home (owner decision D-6-A). Left over's
 * working opens the engine's sum and hands focus back to its trigger on Escape.
 */
const leftOverWorkingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", {
    name: "How left over each month is worked out",
  })[0];
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await expect(trigger).toHaveAttribute("data-working-id", "budget-left-over-working");
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Money in £3,400");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(trigger).toHaveFocus());
};

export const WithWorking: Story = {
  args: { picture: takeHomePicture },
  globals: { theme: "light" },
  play: leftOverWorkingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
