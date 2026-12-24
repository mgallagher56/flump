import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { MortgageEquityBar } from "./MortgageEquityBar";

const meta: Meta<typeof MortgageEquityBar> = {
  title: "3. Patterns/Mortgage/MortgageEquityBar",
  tags: ["visual"],
  component: MortgageEquityBar,
  parameters: { layout: "padded" },
  args: {
    parts: { home: 240_000, owed: 148_200, equity: 91_800, owedFraction: 0.6175 },
    isProperty: false,
    isShare: false,
    shareNote: null,
  },
};

export default meta;
type Story = StoryObj<typeof MortgageEquityBar>;

export const Sole: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("£91,800")).toBeTruthy();
  },
};

export const Joint: Story = {
  args: {
    parts: { home: 120_000, owed: 74_100, equity: 45_900, owedFraction: 0.6175 },
    isShare: true,
    shareNote: "At your 50% share. The balance on the rest of this page is the whole mortgage.",
  },
};
