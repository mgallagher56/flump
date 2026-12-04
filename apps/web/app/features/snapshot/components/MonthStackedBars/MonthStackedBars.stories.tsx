import { ChartFigure } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { MonthStackedBars } from "./MonthStackedBars";

const rows = [
  { month: "2026-07", label: "Jul 26", carried: false, values: { cash: 2400, savings: 8200 } },
  { month: "2026-08", label: "Aug 26", carried: true, values: { cash: 2400, savings: 8200 } },
  { month: "2026-09", label: "Sep 26", carried: false, values: { cash: 2650, savings: 8600 } },
  { month: "2026-10", label: "Oct 26", carried: false, values: { cash: 2500, savings: 9100 } },
];

const meta: Meta<typeof MonthStackedBars> = {
  title: "4. Charts/Snapshot/MonthStackedBars",
  tags: ["visual"],
  component: MonthStackedBars,
  parameters: { layout: "padded" },
  args: {
    id: "story-stacked-bars",
    rows,
    series: [
      { key: "cash", name: "Cash", color: "primary" },
      { key: "savings", name: "Savings", color: "wealth" },
    ],
  },
  render: (args) => (
    <ChartFigure
      summary="Example amounts each month. Months with no check-in show as dashed bars."
      title="Example by month"
    >
      <MonthStackedBars {...args} />
    </ChartFigure>
  ),
};

export default meta;
type Story = StoryObj<typeof MonthStackedBars>;

export const WithCarriedMonth: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("story-stacked-bars").id).toBe("story-stacked-bars");
  },
};

export const WithCarriedMonthDark: Story = { ...WithCarriedMonth, globals: { theme: "dark" } };
