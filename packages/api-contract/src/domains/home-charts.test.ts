import { describe, expect, it } from "vite-plus/test";
import { FEATURE_KEYS } from "./features.js";
import {
  closedHomeCharts,
  homeChartChoices,
  isPlainDefault,
  newHomeChart,
  resolveHomeCharts,
  withUnknownCharts,
} from "./home-chart-choices.js";
import {
  DefaultHomeChartList,
  HOME_CHART_TYPES,
  HomeChart,
  HomeChartList,
  MAX_HOME_CHART_LEFT_OUT,
  MAX_HOME_CHARTS,
} from "./home-charts.js";

const line = newHomeChart("line", "a");
const fails = (chart: unknown) =>
  HomeChart.safeParse(chart).error?.issues.map(({ path }) => path.join(".")) ?? [];

describe("a saved chart", () => {
  it.each(HOME_CHART_TYPES)("a new %s chart is one the API accepts", (type) => {
    expect(fails(newHomeChart(type, "a"))).toEqual([]);
  });

  it("starts from its own default data", () => {
    expect(line).toEqual({
      id: "a",
      type: "line",
      source: "accounts",
      leftOut: ["property", "mortgages"],
      months: 12,
      view: "chart",
      width: "half",
    });
    expect(newHomeChart("datesAhead", "b")).toMatchObject({ months: 18, width: "full" });
    expect(newHomeChart("pie", "c").months).toBeNull();
  });

  it("leaves a home and its mortgage out only where they would hide the rest", () => {
    const without = HOME_CHART_TYPES.filter((type) => newHomeChart(type, "a").leftOut.length > 0);
    expect(without).toEqual(["line", "ownAndOwe", "thenAndNow"]);
  });

  it("refuses what its type cannot count or cover, naming the setting", () => {
    expect(fails({ ...line, source: "budget" })).toEqual(["source"]);
    expect(fails({ ...line, months: 7 })).toEqual(["months"]);
    expect(fails({ ...line, months: null })).toEqual(["months"]);
    expect(fails({ ...line, months: 0 })).toEqual([]);
    expect(fails({ ...newHomeChart("pie", "a"), months: 12 })).toEqual(["months"]);
  });

  it("takes keys and ids to leave out, each once, and nothing that reads as a name", () => {
    const most = Array.from({ length: MAX_HOME_CHART_LEFT_OUT }, (_, i) => `id-${i}`);
    expect(fails({ ...line, leftOut: most })).toEqual([]);
    expect(fails({ ...line, leftOut: [...most, "more"] })).toEqual(["leftOut"]);
    expect(fails({ ...line, leftOut: ["mortgage", "mortgage"] })).toEqual(["leftOut"]);
    expect(fails({ ...line, leftOut: ["My savings"] })).toEqual(["leftOut.0"]);
  });

  it("refuses a setting it does not know", () => {
    expect(HomeChart.safeParse({ ...line, title: "Mine" }).success).toBe(false);
  });
});

describe("the lists", () => {
  it("holds up to the most charts, each with its own id", () => {
    const charts = Array.from({ length: MAX_HOME_CHARTS }, (_, i) => newHomeChart("bar", `${i}`));
    expect(HomeChartList.safeParse(charts).success).toBe(true);
    expect(HomeChartList.safeParse([...charts, line]).success).toBe(false);
    expect(HomeChartList.safeParse([line, line]).success).toBe(false);
  });

  it("takes only default charts, each once, in the free list", () => {
    expect(DefaultHomeChartList.safeParse(["datesAhead", "pie"]).success).toBe(true);
    expect(DefaultHomeChartList.safeParse(["pie", "pie"]).success).toBe(false);
    expect(DefaultHomeChartList.safeParse(["line"]).success).toBe(false);
  });
});

const types = (...args: Parameters<typeof resolveHomeCharts>) =>
  resolveHomeCharts(...args).map(({ type }) => type);

describe("resolveHomeCharts", () => {
  const saved = { homeCharts: [line], homeDefaultCharts: ["blocks"] };

  it("starts everyone on the default charts", () => {
    expect(types({}, false)).toEqual(["pie", "blocks", "datesAhead"]);
    expect(types({ homeCharts: null, homeDefaultCharts: null }, true)).toEqual([
      "pie",
      "blocks",
      "datesAhead",
    ]);
  });

  it("shows a person's own charts only while they may customise, and keeps the free choice apart", () => {
    expect(resolveHomeCharts(saved, true)).toEqual([line]);
    expect(types(saved, false)).toEqual(["blocks"]);
  });

  it("draws nothing for a list the person emptied", () => {
    expect(types({ homeCharts: [] }, true)).toEqual([]);
    expect(types({ homeDefaultCharts: [] }, false)).toEqual([]);
  });

  it("leaves out a chart or key from a newer version", () => {
    expect(types({ homeCharts: [{ ...line, type: "later" }, line] }, true)).toEqual(["line"]);
    expect(types({ homeDefaultCharts: ["later", "pie"] }, false)).toEqual(["pie"]);
  });
});

describe("charts from a newer version", () => {
  const later = { id: "z", type: "later", anything: 1 };
  const pie = newHomeChart("pie", "p");

  it("stay where they were when the list is changed", () => {
    expect(withUnknownCharts([line, later, pie], [pie, line])).toEqual([pie, line, later]);
    expect(withUnknownCharts([line, later], [])).toEqual([later]);
    expect(withUnknownCharts(null, [line])).toEqual([line]);
    const newest = { id: "y", type: "newest" };
    const mixed = [later, line, newest, { ...later, id: "x" }];
    expect(withUnknownCharts(mixed, [line])).toEqual(mixed);
    expect(withUnknownCharts(mixed, [pie])).toEqual([later, pie, newest, { ...later, id: "x" }]);
  });

  it("are not a way to keep a broken chart of a known kind", () => {
    expect(withUnknownCharts([{ ...line, months: 7 }, 4, null], [pie])).toEqual([pie]);
  });
});

describe("isPlainDefault", () => {
  it("is a default chart nobody has changed", () => {
    expect(isPlainDefault(newHomeChart("pie", "pie"))).toBe(true);
    expect(isPlainDefault(newHomeChart("pie", "p"))).toBe(false);
    expect(isPlainDefault({ ...newHomeChart("pie", "pie"), width: "full" })).toBe(false);
    expect(isPlainDefault(newHomeChart("line", "line"))).toBe(false);
  });
});

/** Every default has something to draw. */
const all = () => true;

describe("homeChartChoices", () => {
  const own = newHomeChart("bar", "b");

  it("without Plus: moving and taking off save the free list only", () => {
    const { move, takeOff, canAdd, isFull } = homeChartChoices({ homeCharts: [line] }, false, all);
    expect(move("pie", 1)).toEqual({ homeDefaultCharts: ["blocks", "pie", "datesAhead"] });
    expect(takeOff("blocks")).toEqual({ homeDefaultCharts: ["pie", "datesAhead"] });
    expect(HOME_CHART_TYPES.filter(canAdd)).toEqual([]);
    expect(isFull).toBe(false);
  });

  it("without Plus: a default taken off can come back, one with nothing to draw cannot", () => {
    const saved = { homeDefaultCharts: ["pie"] };
    const { canAdd, add } = homeChartChoices(saved, false, ({ type }) => type !== "datesAhead");
    expect(HOME_CHART_TYPES.filter(canAdd)).toEqual(["blocks"]);
    expect(add(newHomeChart("blocks", "blocks"))).toEqual({ homeDefaultCharts: ["pie", "blocks"] });
  });

  it("a default with nothing to draw yet stays on the list through a change", () => {
    const { charts, takeOff } = homeChartChoices({}, false, ({ type }) => type !== "datesAhead");
    expect(charts.map(({ type }) => type)).toEqual(["pie", "blocks"]);
    expect(takeOff("pie")).toEqual({ homeDefaultCharts: ["blocks", "datesAhead"] });
  });

  it("with Plus: the first chart added turns the defaults into the person's own list", () => {
    const { add, takeOff } = homeChartChoices({}, true, all);
    expect(add(own)).toEqual({
      homeCharts: [
        newHomeChart("pie", "pie"),
        newHomeChart("blocks", "blocks"),
        newHomeChart("datesAhead", "datesAhead"),
        own,
      ],
    });
    expect(takeOff("pie")).toEqual({ homeDefaultCharts: ["blocks", "datesAhead"] });
  });

  it("with their own list: a change keeps the rest, charts from a newer version included", () => {
    const later = { id: "z", type: "later" };
    const { change, move } = homeChartChoices(
      { homeCharts: [line, later, own] },
      true,
      () => false,
    );
    expect(change({ ...own, months: 6 })).toEqual({
      homeCharts: [line, later, { ...own, months: 6 }],
    });
    expect(move("b", -1)).toEqual({ homeCharts: [own, line, later] });
  });

  it("a chart taken off elsewhere meanwhile: moving it moves no other, changing it puts it back", () => {
    const { arrange, change, move } = homeChartChoices({ homeCharts: [line, own] }, true, all);
    expect(arrange([own.id, "gone"])).toEqual({ homeCharts: [own, line] });
    expect(move("gone", 1)).toEqual({ homeCharts: [line, own] });
    expect(change(newHomeChart("pie", "gone"))).toEqual({
      homeCharts: [line, own, newHomeChart("pie", "gone")],
    });
  });

  it("is full at the most the API takes, counting charts from a newer version", () => {
    const filled = Array.from({ length: MAX_HOME_CHARTS - 1 }, (_, i) =>
      newHomeChart("pie", String(i)),
    );
    expect(homeChartChoices({ homeCharts: filled }, true, all).isFull).toBe(false);
    const withLater = [...filled, { id: "z", type: "later" }];
    expect(homeChartChoices({ homeCharts: withLater }, true, all).isFull).toBe(true);
  });

  it("offers to bring the defaults back only once the person has taken them all off", () => {
    expect(homeChartChoices({ homeCharts: [] }, true, all).isEmptied).toBe(true);
    expect(homeChartChoices({ homeDefaultCharts: [] }, false, all).isEmptied).toBe(true);
    expect(homeChartChoices({}, false, () => false).isEmptied).toBe(false);
    expect(homeChartChoices({}, true, all).bringBack()).toEqual({
      homeCharts: null,
      homeDefaultCharts: null,
    });
    expect(homeChartChoices({}, false, all).bringBack()).toEqual({ homeDefaultCharts: null });
  });
});

describe("closedHomeCharts", () => {
  const features = [...FEATURE_KEYS];
  const enabledPages = ["debt", "pension", "mortgage", "invoicing"];

  it("closes none once every area is open and on", () => {
    expect(closedHomeCharts({ features, enabledPages })).toEqual([]);
  });

  it("closes a chart with its area, or with the person's own switch", () => {
    expect(closedHomeCharts({ features: ["homeCharts"], enabledPages })).toHaveLength(8);
    expect(closedHomeCharts({ features, enabledPages: ["pension"] })).toEqual([
      "debtPath",
      "homePath",
      "invoiceMonths",
    ]);
  });

  it("closes the charts of UK pay and tax to someone who lives elsewhere", () => {
    const closed = closedHomeCharts({ features, enabledPages, country: "IE" });
    expect(closed).toContain("paySplit");
    expect(closed).toContain("allowances");
    expect(closed).not.toContain("debtPath");
  });
});
