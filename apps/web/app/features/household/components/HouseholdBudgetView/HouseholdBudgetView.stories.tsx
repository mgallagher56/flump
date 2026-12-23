import { HOUSEHOLD_BUDGET } from "@flump/copy/householdBudget";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HouseholdBudgetView } from "./HouseholdBudgetView";
import { SIGNED_EXAMPLE } from "./HouseholdBudgetView.fixtures";

const meta: Meta<typeof HouseholdBudgetView> = {
  title: "3. Patterns/Household/HouseholdBudgetView",
  component: HouseholdBudgetView,
  parameters: { layout: "padded" },
  args: { data: { withName: "Sam", budget: SIGNED_EXAMPLE } },
};

export default meta;
type Story = StoryObj<typeof HouseholdBudgetView>;

export const BothSharing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(HOUSEHOLD_BUDGET.totalJointNote)).toBeInTheDocument();
    await expect(canvas.getAllByText("Joint · Added by Sam")).toHaveLength(1);
  },
};

export const BothSharingDark: Story = { globals: { theme: "dark" } };

export const NoSharedSavings: Story = {
  args: {
    data: {
      withName: "Sam",
      budget: { ...SIGNED_EXAMPLE, breathingRoom: null, breathingRoomMissing: "savings" },
    },
  },
};

export const Empty: Story = {
  args: {
    data: {
      withName: "Sam",
      budget: {
        lines: [],
        categories: [],
        totalMonthly: 0,
        countsJointLines: false,
        breathingRoom: null,
        breathingRoomMissing: "both",
        yours: [],
      },
    },
  },
};

export const EmptyDark: Story = { ...Empty, globals: { theme: "dark" } };

export const LoadFailed: Story = { args: { data: { withName: "Sam", budget: null } } };
