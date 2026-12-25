import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { datesBody } from "../../bodies/dates";
import { moneyInBody } from "../../bodies/moneyIn";
import { paymentsBody } from "../../bodies/payments";
import { peopleBody } from "../../bodies/people";
import { ACME, ACME_SHARED, IDLE, NO_BUSINESS, TODAY } from "../../business.fixtures";
import { BusinessView } from "./BusinessView";

const meta: Meta<typeof BusinessView> = {
  title: "3. Patterns/Business/BusinessView",
  component: BusinessView,
  tags: ["visual"],
  args: { ...ACME, page: "home", currency: "GBP", today: TODAY, state: IDLE, save: fn() },
};

export default meta;
type Story = StoryObj<typeof BusinessView>;

export const Home: Story = {};
export const HomeDark: Story = { globals: { theme: "dark" } };

export const Costs: Story = { args: { page: "costs" } };

/** The payments chart's code comes after the page, so its picture waits for it. */
export const Payments: Story = {
  args: { page: "payments", body: paymentsBody },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByText("Paid each month")).toBeVisible();
  },
};

export const MoneyIn: Story = { args: { page: "money-in", body: moneyInBody } };

export const NoMoneyIn: Story = {
  args: { page: "money-in", body: moneyInBody, moneyIn: [], payments: [] },
};

export const Overdrawn: Story = {
  args: { business: { ...ACME.business, balance: { amount: -250, date: TODAY } } },
};

export const NoBalance: Story = { args: { business: { ...ACME.business, balance: null } } };

export const People: Story = { args: { ...ACME_SHARED, page: "people", body: peopleBody } };

export const SharedPayments: Story = {
  args: { ...ACME_SHARED, page: "payments", body: paymentsBody },
  play: Payments.play,
};

export const Dates: Story = { args: { page: "dates", body: datesBody } };

/** With none yet, the common ones are open to pick from. */
export const NoDates: Story = { args: { page: "dates", body: datesBody, dates: [] } };

export const Empty: Story = {
  args: NO_BUSINESS,
};
