import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HouseholdPensionsSideBySide } from "./HouseholdPensionsSideBySide";

const meta: Meta<typeof HouseholdPensionsSideBySide> = {
  title: "3. Patterns/Household/HouseholdPensionsSideBySide",
  component: HouseholdPensionsSideBySide,
  parameters: { layout: "padded" },
  args: {
    otherName: "Sam",
    pensions: [
      {
        accountId: "11111111-1111-4111-8111-111111111111",
        name: "Workplace pension",
        type: "Pension",
        accountSubtype: null,
        childMoney: false,
        ownership: "sole",
        wholeBalance: 45_000,
        myShare: null,
        addedBy: "you",
        history: [],
      },
      {
        accountId: null,
        name: "SIPP",
        type: "Pension",
        accountSubtype: null,
        childMoney: false,
        ownership: "sole",
        wholeBalance: 38_000,
        myShare: null,
        addedBy: "other",
        history: [],
      },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof HouseholdPensionsSideBySide>;

export const SideBySide: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Your pensions")).toBeInTheDocument();
    await expect(canvas.getByText("Sam's pensions")).toBeInTheDocument();
  },
};

export const SideBySideDark: Story = { globals: { theme: "dark" } };
