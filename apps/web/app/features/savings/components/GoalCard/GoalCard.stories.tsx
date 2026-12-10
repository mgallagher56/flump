import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { GoalCard } from "./GoalCard";

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;

const meta: Meta<typeof GoalCard> = {
  title: "3. Patterns/Savings/GoalCard",
  component: GoalCard,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <ul className={css({ listStyle: "none", margin: 0, padding: 0, maxWidth: "md" })}>
        <Story />
      </ul>
    ),
  ],
  args: {
    pounds,
    showAccount: true,
    onChange: fn(),
    onRemove: fn(),
    view: {
      id: "g1",
      accountId: "a1",
      accountName: "Holiday pot",
      label: "Holiday in Japan",
      target: 3000,
      targetDate: "2027-06-01",
      saved: 2000,
      remaining: 1000,
      percent: 66,
      time: { status: "months", months: 4, reachBy: { month: 4, year: 2027 } },
      afterToday: 4000,
      afterAtReach: 5000,
    },
  },
};

export default meta;
type Story = StoryObj<typeof GoalCard>;

export const OnTheWay: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("£2,000 of £3,000 saved.")).toBeVisible();
  },
};

export const OnTheWayDark: Story = { ...OnTheWay, globals: { theme: "dark" } };

export const Reached: Story = {
  args: {
    view: {
      id: "g2",
      accountId: "a1",
      accountName: "Holiday pot",
      label: "New bike",
      target: 800,
      targetDate: null,
      saved: 2000,
      remaining: 0,
      percent: 100,
      time: { status: "reached" },
      afterToday: 6200,
      afterAtReach: null,
    },
  },
};

Reached.play = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("The account already holds this amount.")).toBeVisible();
};

export const ReachedDark: Story = { ...Reached, globals: { theme: "dark" } };
