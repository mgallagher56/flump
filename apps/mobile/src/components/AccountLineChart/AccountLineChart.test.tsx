import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { asElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountLineChart } from "./AccountLineChart";
import type { AccountLineChartProps } from "./AccountLineChart";
import { accountLineChartStates } from "./AccountLineChart.states";
import { labelsThatFit } from "./AccountLineChart.styles";

const HIDDEN = { includeHiddenElements: true } as const;

const measure = (id: string, width: number) =>
  act(async () => {
    const plot = asElement(screen.getByTestId(`${id}-panel`, HIDDEN).children.at(-1));
    if (!plot) {
      throw new Error("the panel has no plot");
    }
    await fireEvent(plot, "layout", { nativeEvent: { layout: { width, height: 0 } } });
  });

async function draw(props: AccountLineChartProps, width = 480) {
  await render(
    <ThemeProvider scheme="light" textScale={1.4}>
      <AccountLineChart {...props} />
    </ThemeProvider>,
  );
  await measure(`${props.domain}-over-time`, width);
}

const pointsOf = (d: unknown) => String(d).match(/[\d.]+ [\d.]+/g) ?? [];

const label = (x: number, wideOnly = false) =>
  ({ x, wideOnly, anchor: x === 0 ? "start" : x === 1 ? "end" : "middle" }) as const;

const drawn = (id: string) => screen.queryByTestId(id, HIDDEN);

describe("AccountLineChart", () => {
  it("is one image, saying what changed and what is estimated", async () => {
    await draw(accountLineChartStates.savings);
    const chart = screen.getByTestId("savings-over-time-chart");
    expect(chart.props.accessibilityRole).toBe("image");
    // 11,800 less ten months at 200 is 9,800 in January, so 12,000 now is up 2,200.
    expect(chart.props.accessibilityLabel).toMatch(
      /^Your savings over time\. Up £2,200 since January\. From £9,800 in January 2026 to £12,000 now\. Estimate: £[\d,]+ a year from now, if you keep saving the same each month/,
    );
  });

  it("draws recorded months solid and the estimate dotted, from now to the right edge", async () => {
    await draw(accountLineChartStates.savings);
    const recorded = screen.getByTestId("savings-over-time-recorded", HIDDEN).props;
    const estimate = screen.getByTestId("savings-over-time-estimate", HIDDEN).props;
    expect(recorded.strokeDasharray).toBeUndefined();
    expect(estimate.strokeDasharray).toEqual(["0.1", "6"]);
    // Each is drawn as one path: "M0 144 20.9 138.4 …".
    expect(pointsOf(recorded.d)).toHaveLength(12);
    expect(pointsOf(estimate.d)).toHaveLength(13);
    expect(pointsOf(estimate.d)[0]).toBe(pointsOf(recorded.d).at(-1));
    expect(pointsOf(estimate.d).at(-1)).toMatch(/^480 /);
  });

  it("dots each check-in, and leaves this month's open until it is recorded", async () => {
    await draw(accountLineChartStates.savings);
    const month = screen.getByTestId("savings-over-time-dot-2026-11", HIDDEN).props;
    const now = screen.getByTestId("savings-over-time-dot-2026-12", HIDDEN).props;
    expect(month.fill).toEqual(month.stroke);
    expect(now.r).toBeGreaterThan(Number(month.r));
    expect(now.fill).not.toEqual(now.stroke);
  });

  it("offers a year or every month where there is more than a year", async () => {
    await draw(accountLineChartStates.savings);
    expect(screen.queryByTestId("savings-over-time-range")).toBeNull();
    await draw(accountLineChartStates.allMonths);
    expect(drawn("savings-over-time-dot-2024-06")).toBeNull();
    await fireEvent.press(screen.getByTestId("savings-over-time-range-all"));
    expect(drawn("savings-over-time-dot-2024-06")).toBeOnTheScreen();
    // Thirty months back from November 2026: 11,800 less 29 x 200 = 6,000, so up 6,000.
    expect(drawn("savings-over-time-title")).toHaveTextContent("Up £6,000 since June 2024");
  });

  it("says what it draws with no history, and with no estimate", async () => {
    await draw(accountLineChartStates.estimateOnly);
    expect(screen.getByText("An estimate from your saved figures")).toBeOnTheScreen();
    expect(drawn("savings-over-time-recorded")).toBeNull();
    await draw(accountLineChartStates.debt);
    expect(screen.getByText("Recorded at your check-ins")).toBeOnTheScreen();
    expect(drawn("debt-over-time-estimate")).toBeNull();
    expect(screen.queryByText("Estimate", HIDDEN)).toBeNull();
  });

  it("lists every month under Show data", async () => {
    await draw(accountLineChartStates.savings);
    await fireEvent.press(screen.getByText("Show data"));
    // Eleven recorded, this month and twelve ahead.
    expect(screen.getAllByText("Estimate")).toHaveLength(12);
    expect(screen.getByLabelText("Dec 2026, £12,000, Your saved balance today")).toBeOnTheScreen();
  });

  it("keeps the ends, then now, then the months between, as far as they fit", () => {
    const all = [label(0), label(0.25, true), label(0.5), label(0.75, true), label(1)];
    const fit = (width: number) => labelsThatFit(all, width, () => 60).map(({ x }) => x);
    // 500: the first ends at 60, June runs from 95 to 155, now from 220.
    expect(fit(500)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    // 280: June would start at 40, inside the first. Now starts at 110.
    expect(fit(280)).toEqual([0, 0.5, 1]);
    // 180: now would start at 60, touching the first.
    expect(fit(180)).toEqual([0, 1]);
    // 110: the two ends would cross, so the last alone.
    expect(fit(110)).toEqual([1]);
  });

  it("keeps now before the first where one line cannot hold both", () => {
    const now = { ...label(0.25, true), now: true };
    // 280: now runs from 40 to 100, inside the first, which ends at 60.
    expect(labelsThatFit([label(0), now, label(1)], 280, () => 60).map(({ x }) => x)).toEqual([
      0.25, 1,
    ]);
  });

  it("stands two amounts one over the other where their heights leave room", () => {
    const now = { ...label(0.25, true), now: true };
    const fit = (apart: number) =>
      labelsThatFit([label(0), now, label(1)], 280, () => 60, {
        topOf: ({ x }) => (x === 0 ? apart : 0),
        height: 16,
      }).map(({ x }) => x);
    expect(fit(16)).toEqual([0, 0.25, 1]);
    expect(fit(15)).toEqual([0.25, 1]);
  });

  it("drops a label that would run into either edge of the panel, and never the last", () => {
    const at = (x: number, anchor: "start" | "end") => ({ ...label(x), anchor, now: true });
    const fit = (one: ReturnType<typeof at>) => labelsThatFit([one], 280, () => 60).length;
    // 60 wide, 8 to spare each side: ends at 56 or 50.4 (starts at -9.6), then 284 or 289.6.
    expect([fit(at(0.2, "end")), fit(at(0.18, "end"))]).toEqual([1, 0]);
    expect([fit(at(0.8, "start")), fit(at(0.82, "start"))]).toEqual([1, 0]);
    expect(labelsThatFit([label(1)], 40, () => 60)).toHaveLength(1);
  });

  it("names the first amount and today's on a phone, though they share a side", async () => {
    // 390 points of screen leave the plot 284.
    await draw(accountLineChartStates.fewMonths, 284);
    // Four months at 200 before November's 11,800.
    expect(screen.getByText("£11,000", HIDDEN)).toBeOnTheScreen();
    expect(screen.getByText("£12,000", HIDDEN)).toBeOnTheScreen();
  });

  it("gives Now a box as wide as its letters", async () => {
    await draw(accountLineChartStates.savings);
    const box = asElement(screen.getByText("Now", HIDDEN).parent);
    // A capital N, an o and a w are at most 0.95, 0.65 and 0.95 of the 12 point text, at 1.4 times.
    expect(viewStyle(box?.props.style).width).toBeCloseTo((0.95 + 0.65 + 0.95) * 12 * 1.4, 5);
  });

  it.each(Object.entries(accountLineChartStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<AccountLineChart {...props} />);
    },
  );
});
