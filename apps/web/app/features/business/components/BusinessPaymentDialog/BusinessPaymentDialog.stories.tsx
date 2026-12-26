import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ACME, ACME_SHARED, IDLE, TODAY } from "../../business.fixtures";
import { BusinessPaymentDialog } from "./BusinessPaymentDialog";

const meta: Meta<typeof BusinessPaymentDialog> = {
  title: "3. Patterns/Business/BusinessPaymentDialog",
  component: BusinessPaymentDialog,
  tags: ["visual"],
  args: {
    open: true,
    payment: "new",
    costs: ACME.costs,
    formKey: "a",
    currency: "GBP",
    today: TODAY,
    faces: { ownerName: null, people: [], memberId: null },
    state: IDLE,
    onCancel: fn(),
    onSave: fn(),
    onDelete: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BusinessPaymentDialog>;

export const Default: Story = {};

/** One the owner made, with its receipt. */
export const Owed: Story = { args: { payment: ACME.payments[0] } };

export const OwedDark: Story = { ...Owed, globals: { theme: "dark" } };

export const SeveralPeople: Story = {
  args: {
    payment: ACME.payments[0],
    faces: { ownerName: "Alex", people: ACME_SHARED.people, memberId: null },
  },
};
