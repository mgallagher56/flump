import { formatCurrency } from "@flump/format";
import { Plus } from "@flump/icons/web";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ACME, TODAY } from "../../business.fixtures";
import { BusinessPayments } from "./BusinessPayments";

const meta: Meta<typeof BusinessPayments> = {
  title: "3. Patterns/Business/BusinessPayments",
  component: BusinessPayments,
  args: {
    payments: ACME.payments,
    currency: "GBP",
    today: TODAY,
    money: (amount, currency = "GBP") => formatCurrency(amount, currency, { fractionDigits: 2 }),
    addPayment: { id: "story-add-payment", label: "Add a payment", icon: Plus, onSelect: fn() },
    nameOf: () => "Me",
    onOpen: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BusinessPayments>;

export const Default: Story = {};

export const Empty: Story = { args: { payments: [] } };
