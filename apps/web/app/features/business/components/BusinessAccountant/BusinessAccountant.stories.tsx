import type { Meta, StoryObj } from "@storybook/react";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessAccountant } from "./BusinessAccountant";

const meta: Meta<typeof BusinessAccountant> = {
  title: "3. Patterns/Business/BusinessAccountant",
  component: BusinessAccountant,
  tags: ["visual"],
  args: {
    payments: ACME.payments,
    moneyIn: ACME.moneyIn,
    currency: "GBP",
    today: TODAY,
    download: async () => undefined,
  },
};

export default meta;
type Story = StoryObj<typeof BusinessAccountant>;

export const Default: Story = {};
