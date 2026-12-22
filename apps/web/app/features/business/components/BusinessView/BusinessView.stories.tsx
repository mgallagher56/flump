import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ACME, IDLE, TODAY } from "../../business.fixtures";
import { BusinessView } from "./BusinessView";

const meta: Meta<typeof BusinessView> = {
  title: "3. Patterns/Business/BusinessView",
  component: BusinessView,
  tags: ["visual"],
  args: { ...ACME, currency: "GBP", today: TODAY, state: IDLE, save: fn() },
};

export default meta;
type Story = StoryObj<typeof BusinessView>;

export const Default: Story = {};

export const Dark: Story = { globals: { theme: "dark" } };

export const Empty: Story = { args: { business: null, costs: [], payments: [] } };
