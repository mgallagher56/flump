import { ChartFigure } from "@repo/ui";
import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor } from "storybook/test";
import { ValueBars } from "./ValueBars";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const whole = (value: number | null) => (value === null ? "" : `${value} units`);

const texts = (canvas: HTMLElement, attribute: string) =>
  [...canvas.querySelectorAll(`[${attribute}]`)].map((v) => v.textContent);

const meta: Meta<typeof ValueBars> = {
  title: "4. Charts/Charts/ValueBars",
  tags: ["visual"],
  component: ValueBars,
  parameters: { layout: "padded" },
  args: {
    id: "example-bars",
    seriesName: "Example",
    maxNamed: 6,
    amounts: { whole, fitted: (values, slot) => (slot >= 60 ? values.map(whole) : null) },
    bars: [
      { id: "a", label: "2023/24", name: "2023/24", value: 40 },
      { id: "b", label: "2024/25", note: "no figure", name: "2024/25", value: null },
      { id: "c", label: "2025/26", name: "2025/26", value: 0 },
      { id: "d", label: "2026/27", note: "not over", name: "2026/27", value: 90 },
    ],
  },
  render: (args) => (
    <ChartFigure summary="Example amounts." title="Example bars">
      <div className={css({ height: "280px" })}>
        <ValueBars {...args} />
      </div>
    </ChartFigure>
  ),
};

export default meta;
type Story = StoryObj<typeof ValueBars>;

/** A year with no figure has no amount, and a year at zero says so. */
export const NoFigure: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(texts(canvasElement, "data-bar-value")).toEqual(["40 units", "0 units", "90 units"]),
    );
    await expect(texts(canvasElement, "data-bar-name")).toEqual([
      "2023/24",
      "2024/25no figure",
      "2025/26",
      "2026/27not over",
    ]);
  },
};

export const NoFigureDark: Story = { ...NoFigure, globals: { theme: "dark" } };

/** Too narrow for every amount: only the ends are named, though the count alone would fit. */
export const NoRoomForAmounts: Story = {
  tags: ["!visual"],
  args: {
    maxNamed: 12,
    amounts: { whole, fitted: () => null },
    bars: MONTHS.map((label, i) => ({ id: label, label, name: label, value: i * 10 })),
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(texts(canvasElement, "data-bar-name")).toEqual(["Jan0 units", "Dec110 units"]),
    );
  },
};

/** Large text: amounts that no longer fit their bars go to the ends, whole and not cut off. */
export const LargeText: Story = {
  tags: ["!visual"],
  args: {
    amounts: { whole, fitted: (values, slot) => (slot >= 200 ? values.map(whole) : null) },
  },
  beforeEach: () => {
    document.documentElement.style.fontSize = "32px";
    return () => {
      document.documentElement.style.fontSize = "";
    };
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(texts(canvasElement, "data-bar-name")).toEqual([
        "2023/2440 units",
        "2026/27 not over90 units",
      ]),
    );
    const svg = canvasElement.querySelector("svg.recharts-surface")?.getBoundingClientRect();
    const amounts = [...canvasElement.querySelectorAll("[data-bar-value]")];
    await expect(
      amounts.map((a) => a.parentElement?.getBoundingClientRect().bottom ?? Infinity),
    ).toSatisfy((bottoms: Array<number>) => bottoms.every((b) => b <= (svg?.bottom ?? 0)));
  },
};
