import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { PlanTab } from "./PlanTab";

const meta: Meta<typeof PlanTab> = {
  title: "3. Patterns/Settings/PlanTab",
  component: PlanTab,
  parameters: { layout: "padded" },
  args: { plan: { plus: false, until: null, source: null, shared: false } },
};

export default meta;
type Story = StoryObj<typeof PlanTab>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("heading", { level: 2, name: "Your plan" }),
    ).toBeInTheDocument();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

/** Flump Plus paid through Stripe. */
export const Plus: Story = {
  args: {
    plan: { plus: true, until: "2027-01-16T12:00:00.000Z", source: "stripe", shared: false },
  },
};
