import {
  chartItemKey,
  homeChartChoices,
  newHomeChart,
  resolveHomeCharts,
  resolveHomeLayout,
  savedChartIds,
} from "@flump/api-contract";
import type { HomeLayoutItem } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { homeActionResult, homeItemName } from "./homeActions.js";
import type { HomeAction, HomeChoicesChange, HomeNow } from "./homeActions.js";

interface Saved {
  dashboardWidgets: Array<string>;
  dashboardWidgetOrder: Array<string>;
  homeCharts: Array<unknown> | null;
  homeDefaultCharts: Array<string> | null;
  homeLayout: Array<HomeLayoutItem> | null;
}

const nothingSaved: Saved = {
  dashboardWidgets: ["debt", "savings"],
  dashboardWidgetOrder: [],
  homeCharts: null,
  homeDefaultCharts: null,
  homeLayout: null,
};

/** Home with these choices saved, for someone with Flump Plus. `empty` has nothing to draw. */
const homeWith = (saved: Partial<Saved> = {}, empty?: string): HomeNow => {
  const choices = { ...nothingSaved, ...saved };
  const charts = resolveHomeCharts(choices, true).map((chart) => ({ id: chart.id, chart }));
  const layout = resolveHomeLayout({
    homeLayout: choices.homeLayout,
    sections: choices.dashboardWidgets,
    sectionOrder: choices.dashboardWidgetOrder,
    chartIds: charts.map(({ id }) => id),
    keptChartIds: savedChartIds(choices),
  });
  return {
    sections: choices.dashboardWidgets,
    sectionOrder: choices.dashboardWidgetOrder,
    layout,
    shown: layout.map(({ key }) => key).filter((key) => key !== `chart:${empty}`),
    charts,
    extras: [],
    chartChoices: homeChartChoices(choices, true, ({ type }) => type !== empty),
  };
};

const keysOf = (change: HomeChoicesChange) => change.homeLayout?.map(({ key }) => key);

describe("homeActionResult", () => {
  it("moves a chart between cards, and the order of the older lists stays as it was", () => {
    const { change, said } = homeActionResult(homeWith(), {
      type: "move",
      key: "chart:pie",
      to: 1,
    });
    expect(change).toEqual({
      homeLayout: ["debt", "chart:pie", "savings", "chart:blocks", "chart:datesAhead"].map(
        (key) => ({ key }),
      ),
    });
    expect(said).toBe("Pie is now 2 of 5.");
  });

  it("follows a changed order of cards and charts in their older lists, for older phones", () => {
    const cards = homeActionResult(homeWith(), { type: "move", key: "savings", to: 0 }).change;
    expect(cards.dashboardWidgetOrder?.slice(0, 3)).toEqual(["savings", "mortgage", "debt"]);
    const charts = homeActionResult(homeWith(), { type: "move", key: "chart:pie", to: 4 }).change;
    expect(charts.homeDefaultCharts).toEqual(["blocks", "datesAhead", "pie"]);
    expect(charts.dashboardWidgetOrder).toBeUndefined();
  });

  it("widens a card in the mix, and a chart with the rest of its choices", () => {
    const card = homeActionResult(homeWith(), { type: "widen", key: "debt", isWide: true });
    expect(card.change.homeLayout?.[0]).toEqual({ key: "debt", width: "full" });
    expect(card.said).toBe("Cards and loans is wider.");
    const chart = homeActionResult(homeWith(), { type: "widen", key: "chart:pie", isWide: true });
    expect(chart.change.homeCharts?.[0]).toEqual({ ...newHomeChart("pie", "pie"), width: "full" });
    expect(chart.change.homeLayout).toBeUndefined();
  });

  it("takes a card or a chart off both the mix and its own list", () => {
    const card = homeActionResult(homeWith(), { type: "takeOff", key: "debt" }).change;
    expect(keysOf(card)).not.toContain("debt");
    expect(card.dashboardWidgets).toEqual(["savings"]);
    const chart = homeActionResult(homeWith(), { type: "takeOff", key: "chart:blocks" }).change;
    expect(keysOf(chart)).not.toContain("chart:blocks");
    expect(chart.homeDefaultCharts).toEqual(["pie", "datesAhead"]);
  });

  it.each([
    { type: "move", key: "chart:datesAhead", to: 0 } as const,
    { type: "takeOff", key: "chart:datesAhead" } as const,
  ])("leaves every other card where it was while a chart has nothing to draw: $type", (action) => {
    const homeLayout = ["chart:pie", "debt", "savings", "chart:blocks", "chart:datesAhead"].map(
      (key) => ({ key }),
    );
    const { change } = homeActionResult(homeWith({ homeLayout }, "pie"), action);
    const next = homeWith({ homeLayout, ...change }, "pie").shown;
    const others = ["debt", "savings", "chart:blocks"];
    expect(next).toEqual(action.type === "move" ? ["chart:datesAhead", ...others] : others);
  });

  it("adds at the end, and leaves a chart that is only changed in its place", () => {
    const card = homeActionResult(homeWith(), { type: "addCard", key: "tax" }).change;
    expect(keysOf(card)?.at(-1)).toBe("tax");
    expect(card.dashboardWidgets).toEqual(["debt", "savings", "tax"]);
    const line = newHomeChart("line", "mine");
    const added = homeActionResult(homeWith(), { type: "saveChart", chart: line });
    expect(keysOf(added.change)?.at(-1)).toBe(chartItemKey("mine"));
    expect(added.change.homeCharts).toHaveLength(4);
    expect(added.said).toBe("Line is on Home.");
    const home = homeWith({ homeCharts: [line] });
    const changed = homeActionResult(home, {
      type: "saveChart",
      chart: { ...line, months: 6 },
    }).change;
    expect(changed).toEqual({ homeCharts: [{ ...line, months: 6 }] });
  });

  it("keeps an added card in the mix alone, as older apps have no list for it", () => {
    const added = homeActionResult(homeWith(), { type: "addCard", key: "taxPot" });
    expect(keysOf(added.change)?.at(-1)).toBe("taxPot");
    expect(added.change.dashboardWidgets).toBeUndefined();
    expect(added.said).toBe("Tax pot is on Home.");
    const home = homeWith({ homeLayout: [{ key: "taxPot" }, { key: "debt" }] });
    const off = homeActionResult(home, { type: "takeOff", key: "taxPot" }).change;
    expect(keysOf(off)).not.toContain("taxPot");
    expect(off.dashboardWidgets).toBeUndefined();
  });

  it("names an account's card after the account", () => {
    const names = { charts: [], extras: [{ item: "account:a", title: "Easy access" }] };
    expect(homeItemName("account:a", names)).toBe("Easy access");
    expect(homeItemName("account:gone", names)).toBe("One account");
  });

  it("puts the cards first in their default order, then the charts, each as wide as it was", () => {
    const home = homeWith({
      dashboardWidgetOrder: ["savings", "debt"],
      homeLayout: [{ key: "chart:pie" }, { key: "savings", width: "full" }, { key: "debt" }],
    });
    const { change } = homeActionResult(home, { type: "resetOrder" });
    expect(change.dashboardWidgetOrder).toEqual([]);
    expect(change.homeLayout).toEqual([
      { key: "debt" },
      { key: "savings", width: "full" },
      { key: "chart:pie" },
      { key: "chart:blocks" },
      { key: "chart:datesAhead" },
    ]);
  });
});
