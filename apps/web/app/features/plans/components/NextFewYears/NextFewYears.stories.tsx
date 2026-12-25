import type { Meta, StoryObj } from "@storybook/react";
import { userEvent, within } from "storybook/test";
import { CAR_PLAN, NEXT_YEARS_FACTS, NO_DATES, PAY_PLAN } from "../../plans.fixtures";
import { NextFewYears } from "./NextFewYears";

const meta: Meta<typeof NextFewYears> = {
  title: "3. Patterns/Plan a change/NextFewYears",
  component: NextFewYears,
  args: {
    facts: NEXT_YEARS_FACTS,
    goalsFailed: false,
    needsPlus: false,
    plans: [CAR_PLAN, PAY_PLAN],
  },
};

export default meta;
type Story = StoryObj<typeof NextFewYears>;

export const Default: Story = {};

export const WithPlan: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    await userEvent.selectOptions(
      within(canvasElement).getByRole("combobox", { name: "Show changes from a plan" }),
      "New car",
    );
  },
};

export const Empty: Story = { args: { facts: NO_DATES, plans: [] } };

export const GoalsFailed: Story = { args: { goalsFailed: true } };

export const NeedsPlus: Story = { args: { needsPlus: true } };
