import { HOME_CHART_TYPES, newHomeChart } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { HomeChartCard } from "./HomeChartCard";

const example = exampleHomeCharts();
const grid = css({
  display: "grid",
  gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" },
  gap: "5",
});
const pie = newHomeChart("pie", "pie");

const meta: Meta<typeof HomeChartCard> = {
  title: "3. Patterns/Home charts/HomeChartCard",
  component: HomeChartCard,
  parameters: { layout: "padded" },
  args: {
    chart: pie,
    figures: selectHomeChart(pie, example),
    onChange: fn(),
    onTakeOff: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof HomeChartCard>;

/** Every kind of chart, with the data it starts with. */
export const EveryKind: Story = {
  render: (args) => (
    <div className={grid}>
      {HOME_CHART_TYPES.map((type) => {
        const chart = newHomeChart(type, type);
        return (
          <HomeChartCard
            {...args}
            chart={chart}
            figures={selectHomeChart(chart, example)}
            key={type}
          />
        );
      })}
    </div>
  ),
};

export const EveryKindDark: Story = { ...EveryKind, globals: { theme: "dark" } };

export const EveryKindOnAPhone: Story = {
  ...EveryKind,
  globals: { viewport: { value: "mobile1", isRotated: false } },
};

const oneCard: Story["render"] = (args) => (
  <div className={grid}>
    <HomeChartCard {...args} />
  </div>
);

/** The menu: change it or take it off. */
export const Options: Story = {
  render: oneCard,
  play: async ({ canvasElement, args }) => {
    await userEvent.click(
      within(canvasElement).getByRole("button", { name: /^Options for Housing takes 33%/ }),
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: "Take off Home" }));
    await expect(args.onTakeOff).toHaveBeenCalledOnce();
  },
};

/** One of the person's own charts, waiting for its first figures. */
export const NothingToDraw: Story = {
  render: oneCard,
  args: {
    chart: newHomeChart("goalMarks", "goals"),
    figures: selectHomeChart(newHomeChart("goalMarks", "goals"), exampleHomeCharts({ goals: [] })),
  },
};

export const AsATable: Story = {
  render: oneCard,
  args: { chart: { ...pie, view: "table" } },
};
