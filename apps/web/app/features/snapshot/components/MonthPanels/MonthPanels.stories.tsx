import { ChartFigure } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor, within } from "storybook/test";
import { MonthPanels } from "./MonthPanels";

const rows = [
  { month: "2026-07", label: "Jul 26", carried: false, values: { cash: 2400, savings: 8200 } },
  { month: "2026-08", label: "Aug 26", carried: true, values: { cash: 2400, savings: 8200 } },
  { month: "2026-09", label: "Sep 26", carried: false, values: { cash: 2650, savings: 8600 } },
  { month: "2026-10", label: "Oct 26", carried: false, values: { cash: 2500, savings: 9100 } },
];

const meta: Meta<typeof MonthPanels> = {
  title: "4. Charts/Snapshot/MonthPanels",
  tags: ["visual"],
  component: MonthPanels,
  parameters: { layout: "padded" },
  args: {
    id: "story-month-panels",
    rows,
    series: [
      { key: "cash", name: "Cash", color: "primary" },
      { key: "savings", name: "Savings", color: "wealth" },
    ],
  },
  render: (args) => (
    <ChartFigure
      summary="Example amounts each month. Filled dots mark months with a check-in."
      title="Example by month"
    >
      <MonthPanels {...args} />
    </ChartFigure>
  ),
};

export default meta;
type Story = StoryObj<typeof MonthPanels>;

export const WithCarriedMonth: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("story-month-panels").id).toBe("story-month-panels");
    // Three of the four months had a check-in, in each of the two panels.
    await waitFor(() => expect(canvasElement.querySelectorAll("[data-month-dot]")).toHaveLength(6));
  },
};

export const WithCarriedMonthDark: Story = { ...WithCarriedMonth, globals: { theme: "dark" } };
