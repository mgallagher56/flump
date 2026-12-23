import { ChartFigure } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor } from "storybook/test";
import { YearBars } from "./YearBars";

const year = (n: number, netWorth: number, isCurrent = false) => ({
  year: n,
  month: `${n}-12`,
  netWorth,
  comparison: null,
  isCurrent,
});

const meta: Meta<typeof YearBars> = {
  title: "4. Charts/Snapshot/YearBars",
  tags: ["visual"],
  component: YearBars,
  parameters: { layout: "padded" },
  args: {
    years: [
      year(2023, -6200),
      year(2024, -900),
      year(2025, 4800),
      { ...year(2026, 7100, true), month: "2026-10" },
    ],
  },
  render: (args) => (
    <ChartFigure summary="Example net worth each year." title="Example by year">
      <YearBars {...args} />
    </ChartFigure>
  ),
};

export default meta;
type Story = StoryObj<typeof YearBars>;

export const EitherSideOfZero: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(
        [...canvasElement.querySelectorAll("[data-bar-value]")].map((v) => v.textContent),
      ).toEqual(["-£6,200", "-£900", "£4,800", "£7,100"]),
    );
    // Zero, since two of the years hang below it, and the month this year's bar stops at.
    await expect(canvasElement.querySelectorAll(".recharts-reference-line")).toHaveLength(1);
    await expect(canvasElement.textContent).toContain("to Oct");
  },
};

export const EitherSideOfZeroDark: Story = {
  ...EitherSideOfZero,
  globals: { theme: "dark" },
};

/** No year below zero: the zero line is under every bar, and lighter. */
export const AboveZero: Story = {
  tags: ["!visual"],
  args: {
    years: [year(2024, 900), year(2025, 4800), { ...year(2026, 7100, true), month: "2026-10" }],
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelectorAll(".recharts-bar-rectangle")).toHaveLength(3),
    );
    await expect(canvasElement.querySelectorAll(".recharts-reference-line")).toHaveLength(1);
  },
};

/** A long run: only the ends are named, with their amounts under them. */
export const ManyYears: Story = {
  globals: { theme: "light" },
  args: { years: Array.from({ length: 9 }, (_, i) => year(2018 + i, 41_250 * (i + 1), i === 8)) },
  play: async ({ canvasElement }) => {
    // 41,250 and 41,250 * 9 = 371,250.
    await waitFor(() =>
      expect(
        [...canvasElement.querySelectorAll("[data-bar-year]")].map((v) => v.textContent),
      ).toEqual(["2018£41,250", "2026 to Dec£371,250"]),
    );
  },
};
