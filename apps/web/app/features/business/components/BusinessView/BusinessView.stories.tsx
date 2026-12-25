import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { ACME, IDLE, TODAY } from "../../business.fixtures";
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
  args: { page: "payments" },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByText("Paid each month")).toBeVisible();
  },
};

export const Empty: Story = {
  args: { business: null, costs: [], payments: [], dates: [], moneyIn: [] },
};
