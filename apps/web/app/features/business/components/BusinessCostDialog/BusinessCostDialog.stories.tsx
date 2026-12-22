import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ACME, IDLE } from "../../business.fixtures";
import { BusinessCostDialog } from "./BusinessCostDialog";

/** The planned cost, priced in dollars. */
const PRICED_ABROAD = ACME.costs[4];

const meta: Meta<typeof BusinessCostDialog> = {
  title: "3. Patterns/Business/BusinessCostDialog",
  component: BusinessCostDialog,
  tags: ["visual"],
  args: {
    open: true,
    cost: "new",
    formKey: "a",
    currency: "GBP",
    state: IDLE,
    onCancel: fn(),
    onSave: fn(),
    onDelete: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BusinessCostDialog>;

export const Default: Story = {};

export const Dark: Story = { globals: { theme: "dark" } };

export const AnotherCurrency: Story = { args: { cost: PRICED_ABROAD } };
