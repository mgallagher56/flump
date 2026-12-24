import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor } from "storybook/test";
import { HistoryBars } from "./HistoryBars";

const drawnAmounts = (canvas: HTMLElement) =>
  [...canvas.querySelectorAll("[data-bar-value]")].map((v) => v.textContent);

const meta: Meta<typeof HistoryBars> = {
  title: "4. Charts/Charts/HistoryBars",
  tags: ["visual"],
  component: HistoryBars,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof HistoryBars>;

/** A year of invoices, with two months that nothing was paid in. */
export const PaidEachMonth: Story = {
  globals: { theme: "light" },
  args: {
    of: "invoices",
    id: "example-paid",
    bars: [1200, 0, 950, 1400, 600, 0, 1800, 1250, 990, 1600, 2100, 700].map((value, i) => ({
      id: `2026-${String(i + 1).padStart(2, "0")}`,
      value,
      isCurrent: i === 11,
    })),
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(drawnAmounts(canvasElement)).toEqual(["£1,200", "£700"]));
    await expect(canvasElement.querySelectorAll(".recharts-bar-rectangle")).toHaveLength(10);
  },
};

export const PaidEachMonthDark: Story = { ...PaidEachMonth, globals: { theme: "dark" } };

export const IncomeByTaxYear: Story = {
  globals: { theme: "light" },
  args: {
    of: "taxYears",
    id: "example-income",
    bars: [
      { id: "2023/24", value: 9000, isCurrent: false },
      { id: "2024/25", value: null, isCurrent: false },
      { id: "2025/26", value: 14_000, isCurrent: false },
      { id: "2026/27", value: 12_500, isCurrent: true },
    ],
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(drawnAmounts(canvasElement)).toEqual(["£9,000", "£14,000", "£12,500"]),
    );
  },
};
