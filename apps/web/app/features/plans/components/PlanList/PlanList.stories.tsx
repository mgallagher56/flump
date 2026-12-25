import { ToastProvider } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import {
  CAR_PLAN,
  EMPTY_ROWS,
  NEXT_YEARS_FACTS,
  NO_DATES,
  PAY_PLAN,
  PLAN_ROWS,
} from "../../plans.fixtures";
import { PlanList } from "./PlanList";

const meta: Meta<typeof PlanList> = {
  title: "3. Patterns/Plan a change/PlanList",
  component: PlanList,
  args: {
    plans: [CAR_PLAN, PAY_PLAN],
    rows: PLAN_ROWS,
    nextYears: NEXT_YEARS_FACTS,
    goalsFailed: false,
    hasPlus: true,
  },
  decorators: [
    (Story) => (
      <ToastProvider>
        <MemoryRouter>
          <Story />
        </MemoryRouter>
      </ToastProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof PlanList>;

export const Default: Story = { tags: ["visual"] };

export const Dark: Story = { globals: { theme: "dark" } };

export const Empty: Story = { args: { plans: [] } };

export const NoBudget: Story = { args: { plans: [], rows: EMPTY_ROWS, nextYears: NO_DATES } };

export const MenuOpen: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("button", { name: "Actions for New car" }),
    );
    const remove = await screen.findByRole("menuitem", { name: "Delete plan" });
    await waitFor(() => expect(remove).toBeVisible());
  },
};
