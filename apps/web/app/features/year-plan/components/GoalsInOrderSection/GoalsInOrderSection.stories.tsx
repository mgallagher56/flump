import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { GOAL_FACTS, SAVED_ORDER } from "../../fixtures";
import { GoalsInOrderSection } from "./GoalsInOrderSection";

const order = { saved: SAVED_ORDER, keep: fn(), saving: false, problem: null, clearProblem: fn() };

const meta: Meta<typeof GoalsInOrderSection> = {
  title: "6. Pages/Budget/GoalsInOrderSection",
  tags: ["visual"],
  component: GoalsInOrderSection,
  args: { facts: GOAL_FACTS, order, onRetry: fn() },
};

export default meta;
type Story = StoryObj<typeof GoalsInOrderSection>;

export const SavedOrder: Story = {};

export const TryingAnotherOrder: Story = {
  play: async ({ canvasElement }) => {
    const [canvas] = within(canvasElement).getAllByTestId("goals-in-order");
    if (canvas) {
      await userEvent.click(await within(canvas).findByRole("button", { name: "Move Holiday up" }));
      await expect(within(canvas).getByText("5 months later")).toBeVisible();
    }
  },
};

export const NothingInTheOrder: Story = { args: { order: { ...order, saved: [] } } };

export const NothingLeft: Story = { args: { facts: { ...GOAL_FACTS, leftOver: -40 } } };

export const PaymentNotLinked: Story = {
  args: {
    facts: {
      ...GOAL_FACTS,
      items: GOAL_FACTS.items.map((item) =>
        item.kind === "debt" ? { ...item, inBudget: false } : item,
      ),
    },
  },
};

export const NoGoalsOrDebts: Story = { args: { facts: { ...GOAL_FACTS, items: [] } } };

export const KeepingNeedsPlus: Story = { args: { order: { ...order, problem: "plus" } } };

export const GoalsNotRead: Story = { args: { facts: null } };
