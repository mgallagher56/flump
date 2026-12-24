import type { Meta, StoryObj } from "@storybook/react";
import { PayBar } from "./PayBar";
import { BEFORE_TAX, SHARES } from "./PayBar.fixtures";

const meta: Meta<typeof PayBar> = {
  title: "3. Patterns/Take-home/PayBar",
  component: PayBar,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: { beforeTax: 3500, beforeTaxWorking: BEFORE_TAX, shares: SHARES },
};

export default meta;
type Story = StoryObj<typeof PayBar>;

export const ThreeParts: Story = {};

export const EveryPart: Story = {
  args: {
    shares: [
      { part: "takeHome", amount: 2579, share: "74%", start: 0, end: 0.737, working: null },
      { part: "incomeTax", amount: 455, share: "13%", start: 0.737, end: 0.867, working: null },
      {
        part: "nationalInsurance",
        amount: 196,
        share: "6%",
        start: 0.867,
        end: 0.923,
        working: null,
      },
      { part: "pension", amount: 175, share: "5%", start: 0.923, end: 0.973, working: null },
      { part: "studentLoan", amount: 95, share: "3%", start: 0.973, end: 1, working: null },
    ],
  },
};
