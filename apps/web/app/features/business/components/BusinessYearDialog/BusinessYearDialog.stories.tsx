import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessYearDialog } from "./BusinessYearDialog";

const meta: Meta<typeof BusinessYearDialog> = {
  title: "3. Patterns/Business/BusinessYearDialog",
  component: BusinessYearDialog,
  tags: ["visual"],
  args: {
    open: true,
    payments: ACME.payments,
    moneyIn: ACME.moneyIn,
    currency: "GBP",
    today: TODAY,
    onClose: fn(),
    download: async () => undefined,
  },
};

export default meta;
type Story = StoryObj<typeof BusinessYearDialog>;

export const Default: Story = {};
