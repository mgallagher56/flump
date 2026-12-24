import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { HOUSEHOLD_FACTS, HOUSEHOLD_LINES } from "../../fixtures";
import { YearPlanPage } from "./YearPlanPage";

const meta: Meta<typeof YearPlanPage> = {
  title: "6. Pages/Budget/YearPlanPage",
  tags: ["visual"],
  component: YearPlanPage,
  parameters: { layout: "fullscreen" },
  args: {
    facts: HOUSEHOLD_FACTS,
    showsMoneyInOut: true,
    ukRules: true,
    yearStart: { month: null, onChange: fn(), error: null },
  },
};

export default meta;
type Story = StoryObj<typeof YearPlanPage>;

export const ShortMonthOpen: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /March 2027/ }));
    await expect(await canvas.findByRole("region", { name: "March 2027" })).toHaveTextContent(
      "Short by £400",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Bills" }));
    await expect(canvas.getByRole("row", { name: "Car insurance £600" })).toBeVisible();
  },
};

export const ShortMonthOpenDark: Story = { ...ShortMonthOpen, globals: { theme: "dark" } };

export const MoreOutThanIn: Story = {
  args: {
    facts: {
      ...HOUSEHOLD_FACTS,
      savings: 500,
      lines: HOUSEHOLD_LINES.map((line) =>
        line.id === "pay" ? { ...line, amount: 2150.5 } : line,
      ),
    },
  },
};

export const PartOfTheYearGone: Story = {
  args: {
    facts: { ...HOUSEHOLD_FACTS, thisMonth: "2027-06" },
    yearStart: { month: 1, onChange: fn(), error: null },
  },
};

export const EntryNotSet: Story = {
  args: {
    facts: {
      ...HOUSEHOLD_FACTS,
      lines: HOUSEHOLD_LINES.map((line) =>
        line.id === "rent" ? { ...line, linked: "housing", notSet: true } : line,
      ),
    },
  },
};

export const NoMoneyIn: Story = {
  args: {
    facts: { ...HOUSEHOLD_FACTS, lines: HOUSEHOLD_LINES.filter((line) => !line.isIncome) },
  },
};

export const NoBudget: Story = { args: { facts: { ...HOUSEHOLD_FACTS, lines: [] } } };
