import { selectNetWorthTrend } from "@flump/finance-engine";
import type { NetWorthTrend } from "@flump/finance-engine";
import { HeroFigure } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { NetWorthTrendBars } from "./NetWorthTrendBars";

const rec = (month: string, netWorth: number) => ({ month, netWorth, allCarried: false });
const carried = (month: string, netWorth: number) => ({ month, netWorth, allCarried: true });

const trendOf = (
  points: Parameters<typeof selectNetWorthTrend>[0],
  options: Parameters<typeof selectNetWorthTrend>[1] = {},
): NetWorthTrend => {
  const trend = selectNetWorthTrend(points, options);
  if (!trend) {
    throw new Error("story fixture must draw");
  }
  return trend;
};

/** Five prototype reference states + zero-line states. */
const REAL = trendOf([
  rec("2026-05", 606_030),
  rec("2026-06", 611_800),
  rec("2026-07", 617_900),
  rec("2026-08", 623_500),
  rec("2026-09", 629_400),
  rec("2026-10", 635_755),
  rec("2026-11", 641_700),
]);

const ONE = trendOf([rec("2026-11", 641_700)]);

const GAPS = trendOf([
  rec("2026-05", 606_030),
  carried("2026-06", 606_030),
  carried("2026-07", 606_030),
  rec("2026-08", 623_500),
  carried("2026-09", 623_500),
  rec("2026-10", 635_755),
  rec("2026-11", 641_700),
]);

const FLAT = trendOf([
  rec("2026-05", 42_100),
  rec("2026-06", 42_150),
  rec("2026-07", 42_120),
  rec("2026-08", 42_160),
  rec("2026-09", 42_140),
  rec("2026-10", 42_130),
  rec("2026-11", 42_150),
]);

const DIP = trendOf([
  rec("2026-05", 42_100),
  rec("2026-06", 43_600),
  rec("2026-07", 44_900),
  rec("2026-08", 41_200),
  rec("2026-09", 39_800),
  rec("2026-10", 42_300),
  rec("2026-11", 44_100),
]);

const MIXED = trendOf([
  rec("2026-07", -2400),
  rec("2026-08", -900),
  rec("2026-09", 600),
  rec("2026-10", 1800),
  rec("2026-11", 1200),
]);

const NEGATIVE = trendOf([
  rec("2026-08", -18_200),
  rec("2026-09", -17_100),
  rec("2026-10", -16_300),
  rec("2026-11", -15_800),
]);

const WITH_TODAY = trendOf(
  [
    rec("2026-06", 611_800),
    rec("2026-07", 617_900),
    rec("2026-08", 623_500),
    rec("2026-09", 629_400),
    rec("2026-10", 635_755),
    rec("2026-11", 641_700),
  ],
  { now: { month: "2026-12", netWorth: 641_700 } },
);

const meta: Meta<typeof NetWorthTrendBars> = {
  title: "3. Patterns/Dashboard/NetWorthTrendBars",
  component: NetWorthTrendBars,
  parameters: { layout: "padded" },
  args: { trend: REAL },
  render: (args) => (
    <HeroFigure
      aside={<NetWorthTrendBars {...args} />}
      label="Net worth"
      value={args.trend.bars.at(-1)?.netWorth ?? 0}
    />
  ),
};

export default meta;
type Story = StoryObj<typeof NetWorthTrendBars>;

const barsIn = (canvasElement: HTMLElement) => [
  ...(canvasElement
    .querySelector("svg[aria-hidden='true']")
    ?.querySelectorAll("rect[data-month]") ?? []),
];

const hitArea = (canvasElement: HTMLElement, month: string): Element => {
  const found = canvasElement.querySelector(`rect[data-hit='${month}']`);
  if (!found) {
    throw new Error(`no hit area for ${month}`);
  }
  return found;
};

export const Real: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bars = barsIn(canvasElement);
    await expect(bars).toHaveLength(7);
    await expect(bars.filter((b) => b.getAttribute("opacity") === "1")).toHaveLength(1);
    await expect(canvas.getAllByText("November 2026, the latest: £641,700")[0]).toBeInTheDocument();
    // Beside the figure on a wide card.
    const plot = canvasElement.querySelector("svg[aria-hidden='true']");
    const figure = canvas.getAllByText("£641,700")[0];
    await expect(plot.getBoundingClientRect().top).toBeLessThan(
      figure.getBoundingClientRect().bottom,
    );
  },
};

export const OneMonth: Story = {
  args: { trend: ONE },
  play: async ({ canvasElement }) => {
    const bars = barsIn(canvasElement);
    await expect(bars).toHaveLength(1);
    await expect(bars[0]?.getAttribute("x")).toBe("247");
    await expect(bars[0]?.getAttribute("height")).toBe("49.2");
  },
};

export const Gaps: Story = {
  args: { trend: GAPS },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(barsIn(canvasElement)).toHaveLength(4);
    await expect(
      canvasElement.querySelector("svg[aria-hidden='true']")?.querySelectorAll("[data-gap-dot]") ??
        [],
    ).toHaveLength(3);
    await expect(
      canvas.getAllByText("No check-ins from June 2026 to July 2026")[0],
    ).toBeInTheDocument();
  },
};

export const Flat: Story = {
  args: { trend: FLAT },
  play: async ({ canvasElement }) => {
    const heights = new Set(barsIn(canvasElement).map((b) => b.getAttribute("height")));
    await expect([...heights]).toEqual(["49.2"]);
  },
};

export const Dip: Story = {
  args: { trend: DIP },
  play: async ({ canvasElement }) => {
    const bars = barsIn(canvasElement);
    await expect(bars).toHaveLength(7);
    await expect(Number(bars[4]?.getAttribute("height"))).toBeLessThan(
      Number(bars[2]?.getAttribute("height")),
    );
  },
};

export const WithTodayBar: Story = {
  args: { trend: WITH_TODAY },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bars = barsIn(canvasElement);
    await expect(bars).toHaveLength(7);
    await expect(bars[5]?.getAttribute("height")).toBe(bars[6]?.getAttribute("height"));
    await expect(canvas.getAllByText("Today: £641,700")[0]).toBeInTheDocument();
  },
};

export const NegativeAndPositive: Story = {
  args: { trend: MIXED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Zero sits 1,800 / 4,200 = 42.86% down -> TOP 10 + 0.4286 * 82 = 45.15.
    const zero = canvasElement.querySelector("[data-zero-line]");
    await expect(zero?.getAttribute("y1")).toBe("45.15");
    await expect(canvas.getAllByText("July 2026: minus £2,400")[0]).toBeInTheDocument();
  },
};

export const AllNegative: Story = {
  args: { trend: NEGATIVE },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-zero-line]")?.getAttribute("y1")).toBe("10");
    await expect(barsIn(canvasElement).map((b) => b.getAttribute("y"))).toEqual([
      "10",
      "10",
      "10",
      "10",
    ]);
  },
};

export const Phone: Story = {
  parameters: { viewport: { defaultViewport: "mobile2" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const plot = canvasElement.querySelector("svg[aria-hidden='true']") as SVGElement;
    const figure = canvas.getAllByText("£641,700")[0];
    await expect(plot.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      figure.getBoundingClientRect().bottom,
    );
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

export const ForcedColours: Story = {
  args: { trend: REAL },
  parameters: { chromatic: { forcedColors: "active" } },
  play: async ({ canvasElement }) => {
    const plot = canvasElement.querySelector("svg[aria-hidden='true']");
    await expect(plot.getAttribute("class")).toContain("forced-color-adjust_none");
    for (const bar of barsIn(canvasElement)) {
      await expect(bar.getAttribute("class")).toContain("highContrast:c_CanvasText");
    }
  },
};

/** Pointing at an earlier bar lifts it to full ink and names its month and figure (C8). */
export const PointToRead: Story = {
  args: { trend: REAL },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.hover(hitArea(canvasElement, "2026-08"));
    await expect(canvas.getByTestId("net-worth-trend-readout")).toHaveTextContent(
      "August 2026: £623,500",
    );
    await expect(
      canvasElement.querySelector("rect[data-month='2026-08']")?.getAttribute("opacity"),
    ).toBe("1");
  },
};

/** One Tab stop; the arrow keys step through the months with a ring on the focused bar (C8, A3). */
export const KeyboardSteps: Story = {
  args: { trend: REAL },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    await expect(canvas.getByTestId("net-worth-trend-readout")).toHaveTextContent(
      "September 2026: £629,400",
    );
    await expect(canvasElement.querySelectorAll("[data-focus-ring]")).toHaveLength(1);
  },
};

/** On a phone the bars sit under the figure and the readout sits under the bars. */
export const PhoneTapToRead: Story = {
  args: { trend: REAL },
  parameters: { viewport: { defaultViewport: "mobile2" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(hitArea(canvasElement, "2026-06"));
    const readout = canvas.getByTestId("net-worth-trend-readout");
    await expect(readout).toHaveTextContent("June 2026: £611,800");
    const plot = canvas.getByTestId("net-worth-trend-plot");
    await expect(readout.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      plot.getBoundingClientRect().bottom - 1,
    );
  },
};
