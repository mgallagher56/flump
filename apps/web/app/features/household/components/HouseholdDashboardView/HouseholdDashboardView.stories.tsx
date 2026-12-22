import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HouseholdDashboardView } from "./HouseholdDashboardView";

const SAMPLE_VIEW = {
  withName: "Sam",
  view: {
    accounts: [
      {
        accountId: "11111111-1111-4111-8111-111111111111",
        name: "Bills account",
        type: "Current" as const,
        accountSubtype: null,
        childMoney: false,
        ownership: "joint" as const,
        wholeBalance: 2400,
        myShare: 1200,
        addedBy: "you" as const,
        history: [],
      },
      {
        accountId: null,
        name: "Holiday pot",
        type: "Saving" as const,
        accountSubtype: null,
        childMoney: false,
        ownership: "sole" as const,
        wholeBalance: 5000,
        myShare: null,
        addedBy: "other" as const,
        history: [],
      },
      {
        accountId: "22222222-2222-4222-8222-222222222222",
        name: "Workplace pension",
        type: "Pension" as const,
        accountSubtype: null,
        childMoney: false,
        ownership: "sole" as const,
        wholeBalance: 45_000,
        myShare: null,
        addedBy: "you" as const,
        history: [],
      },
      {
        accountId: null,
        name: "Sam SIPP",
        type: "Pension" as const,
        accountSubtype: null,
        childMoney: false,
        ownership: "sole" as const,
        wholeBalance: 38_000,
        myShare: null,
        addedBy: "other" as const,
        history: [],
      },
    ],
    netWorth: {
      netWorth: 90_400,
      totalAssets: 90_400,
      totalLiabilities: 0,
    },
    netWorthHistory: [],
  },
};

const meta: Meta<typeof HouseholdDashboardView> = {
  title: "3. Patterns/Household/HouseholdDashboardView",
  component: HouseholdDashboardView,
  parameters: { layout: "padded" },
  args: { data: SAMPLE_VIEW },
};

export default meta;
type Story = StoryObj<typeof HouseholdDashboardView>;

export const Populated: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Household net worth")).toBeInTheDocument();
    await expect(canvas.getByText("Bills account")).toBeInTheDocument();
  },
};

export const PopulatedDark: Story = { globals: { theme: "dark" } };

export const Empty: Story = {
  args: {
    data: {
      withName: "Sam",
      view: {
        accounts: [],
        netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
        netWorthHistory: [],
      },
    },
  },
};

export const EmptyDark: Story = { ...Empty, globals: { theme: "dark" } };
