import { homeChartWords } from "@flump/copy/homeCharts";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartChoice, HomeChartData } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { describe, expect, it } from "vite-plus/test";
import { holdsLabels, labelBox, textWidth } from "./scene";
import { homeChartPartTone, homeChartScene, sceneHitAt } from "./shapes";
import type { SceneMark, SceneRoom } from "./shapes";

const NO_HOME = ["property", "mortgages"];
/** Each kind of chart with its default data (`newHomeChart` in @flump/api-contract). */
const CHOICES = {
  pie: { source: "budget", leftOut: [], months: null },
  line: { source: "accounts", leftOut: NO_HOME, months: 12 },
  bar: { source: "pay", leftOut: [], months: 12 },
  steps: { source: "netWorth", leftOut: [], months: 12 },
  ownAndOwe: { source: "accounts", leftOut: NO_HOME, months: 12 },
  blocks: { source: "accounts", leftOut: [], months: null },
  goalMarks: { source: "goals", leftOut: [], months: null },
  thenAndNow: { source: "accounts", leftOut: NO_HOME, months: 12 },
  inAndOut: { source: "budget", leftOut: [], months: 12 },
  datesAhead: { source: "dates", leftOut: [], months: 18 },
  daysWorked: { source: "hours", leftOut: [], months: 3 },
  taxSteps: { source: "thisYear", leftOut: [], months: null },
  paySplit: { source: "pay", leftOut: [], months: null },
  billMonths: { source: "budget", leftOut: [], months: null },
  debtPath: { source: "debts", leftOut: [], months: null },
  retirementIncome: { source: "retirement", leftOut: [], months: null },
  pensionPath: { source: "retirement", leftOut: [], months: null },
  homePath: { source: "mortgage", leftOut: [], months: null },
  allowances: { source: "allowances", leftOut: [], months: null },
  invoiceMonths: { source: "invoices", leftOut: [], months: 6 },
} satisfies Record<string, Required<HomeChartChoice>>;
type ChartType = keyof typeof CHOICES;
const TYPES = Object.keys(CHOICES).filter((key): key is ChartType => key in CHOICES);
const chartOf = (type: ChartType) => ({ type, ...CHOICES[type] });

const example = exampleHomeCharts();
const WIDE: SceneRoom = { width: 534, textScale: 1 };
const ROOMS: ReadonlyArray<SceneRoom> = [
  WIDE,
  { width: 1126, textScale: 1 },
  { width: 280, textScale: 1 },
  { width: 326, textScale: 1.6 },
  { width: 326, textScale: 2 },
  { width: 286, textScale: 2 },
  { width: 246, textScale: 2 },
  { width: 316, textScale: 3.1 },
  { width: 246, textScale: 3.1 },
];

const sceneOf = (type: ChartType, room: SceneRoom = WIDE, data: HomeChartData = example) => {
  const scene = homeChartScene(selectHomeChart(chartOf(type), data), room);
  if (!scene) {
    throw new Error(`${type} drew nothing`);
  }
  return scene;
};

type Text = Extract<SceneMark, { shape: "text" }>;
const texts = (marks: ReadonlyArray<SceneMark>): Array<Text> =>
  marks.filter((mark) => mark.shape === "text");

const said = (type: ChartType, room: SceneRoom) =>
  texts(sceneOf(type, room).marks).map(({ text }) => text);

const cases = TYPES.flatMap((type) => ROOMS.map((room) => ({ type, ...room })));

describe("homeChartScene", () => {
  it.each(cases)("keeps $type inside $width px at $textScale times text", ({ type, ...room }) => {
    const { marks, width, height } = sceneOf(type, room);
    expect(width).toBeLessThanOrEqual(room.width);
    for (const box of texts(marks).map(labelBox)) {
      expect(box.left, box.text).toBeGreaterThanOrEqual(-1);
      expect(box.right, box.text).toBeLessThanOrEqual(width + 1);
      expect(box.top, box.text).toBeGreaterThanOrEqual(-1);
      expect(box.bottom, box.text).toBeLessThanOrEqual(height + 1);
    }
  });

  it.each(cases)(
    "overlaps no text in $type at $width px, $textScale times",
    ({ type, ...room }) => {
      const boxes = texts(sceneOf(type, room).marks).map(labelBox);
      boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1)) {
          const apart =
            a.right <= b.left + 1 ||
            b.right <= a.left + 1 ||
            a.bottom <= b.top + 1 ||
            b.bottom <= a.top + 1;
          expect(apart, `"${a.text}" and "${b.text}"`).toBe(true);
        }
      });
    },
  );

  it.each(TYPES)("points only at rows the %s table has", (type) => {
    const chart = chartOf(type);
    const rows = homeChartWords(chart, selectHomeChart(chart, example))?.table.rows.length ?? 0;
    const { hits } = sceneOf(type, { width: 1126, textScale: 1 });
    expect(hits.length).toBeGreaterThan(0);
    expect(Math.max(...hits.map(({ row }) => row))).toBeLessThan(rows);
  });

  it("draws nothing for a chart with no figures", () => {
    const empty = exampleHomeCharts({ goals: [] });
    expect(homeChartScene(selectHomeChart(chartOf("goalMarks"), empty), WIDE)).toBeNull();
  });

  it("dots only the months ahead (UX C5)", () => {
    const dotted = TYPES.filter((type) =>
      sceneOf(type).marks.some((mark) => "dotted" in mark && mark.dotted),
    );
    expect(dotted).toEqual(["inAndOut", "debtPath", "pensionPath", "homePath"]);
  });

  it("writes the last amount over its own bar when there are few of them", () => {
    const [change] = example.payHistory ?? [];
    const { marks } = sceneOf("bar", WIDE, {
      ...example,
      payHistory: change ? [{ ...change, startMonth: "2026-10", current: true }] : [],
    });
    const bar = marks.find((mark) => mark.shape === "path");
    const amount = texts(marks).at(-1);
    expect(bar).toBeDefined();
    // Three bars share the width, so the last one starts two thirds of the way along.
    expect(amount?.x).toBeGreaterThan(WIDE.width * 0.67);
    expect(amount?.x).toBeLessThan(WIDE.width * 0.95);
  });

  it("lists the dates where they cannot sit along a line", () => {
    expect(sceneOf("datesAhead", { width: 326, textScale: 1 })).toMatchObject({ height: 0 });
    expect(sceneOf("datesAhead", { width: 1126, textScale: 1 }).rows).toEqual([]);
  });
});

const shares = (room: { width: number; textScale: number }) =>
  texts(sceneOf("pie", room).marks).filter(({ text }) => text.endsWith("%"));

describe("the tax steps", () => {
  it("keep each rate clear of the income line", () => {
    for (const income of [12_800, 38_400, 53_360, 126_000]) {
      const data = { ...example, facts: { ...example.facts, annualSalary: income } };
      const { marks } = sceneOf("taxSteps", WIDE, data);
      const line = marks.find((mark) => mark.shape === "line" && mark.stroke === "text");
      const at = line?.shape === "line" ? line.x1 : 0;
      const rates = texts(marks).filter(({ text }) => text.endsWith("%"));
      expect(rates.length).toBeGreaterThan(1);
      for (const { x, text } of rates) {
        expect(at < x || at > x + textWidth(text, 1, true)).toBe(true);
      }
    }
  });
});

describe("what the phone showed at large text", () => {
  const LARGE: SceneRoom = { width: 326, textScale: 2 };

  it("hangs a month at the right edge from that edge, so a wide word is never cut", () => {
    const now = texts(sceneOf("ownAndOwe", LARGE).marks).find(({ text }) => text === "Now");
    expect(now).toMatchObject({ x: LARGE.width, anchor: "end" });
  });

  it("measures a word by its letters, so Now is not cut at the usual size", () => {
    // Inter draws "Now" 28.2 wide at 13, measured in a browser. An average letter made it 21.8.
    expect(textWidth("Now", 1)).toBeGreaterThan(28.2);
    const now = texts(sceneOf("ownAndOwe", { width: 326, textScale: 1 }).marks);
    expect(now.find(({ text }) => text === "Now")).toMatchObject({ x: 326, anchor: "end" });
  });

  it.each([2, 3.1])(
    "names the first month of a line as well as the last, at %s times",
    (textScale) => {
      const months = said("line", { width: 326, textScale });
      expect(months).toContain("Dec 2025");
      expect(months).toContain("Now");
    },
  );

  it.each(["line", "ownAndOwe"] as const)(
    "names the first and last month of %s on every phone, whatever the amounts and text",
    (type) => {
      for (let width = 240; width <= 360; width += 6) {
        for (const textScale of [1, 1.5, 2, 2.6, 3.1, 3.2]) {
          for (const times of [1, 30, 900]) {
            const accounts = selectHomeChart({ ...chartOf(type), leftOut: [] }, example);
            const figures =
              accounts.kind === "line"
                ? {
                    ...accounts,
                    lines: accounts.lines.map((l) => ({
                      ...l,
                      values: l.values.map((value) => value * times),
                    })),
                  }
                : accounts;
            const scene = homeChartScene(figures, { width, textScale });
            const names = texts(scene?.marks ?? []).map(({ text }) => text);
            expect(names, `${width}, ${textScale}, ${times}`).toEqual(
              expect.arrayContaining(["Dec 2025", "Now"]),
            );
            expect(scene && holdsLabels(scene), `${width}, ${textScale}, ${times}`).toBe(true);
          }
        }
      }
    },
  );

  it("keeps the amounts under Tax steps apart, and their size, at a very high pay", () => {
    for (const annualSalary of [282_000, 725_000, 1_000_000, 10_000_000]) {
      const data = { ...example, facts: { ...example.facts, annualSalary } };
      for (const width of [326, 534, 1126]) {
        for (const textScale of [1, 2]) {
          const scene = sceneOf("taxSteps", { width, textScale }, data);
          expect(holdsLabels(scene), `${annualSalary}, ${width}, ${textScale}`).toBe(true);
          const under = texts(scene.marks).find(({ text }) => text === "£125,140");
          expect(under?.size, `${annualSalary}, ${width}, ${textScale}`).toBeCloseTo(
            13 * textScale,
          );
        }
      }
    }
  });

  it("keeps the rate of the band the pay reaches at the largest text", () => {
    expect(said("taxSteps", { width: 326, textScale: 3.1 })).toContain("20%");
  });

  it("wraps a long name in Then and now at the largest text, never cutting it", () => {
    const words = said("thenAndNow", { width: 326, textScale: 3.1 });
    expect(words.filter((text) => text.endsWith("…"))).toEqual([]);
  });

  it.each(ROOMS)("draws no line behind the words of Then and now, at $width px", (room) => {
    const { marks } = sceneOf("thenAndNow", room);
    expect(marks.some((mark) => mark.shape === "rect")).toBe(false);
    const grid = marks.filter((mark) => mark.shape === "line" && mark.stroke === "grid");
    for (const box of texts(marks).map(labelBox)) {
      for (const line of grid) {
        const crosses =
          line.shape === "line" &&
          line.x1 > box.left &&
          line.x1 < box.right &&
          line.y1 < box.bottom &&
          line.y2 > box.top;
        expect(crosses, box.text).toBe(false);
      }
    }
  });
});

const endAmounts = (room: SceneRoom) =>
  said("inAndOut", room).filter((text) => /^(In|Out) /.test(text));
const ownedAndOwed = (room: SceneRoom) => {
  const figures = selectHomeChart({ ...chartOf("ownAndOwe"), leftOut: [] }, example);
  return texts(homeChartScene(figures, room)?.marks ?? []).filter(({ text }) =>
    text.startsWith("£"),
  );
};
const largestLabel = (width: number) =>
  Math.max(...texts(sceneOf("taxSteps", { width, textScale: 3.1 }).marks).map(({ size }) => size));

describe("labels that cannot all fit", () => {
  const SMALL: SceneRoom = { width: 246, textScale: 2 };

  it("keeps one end of In and out, never two that touch", () => {
    expect(endAmounts(WIDE)).toHaveLength(4);
    expect(endAmounts(SMALL)).toHaveLength(2);
    // The amounts are this month's, so its name is the one that stays.
    const named = said("inAndOut", { width: 246, textScale: 3.1 }).filter((t) =>
      / 20\d\d$/.test(t),
    );
    expect(named).toEqual(["Dec 2026"]);
  });

  it("keeps the latest amounts of Own and owe", () => {
    expect(ownedAndOwed(WIDE)).toHaveLength(4);
    expect(ownedAndOwed(SMALL).map(({ x }) => x)).toEqual([246, 246]);
  });

  it.each(ROOMS)(
    "draws a line from left to right over two fifths of $width px at least",
    (room) => {
      const chart = { ...chartOf("line"), leftOut: [] };
      const scene = homeChartScene(selectHomeChart(chart, example), room);
      const across = scene?.hits.map(({ x, width }) => x + width / 2) ?? [];
      expect((across.at(-1) ?? 0) - (across[0] ?? 0)).toBeGreaterThan(room.width * 0.4);
      expect(scene?.key).toHaveLength(3);
    },
  );

  it.each(ROOMS)("keeps the latest net worth clear of the scale at $width px", (room) => {
    const chart = { ...chartOf("bar"), source: "netWorth" };
    for (const times of [1, 0.4, 9]) {
      const series = example.series.map((m) => ({ ...m, netWorth: m.netWorth * times }));
      const scene = homeChartScene(selectHomeChart(chart, { ...example, series }), room);
      expect(scene && holdsLabels(scene)).toBe(true);
    }
  });

  it.each([480, 534])("stacks steps whose amounts are wider than a column, at %s px", (width) => {
    const figures = selectHomeChart(chartOf("steps"), example);
    if (figures.kind !== "steps") {
      throw new Error("no steps");
    }
    const steps = figures.steps.map((step) => ({ ...step, effect: 3_867_382 }));
    const scene = homeChartScene({ ...figures, steps }, { width, textScale: 1 });
    expect(scene && holdsLabels(scene)).toBe(true);
  });

  it("runs no upright line through a label, whatever the width", () => {
    const pay = [12_800, 14_000, 36_480, 53_360, 127_000];
    for (let width = 240; width <= 1130; width += 10) {
      for (const textScale of [1, 1.6, 2, 3.1]) {
        const room = { width, textScale };
        const scenes = [
          sceneOf("steps", room),
          sceneOf("datesAhead", room),
          ...pay.map((annualSalary) =>
            sceneOf("taxSteps", room, { ...example, facts: { ...example.facts, annualSalary } }),
          ),
        ];
        for (const { marks } of scenes) {
          const boxes = texts(marks).map(labelBox);
          const uprights = marks.flatMap((m) => (m.shape === "line" && m.x1 === m.x2 ? [m] : []));
          const crossed = uprights.flatMap((line) =>
            boxes.filter(
              (box) =>
                line.x1 > box.left &&
                line.x1 < box.right &&
                Math.min(line.y1, line.y2) < box.bottom &&
                Math.max(line.y1, line.y2) > box.top,
            ),
          );
          expect(crossed.map(({ text }) => `${text} at ${width}, ${textScale}`)).toEqual([]);
        }
      }
    }
  });

  it.each(ROOMS)(
    "gives the steps two fifths of $width px or more at $textScale times text",
    (room) => {
      const figures = selectHomeChart(chartOf("steps"), example);
      if (figures.kind !== "steps") {
        throw new Error("no steps");
      }
      const [step] = figures.steps;
      const steps = step ? [{ ...step, effect: 250_000, from: 0, to: 250_000 }] : [];
      const scene = homeChartScene({ ...figures, steps, change: 250_000 }, room);
      const bars = scene?.marks.flatMap((m) => (m.shape === "rect" ? [m] : [])) ?? [];
      expect(bars).toHaveLength(2);
      // Side by side the bars stand up, so their height tells the amount and not their width.
      const upright = bars.every(({ height }) => height > 100);
      for (const { x, width } of bars) {
        expect(upright || width >= room.width * 0.4).toBe(true);
        expect(x + width).toBeLessThanOrEqual(room.width + 0.01);
      }
      expect(scene && holdsLabels(scene)).toBe(true);
    },
  );

  it("wraps names above their amounts too", () => {
    const figures = selectHomeChart(chartOf("thenAndNow"), example);
    if (figures.kind !== "thenAndNow") {
      throw new Error("no pairs");
    }
    const pairs = figures.pairs.map((pair) => ({ ...pair, now: 82, before: 59, change: 23 }));
    const scene = homeChartScene({ ...figures, pairs }, { width: 261, textScale: 2 });
    const words = texts(scene?.marks ?? []).map(({ text }) => text);
    expect(words.filter((text) => text.endsWith("…"))).toEqual([]);
    expect(scene && holdsLabels(scene)).toBe(true);
  });

  it("keeps a long change whole on a small phone", () => {
    const figures = selectHomeChart(chartOf("thenAndNow"), example);
    if (figures.kind !== "thenAndNow") {
      throw new Error("no pairs");
    }
    const pairs = figures.pairs.map((pair) => ({ ...pair, owed: true, change: -120_000 }));
    const scene = homeChartScene({ ...figures, pairs }, SMALL);
    for (const box of texts(scene?.marks ?? []).map(labelBox)) {
      expect(box.right, box.text).toBeLessThanOrEqual(SMALL.width + 1);
    }
  });

  it("grows the labels past twice the usual size only while they stay whole", () => {
    expect(largestLabel(1126)).toBeGreaterThan(largestLabel(316));
    expect(said("taxSteps", { width: 246, textScale: 3.1 })).toContain("Income £36,480");
  });
});

describe("telling the parts apart without colour (UX C4)", () => {
  it("gives each line's latest amount in the key, as at its end", () => {
    const { key, marks } = sceneOf("line");
    const ends = texts(marks).map(({ text }) => text);
    expect(key.length).toBeGreaterThan(1);
    for (const { label } of key) {
      expect(ends).toContain(label.split(": ")[1]);
    }
  });

  it("gives every part of a pie its share in the list", () => {
    for (const { detail } of sceneOf("pie").rows) {
      expect(detail).toMatch(/%\)$/);
    }
  });

  it("outlines each day worked, so a short one stands clear of the card", () => {
    const days = sceneOf("daysWorked").marks.filter(
      (mark) => mark.shape === "rect" && mark.fill === "series6",
    );
    expect(days.length).toBeGreaterThan(0);
    expect(days.every((mark) => "stroke" in mark && mark.stroke === "series6")).toBe(true);
  });
});

describe("a pie at large text", () => {
  it("grows its shares with the text where there is room", () => {
    const usual = shares(WIDE)[0]?.size ?? 0;
    expect(shares({ ...WIDE, textScale: 2 })[0]?.size).toBeGreaterThan(usual * 1.5);
    expect(shares({ width: 180, textScale: 2 })[0]?.size).toBe(usual);
  });
});

describe("sceneHitAt", () => {
  it("finds the slice of a pie under a point, and nothing past its edge", () => {
    const scene = sceneOf("pie");
    const middle = scene.width / 2;
    expect(sceneHitAt(scene, middle + 20, 20)?.row).toBe(0);
    expect(sceneHitAt(scene, middle - 5, 10)?.row).toBe(scene.rows.length - 1);
    expect(sceneHitAt(scene, 2, 2)).toBeNull();
  });

  it("finds the month under a point", () => {
    const scene = sceneOf("ownAndOwe");
    expect(sceneHitAt(scene, WIDE.width - 2, 100)?.row).toBe(12);
    expect(sceneHitAt(scene, -5, 100)).toBeNull();
  });
});

describe("the colours", () => {
  it("keeps one colour for a kind of account, and its accounts share it", () => {
    expect(homeChartPartTone("accounts", { key: "savings" })).toBe("series2");
    expect(homeChartPartTone("accounts", { key: "id-1", group: "savings" })).toBe("series2");
    expect(homeChartPartTone("budget", { key: "bills" })).toBe("series4");
  });
});
