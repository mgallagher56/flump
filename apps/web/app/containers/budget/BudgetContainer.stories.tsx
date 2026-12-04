import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { sampleBudgetEntries } from "~/features/budget/sampleBudgetEntries";
import BudgetContainer from "./BudgetContainer";

const loaderData = {
  accounts: [
    { id: "acc-1", name: "Monzo", type: "Current", balance: 4500 },
    { id: "acc-2", name: "Marcus", type: "Saving", balance: 12_000 },
  ],
  accountDetails: [],
  budgetEntries: sampleBudgetEntries(),
  userProfile: {
    customBudgetCategories: ["transport", "pets", "holidays", "children"],
    hasResetFinancialData: true,
    monthlyTakeHome: 3400,
  },
};

const meta: Meta<typeof BudgetContainer> = {
  title: "6. Pages/Budget",
  tags: ["visual"],
  component: BudgetContainer,
  parameters: { layout: "fullscreen", router: { loaderData } },
};

export default meta;
type Story = StoryObj<typeof BudgetContainer>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Overview: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("Your budget")[0]).toBeDefined();
    await expect(within(canvasElement).getAllByText("Left over each month")[0]).toBeDefined();
    await expect(
      within(canvasElement).getAllByRole("button", { name: "Edit budget" })[0],
    ).toBeDefined();
  },
};

export const Empty: Story = {
  parameters: { router: { loaderData: { ...loaderData, budgetEntries: [] } } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getAllByRole("button", { name: "Add common budget items" })[0],
    ).toBeDefined();
  },
};

/** Just after onboarding: the seed rows only, so the page offers the common items beside Edit. */
export const AfterOnboarding: Story = {
  parameters: {
    router: {
      loaderData: {
        ...loaderData,
        budgetEntries: sampleBudgetEntries().filter(
          (entry) => entry.isIncome || entry.category === "housing",
        ),
      },
    },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getAllByRole("button", { name: "Add common budget items" })[0],
    ).toBeDefined();
    await expect(
      within(canvasElement).getAllByRole("button", { name: "Edit budget" })[0],
    ).toBeDefined();
  },
};
