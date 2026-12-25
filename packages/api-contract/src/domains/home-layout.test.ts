import { describe, expect, it } from "vite-plus/test";
import {
  accountItemKey,
  accountOfItem,
  chartItemKey,
  chartOfItem,
  homeLayoutChange,
  moveHomeItem,
  resolveHomeLayout,
} from "./home-layout-choices.js";
import type { HomeLayoutSource } from "./home-layout-choices.js";
import { HomeLayout, MAX_HOME_LAYOUT } from "./home-layout.js";

const source: HomeLayoutSource = {
  homeLayout: null,
  sections: ["budget", "savings", "debt"],
  sectionOrder: [],
  chartIds: ["pie", "blocks"],
  keptChartIds: [],
};
const keys = (changes: Partial<HomeLayoutSource> = {}) =>
  resolveHomeLayout({ ...source, ...changes }).map(({ key }) => key);
const mix = (...items: Array<string>) => items.map((key) => ({ key }));

describe("HomeLayout", () => {
  it("holds cards, accounts and charts, each once, and nothing that is not a key", () => {
    const id = "0b7e4c0e-52f3-4a4e-9c0a-0a4b2f6d7c11";
    const good = [
      { key: "savings", width: "full" },
      { key: accountItemKey(id) },
      { key: chartItemKey(id) },
    ];
    expect(HomeLayout.parse(good)).toEqual(good);
    const tooMany = Array.from({ length: MAX_HOME_LAYOUT + 1 }, (_, i) => ({ key: `chart:${i}` }));
    for (const bad of [
      mix("savings", "savings"),
      mix("My holiday fund"),
      mix("later:one"),
      mix("account:"),
      [{ key: "savings", width: "huge" }],
      [{ key: "savings", name: "Holiday" }],
      tooMany,
    ]) {
      expect(HomeLayout.safeParse(bad).success).toBe(false);
    }
  });

  it("reads which chart or account an item is for", () => {
    expect(chartOfItem("chart:pie")).toBe("pie");
    expect(accountOfItem("account:a1")).toBe("a1");
    expect([chartOfItem("savings"), accountOfItem("chart:pie")]).toEqual([null, null]);
  });
});

describe("resolveHomeLayout", () => {
  it("starts as the sections and then the charts, each in their own order", () => {
    expect(keys()).toEqual(["debt", "savings", "budget", "chart:pie", "chart:blocks"]);
    expect(keys({ sectionOrder: ["budget"], chartIds: [] })).toEqual(["budget", "debt", "savings"]);
  });

  it("keeps a saved mix and a card's width", () => {
    const homeLayout = [
      { key: "chart:pie" },
      { key: "income", width: "full" as const },
      ...mix("debt", "chart:blocks", "savings", "budget"),
    ];
    expect(resolveHomeLayout({ ...source, homeLayout })).toEqual(homeLayout);
  });

  it("follows a section or chart moved, hidden or added in the older lists", () => {
    const homeLayout = mix("debt", "chart:pie", "income", "savings", "chart:blocks", "budget");
    expect(keys({ homeLayout, sectionOrder: ["budget", "savings", "debt"] })).toEqual([
      "budget",
      "chart:pie",
      "income",
      "savings",
      "chart:blocks",
      "debt",
    ]);
    expect(keys({ homeLayout, chartIds: ["blocks", "pie"] })[1]).toBe("chart:blocks");
    expect(keys({ homeLayout, sections: ["budget", "tax"], chartIds: ["pie", "new"] })).toEqual([
      "chart:pie",
      "income",
      "budget",
      "tax",
      "chart:new",
    ]);
  });

  it("keeps the place of a chart that cannot be drawn now, until it is taken off", () => {
    const homeLayout = mix("chart:later", "debt", "chart:gone", "savings", "budget");
    expect(keys({ homeLayout, chartIds: ["pie"], keptChartIds: ["later"] })).toEqual([
      "chart:later",
      "debt",
      "savings",
      "budget",
      "chart:pie",
    ]);
  });

  it("leaves out what is broken or repeated, and a section key with no card", () => {
    const homeLayout = [{ key: 4 }, ...mix("income", "income"), null, { key: "debt", size: 2 }];
    expect(keys({ homeLayout, sections: ["retirement", "debt"], chartIds: [] })).toEqual([
      "income",
      "debt",
    ]);
  });
});

describe("moveHomeItem", () => {
  const items = mix("debt", "tax", "chart:pie", "income");
  const shown = ["debt", "chart:pie", "income"];
  const moved = (key: string, to: number) =>
    moveHomeItem(items, shown, key, to).map((item) => item.key);

  it("moves an item among those shown, and one with nothing to draw keeps its place", () => {
    expect(moved("income", 0)).toEqual(["income", "tax", "debt", "chart:pie"]);
    expect(moved("debt", 1)).toEqual(["chart:pie", "tax", "debt", "income"]);
    expect(moved("debt", 9)).toEqual(["chart:pie", "tax", "income", "debt"]);
    expect(moved("income", -1)[0]).toBe("income");
    expect(moved("tax", 0)).toEqual(items.map(({ key }) => key));
  });
});

const next = (...items: Array<string>) => homeLayoutChange(source, mix(...items));

describe("homeLayoutChange", () => {
  it("saves only the mix when the sections kept their order", () => {
    const items = ["income", "debt", "chart:pie", "savings", "budget"];
    expect(next(...items)).toEqual({ homeLayout: mix(...items) });
  });

  it("saves the sections' own order with it, hidden ones keeping their place", () => {
    expect(next("budget", "debt", "savings").dashboardWidgetOrder).toEqual([
      "budget",
      "mortgage",
      "debt",
      "pension",
      "tax",
      "savings",
    ]);
    const back = homeLayoutChange(
      { ...source, sectionOrder: ["budget", "mortgage", "debt", "pension", "tax", "savings"] },
      mix("debt", "savings", "budget"),
    );
    expect(back.dashboardWidgetOrder).toEqual([]);
  });

  it("saves which sections show when one is added or taken off, and keeps other saved keys", () => {
    const sections = ["accounts", "retirement", "debt", "savings"];
    const change = homeLayoutChange({ sections, sectionOrder: [] }, mix("debt", "tax"));
    expect(change.dashboardWidgets).toEqual(["accounts", "retirement", "debt", "tax"]);
  });

  it("reads back as it was saved, whatever the older lists held", () => {
    const wanted = ["tax", "chart:blocks", "income", "budget", "chart:pie", "debt"];
    const change = next(...wanted);
    expect(
      keys({
        homeLayout: change.homeLayout,
        sections: change.dashboardWidgets ?? source.sections,
        sectionOrder: change.dashboardWidgetOrder ?? source.sectionOrder ?? null,
        chartIds: ["blocks", "pie"],
      }),
    ).toEqual(wanted);
  });
});
