import { ChartFigure } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor, within } from "storybook/test";
import { toLinePoints } from "~/features/snapshot/snapshotModel";
import { MonthLinePlot } from "./MonthLinePlot";

const balances = [183_000, 182_500, 182_000, 181_500, 181_000, 180_500, 180_000];
const points = toLinePoints(
  balances.map((value, i) => ({
    month: `2026-${String(i + 5).padStart(2, "0")}`,
    value,
    // This month's saved balance, not recorded yet: the open dot at the end.
    carried: i === balances.length - 1,
  })),
);
const last = points.at(-1);

const meta: Meta<typeof MonthLinePlot> = {
  title: "4. Charts/MonthLinePlot",
  tags: ["visual"],
  component: MonthLinePlot,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <ChartFigure
        annotation={last ? { x: last.label, label: "£180,000" } : undefined}
        directLabels
        minPoints={2}
        pointCount={points.length}
        summary="Down £3,000 since May 2026."
        title="Mortgage balance history"
      >
        <Story />
      </ChartFigure>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof MonthLinePlot>;

/** Seven months ending on this month's saved balance: ticks May, Jul, Sep, Nov; open dot at the end. */
export const SavedEnd: Story = {
  args: { id: "month-line-plot-story", points, valueName: "Balance" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("month-line-plot-story")).toBeVisible();
    await expect(canvas.getByRole("figure", { name: "Mortgage balance history" })).toBeVisible();
    // Only the last month is not recorded, so the one dot is its open one.
    await waitFor(() =>
      expect(canvasElement.querySelectorAll(".recharts-reference-dot")).toHaveLength(1),
    );
    await expect(canvasElement.querySelector("[data-month-dot]")).toBeNull();
  },
};

export const Dark: Story = {
  ...SavedEnd,
  globals: { theme: "dark" },
};
