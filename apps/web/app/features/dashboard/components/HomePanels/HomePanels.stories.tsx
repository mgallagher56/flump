import { newHomeChart } from "@flump/api-contract";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { EXTRA_CARD_VIEWS } from "../../homeExtraCardsTestData";
import { HomePanels } from "./HomePanels";

const meta: Meta<typeof HomePanels> = {
  title: "3. Patterns/Dashboard/HomePanels",
  component: HomePanels,
  args: {
    cards: [
      { key: "debt", hasFigures: true, figure: { figure: "£1,200", badge: null } },
      { key: "savings", hasFigures: true, figure: { figure: "£1,200", badge: null } },
    ],
    extras: { cards: EXTRA_CARD_VIEWS, hasFailed: false },
    home: {
      choices: {
        dashboardWidgets: ["debt"],
        dashboardWidgetOrder: [],
        homeCharts: null,
        homeDefaultCharts: null,
        homeLayout: null,
      },
      sections: ["debt"],
      layout: [{ key: "debt" }],
      shown: [],
      charts: [],
      extras: [],
      load: { chartData: exampleHomeCharts(), canCustomise: true },
    },
    panel: { kind: "add" },
    onAction: fn(async () => true),
    onPanel: fn(),
    returnFocusTo: () => null,
  },
};

export default meta;
type Story = StoryObj<typeof HomePanels>;

export const Adding: Story = {};

/** One chart's choices, with a preview that follows each one. */
export const ChangingAChart: Story = {
  args: { panel: { kind: "edit", chart: newHomeChart("pie", "pie"), isNew: false } },
};
