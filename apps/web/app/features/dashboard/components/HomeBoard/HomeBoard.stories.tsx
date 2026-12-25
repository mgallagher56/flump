import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, waitFor, within } from "storybook/test";
import type { DashboardWidgetKey } from "~/utils/pageConfig";
import { homeBoardParts } from "../../homeBoardParts";
import { EXTRA_CARD_VIEWS } from "../../homeExtraCardsTestData";
import { SECTION_COLOURS } from "../../sectionColours";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";
import { HomeBoard } from "./HomeBoard";
import type { HomeBoardCard } from "./HomeBoard";

const card = (key: DashboardWidgetKey, title: string, figure: string): HomeBoardCard => ({
  key,
  showsEstimate: false,
  card: (
    <WidgetCard
      figure={figure}
      icon={WIDGET_ICONS[key]}
      colour={SECTION_COLOURS[key]}
      id={key}
      label="Total today"
      line="From your saved accounts."
      link={{ to: `/app/${key}`, label: `Open ${title.toLowerCase()}` }}
      title={title}
    />
  ),
});

const cards = [
  card("debt", "Cards and loans", "£6,200"),
  card("savings", "Savings", "£12,000"),
  card("pension", "Pension", "£48,300"),
];

const meta: Meta<typeof HomeBoard> = {
  title: "3. Patterns/Dashboard/HomeBoard",
  component: HomeBoard,
  parameters: { layout: "padded" },
  args: {
    accountsOpen: true,
    basis: "",
    cards,
    extraCards: EXTRA_CARD_VIEWS,
    charts: {
      places: [
        { id: "pie", width: "half", isShown: true },
        { id: "blocks", width: "half", isShown: true },
        { id: "datesAhead", width: "full", isShown: true },
      ],
    },
    children: null,
    isArranging: false,
    onArranging: fn(),
    onSave: null,
    parts: homeBoardParts,
    saved: {
      dashboardWidgets: ["debt", "savings", "pension"],
      dashboardWidgetOrder: [],
      homeCharts: null,
      homeDefaultCharts: null,
      homeLayout: [
        "billsAhead",
        "debt",
        "chart:pie",
        "savings",
        "account:easy",
        "pension",
        "goals",
        "chart:blocks",
      ].map((key) => ({
        key,
      })),
    },
  },
  // The charts' figures come from the example household in place of the app's own route.
  beforeEach: () => {
    const real = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) =>
      input === "/app/home-charts"
        ? Response.json({ chartData: exampleHomeCharts(), canCustomise: true })
        : input === "/app/home-cards"
          ? Response.json({ cards: EXTRA_CARD_VIEWS })
          : real(input, init);
    return () => {
      globalThis.fetch = real;
    };
  },
};

export default meta;
type Story = StoryObj<typeof HomeBoard>;

/** Cards and charts in one section, in the person's own order. */
export const Mixed: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(within(canvasElement).getAllByRole("figure").length).toBeGreaterThan(2),
    );
  },
};

export const MixedDark: Story = { ...Mixed, globals: { theme: "dark" } };

/** Being changed: each one has a handle, a width and a way off, and nothing in it can be pressed. */
export const Changing: Story = {
  args: { isArranging: true },
  play: async ({ canvasElement }) => {
    const [handle] = await within(canvasElement).findAllByRole("button", { name: "Move Pie" });
    await expect(handle).toBeVisible();
  },
};

/** Every card taken off, and no charts. */
export const Empty: Story = {
  args: {
    charts: null,
    saved: {
      dashboardWidgets: [],
      dashboardWidgetOrder: [],
      homeCharts: null,
      homeDefaultCharts: null,
      homeLayout: null,
    },
  },
};
