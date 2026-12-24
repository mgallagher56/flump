import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import type { HomeCardLineView } from "../../homeCardLines";
import { HomeLineGraph } from "./HomeLineGraph";

const line: HomeCardLineView = {
  summary:
    "Savings and investments from £9,800 in June 2026 to £12,000 now. Estimate: £15,000 in December 2027.",
  estimate: "£15,000 in Dec 2027",
  notes: [],
  colour: "sage",
  ticks: [0, 33, 100],
  labels: [
    { text: "£9.8k", row: "amount", x: 0, hideBelow: "5.25rem" },
    { text: "£15k", row: "amount", x: 100, hideBelow: "3.5rem" },
    { text: "Jun 2026", row: "month", x: 0, hideBelow: "7.6rem" },
    { text: "Now", row: "month", x: 33, hideBelow: "18.5rem" },
    { text: "Dec 2027", row: "month", x: 100, hideBelow: "3.5rem" },
  ],
  recorded: [
    [0, 100],
    [11, 87],
    [22, 71],
    [33, 58],
  ],
  ahead: [
    [33, 58],
    [100, 0],
  ],
  checkedIn: true,
};

const meta: Meta<typeof HomeLineGraph> = {
  title: "3. Patterns/Dashboard/HomeLineGraph",
  component: HomeLineGraph,
  parameters: { layout: "padded" },
  args: { id: "home-line-graph", line },
};

export default meta;
type Story = StoryObj<typeof HomeLineGraph>;

export const RecordedAndEstimate: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getAllByRole("img", { name: line.summary })[0],
    ).toBeVisible();
    await expect(canvasElement.querySelector('[data-now="recorded"]')).toBeVisible();
  },
};

export const BeforeThisMonthsCheckIn: Story = {
  args: { line: { ...line, checkedIn: false } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-now="open"]')).toBeVisible();
  },
};

export const EveryColour: Story = {
  render: () => (
    <>
      {(["teal", "sage", "apricot", "sky"] as const).map((colour) => (
        <HomeLineGraph id={`home-line-graph-${colour}`} key={colour} line={{ ...line, colour }} />
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const colours = Array.from(canvasElement.querySelectorAll("[data-testid^='home-line-graph-']"));
    await expect(new Set(colours.map((el) => getComputedStyle(el).color)).size).toBeGreaterThan(3);
  },
};
