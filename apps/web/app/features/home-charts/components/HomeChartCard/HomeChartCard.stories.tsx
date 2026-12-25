import { HOME_CHART_TYPES, newHomeChart } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { chartsGrid } from "../HomeChartsSection/HomeChartsSection.styles";
import { HomeChartCard } from "./HomeChartCard";

const example = exampleHomeCharts();
const pie = newHomeChart("pie", "pie");

const meta: Meta<typeof HomeChartCard> = {
  title: "3. Patterns/Home charts/HomeChartCard",
  component: HomeChartCard,
  parameters: { layout: "padded" },
  args: {
    chart: pie,
    figures: selectHomeChart(pie, example),
    isAlone: false,
    isFirst: true,
    isLast: false,
    onChange: fn(),
    onMove: fn(),
    onTakeOff: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof HomeChartCard>;

/** Every kind of chart, with the data it starts with. */
export const EveryKind: Story = {
  render: (args) => (
    <ul className={chartsGrid()}>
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
    </ul>
  ),
};

export const EveryKindDark: Story = { ...EveryKind, globals: { theme: "dark" } };

export const EveryKindOnAPhone: Story = {
  ...EveryKind,
  globals: { viewport: { value: "mobile1", isRotated: false } },
};

const oneCard: Story["render"] = (args) => (
  <ul className={chartsGrid()}>
    <HomeChartCard {...args} />
  </ul>
);

/** The menu: change, move or take off. A first chart cannot move up. */
export const Options: Story = {
  render: oneCard,
  play: async ({ canvasElement, args }) => {
    await userEvent.click(
      within(canvasElement).getByRole("button", { name: /^Options for Housing takes 33%/ }),
    );
    await expect(await screen.findByRole("menuitem", { name: "Move up" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.click(screen.getByRole("menuitem", { name: "Take off Home" }));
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
