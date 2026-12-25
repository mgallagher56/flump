import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { EXTRA_CARD_VIEWS } from "../../homeExtraCardsTestData";
import { AddToHomePanel } from "./AddToHomePanel";
import type { AddableCharts } from "./AddToHomePanel";

const charts: AddableCharts = {
  load: { chartData: exampleHomeCharts(), canCustomise: true },
  onHome: ["pie", "blocks"],
  canAdd: () => true,
  isFull: false,
};

const meta: Meta<typeof AddToHomePanel> = {
  title: "3. Patterns/Dashboard/AddToHomePanel",
  component: AddToHomePanel,
  args: {
    open: true,
    cards: [
      { key: "debt", hasFigures: true, figure: { figure: "£1,200", badge: null } },
      { key: "mortgage", hasFigures: true, figure: { figure: "£1,200", badge: null } },
      { key: "savings", hasFigures: true, figure: { figure: "£1,200", badge: null } },
      { key: "pension", hasFigures: false, figure: null },
    ],
    charts,
    extras: { cards: EXTRA_CARD_VIEWS, hasFailed: false },
    layout: ["debt", "savings", "pension", "leftOver"],
    onOpenChange: fn(),
    onCard: fn(),
    onChart: fn(),
    returnFocusTo: () => null,
  },
};

export default meta;
type Story = StoryObj<typeof AddToHomePanel>;

/** Every card and chart, drawn from the person's own figures. */
export const Default: Story = {};

export const Dark: Story = { globals: { theme: "dark" } };

/** Without Flump Plus every chart is shown, and only a free one that was taken off can be added. */
export const WithoutPlus: Story = {
  args: {
    charts: {
      ...charts,
      load: { ...charts.load, canCustomise: false },
      canAdd: (type) => type === "datesAhead",
    },
  },
};

/** The added cards' figures are read when the page is first changed. */
export const CardsOnTheirWay: Story = { args: { extras: { cards: null, hasFailed: false } } };

export const CardsNotLoaded: Story = { args: { extras: { cards: null, hasFailed: true } } };
