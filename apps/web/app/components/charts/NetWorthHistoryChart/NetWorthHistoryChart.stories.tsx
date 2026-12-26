import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor, within } from "storybook/test";
import {
  EXAMPLE_ACCOUNTS,
  exampleDetails,
  TREND_MONTHS,
  TWO_MONTHS,
} from "~/features/snapshot/fixtures";
import { buildSnapshotHistory, toChartPoints } from "~/features/snapshot/snapshotModel";
import { NetWorthHistoryChart } from "./NetWorthHistoryChart";

const trend = buildSnapshotHistory(
  EXAMPLE_ACCOUNTS,
  exampleDetails(TREND_MONTHS),
  "2026-11",
  DEFAULT_NET_WORTH_BASIS,
);
const pair = buildSnapshotHistory(
  EXAMPLE_ACCOUNTS,
  exampleDetails(TWO_MONTHS),
  "2026-11",
  DEFAULT_NET_WORTH_BASIS,
);

/** Full amounts written on the plot ("-£155,390"), which the axis's short ones ("-£156k") are not. */
const svgAmounts = (root: HTMLElement) =>
  Array.from(root.querySelectorAll("svg text"), (text) => text.textContent ?? "").filter((text) =>
    /£\d{1,3}(,\d{3})+$/.test(text),
  );

const meta: Meta<typeof NetWorthHistoryChart> = {
  title: "4. Charts/Snapshot/NetWorthHistoryChart",
  tags: ["visual"],
  component: NetWorthHistoryChart,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof NetWorthHistoryChart>;

export const TrendWithGap: Story = {
  args: {
    points: toChartPoints(trend.series),
    recordedMonths: trend.recordedMonths,
    summary: "Net worth each month since July 2026. Filled dots mark recorded months.",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByTestId("net-worth-history-legend")).toBeNull();
    await expect(canvas.getAllByText(/Filled dots mark recorded months/)[0]).toBeDefined();
    await waitFor(() => expect(svgAmounts(canvasElement).length).toBeGreaterThan(0));
  },
};

/** As Net worth history draws it, under a headline that already gives the latest amount. */
export const WithoutEndAmount: Story = {
  tags: ["!visual"],
  args: { ...TrendWithGap.args, endAmount: false },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector(".recharts-line")).not.toBeNull());
    await expect(svgAmounts(canvasElement)).toEqual([]);
  },
};

export const TooFewMonths: Story = {
  args: {
    points: toChartPoints(pair.series),
    recordedMonths: pair.recordedMonths,
    summary: "Example net worth for the latest month.",
    notEnoughDataText:
      "You have two months of history. The chart appears after your third check-in.",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/The chart appears after your third check-in/)).toBeDefined();
    await expect(canvas.queryByTestId("net-worth-history-chart")).toBeNull();
  },
};
