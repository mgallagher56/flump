import { SAMPLE_HOUSEHOLDS } from "@flump/finance-engine";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { chart } from "../DrawnLineChart/DrawnLineChart.styles";
import type { JourneyStopKey } from "../JourneyStop/journeyStops";
import { panel } from "../Payslip/Payslip.styles";
import { JourneySample } from "./JourneySample";
import { barLeftOver, barSegment, graphFigure, row, swatch, tone } from "./JourneySample.styles";
import {
  formatGbp,
  formatGbpHundreds,
  SAMPLE_BUDGET,
  SAMPLE_DEBT,
  SAMPLE_HOME,
  SAMPLE_HOME_SUMMARY,
  SAMPLE_SAVINGS,
  sampleFiguresFor,
} from "./journeySamples";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

/** An element a query found (HTML or SVG), or a clear failure when it found none. */
function htmlOrSvg(found: Element | null | undefined): Element {
  if (!found) {
    throw new Error("Expected an element");
  }
  return found;
}

/** The budget bar's readout text, or null when none shows. */
const budgetReadoutText = (container: HTMLElement) =>
  container.querySelector("[data-budget-readout]")?.textContent ?? null;
/** A budget legend row, by its label. */
const legendRow = (container: HTMLElement, label: string) =>
  htmlElement(
    Array.from(container.querySelectorAll("[data-budget-row], [data-budget-left-row]")).find(
      (el) => el.children[1]?.textContent === label,
    ),
  );

/** A sample outgoing by its label. */
const segment = (label: string) => {
  const found = SAMPLE_BUDGET.segments.find((seg) => seg.label === label);
  if (!found) {
    throw new Error(`No sample outgoing called ${label}`);
  }
  return found;
};
const groceries = segment("Groceries");

const STOPS: Array<[JourneyStopKey, string]> = [
  ["accounts", "accounts"],
  ["budget", "budget"],
  ["pay", "pay"],
  ["savings-and-pension", "savings"],
  ["debt-and-borrowing", "debt"],
  ["picture", "picture"],
];

/** The colour a budget category paints in: its own data-tone rule, or the tone's neutral base. */
const toneColour = (category: string) => {
  const own = tone.split(" ").find((cls) => cls.startsWith(`[&[data-tone="${category}"]]:c_`));
  const base = tone.split(" ").find((cls) => cls.startsWith("c_"));
  return (own ?? base ?? "").replace(/^.*c_/, "");
};

describe("JourneySample", () => {
  it.each(STOPS)(
    "tags the %s sample as an example in real text, named for its moment",
    (stop, name) => {
      const { container } = render(<JourneySample stop={stop} />);
      expect(screen.getAllByText("Example").length).toBeGreaterThanOrEqual(1);
      expect(container.querySelector("[data-sample]")?.getAttribute("data-sample")).toBe(name);
    },
  );

  it.each([
    ["debt-and-borrowing", "debt"],
    ["savings-and-pension", "savings"],
  ] as const)(
    "as a set piece, sizes the %s figure and chart as the area prototypes; on the journey, as before",
    (stop, tone) => {
      const { container, rerender } = render(<JourneySample stop={stop} />);
      const figure = () => htmlElement(container.querySelector("figcaption > span:last-child"));
      const plot = () => htmlElement(container.querySelector("[data-drawn-chart]"));
      expect(figure().className).toBe(graphFigure({ setPiece: false }));
      expect(plot().className).toBe(chart({ size: "journey", tone }));
      rerender(<JourneySample setPiece stop={stop} />);
      expect(figure().className).toBe(graphFigure({ setPiece: true }));
      expect(plot().className).toBe(chart({ size: "setPiece", tone }));
      expect(graphFigure({ setPiece: true })).not.toBe(graphFigure({ setPiece: false }));
      expect(chart({ size: "setPiece", tone })).not.toBe(chart({ size: "journey", tone }));
    },
  );

  it("as a set piece, sizes the payslip's folds as the area prototypes; on the journey, as before", () => {
    const { container, rerender } = render(<JourneySample stop="pay" />);
    const top = () => htmlElement(container.querySelector("[data-fold='top']"));
    expect(top().className).toBe(panel({ fold: "top", size: "journey" }));
    rerender(<JourneySample setPiece stop="pay" />);
    expect(top().className).toBe(panel({ fold: "top", size: "setPiece" }));
    expect(panel({ fold: "top", size: "setPiece" })).not.toBe(
      panel({ fold: "top", size: "journey" }),
    );
  });

  it("draws the debt line in the debt apricot, as the app does, never rose", () => {
    const { container } = render(<JourneySample stop="debt-and-borrowing" />);
    const chart = container.querySelector("[data-drawn-chart]");
    expect(chart?.getAttribute("class")).toContain("chart.debt");
    expect(container.innerHTML).not.toMatch(/series5|violetRose\.shade|tint\.rose/);
    expect(screen.getByText(SAMPLE_DEBT.endLabel)).toBeTruthy();
  });

  it("sets the card and loan beside an example £50 a month more, and no mortgage date", () => {
    const { container } = render(<JourneySample stop="debt-and-borrowing" />);
    const facts = Array.from(container.querySelectorAll("[data-graph-fact]")).map(
      (fact) => fact.textContent,
    );
    // Worked in "compares the card and loan with an example £50 a month more" below.
    expect(facts).toEqual([
      "Estimated paid offJanuary 2030",
      "Estimated with £50 a month moreMarch 2029£439 less interest",
    ]);
    expect(container.textContent).not.toMatch(/mortgage|fixed rate/i);
  });

  it("draws the savings line in sage, as the app does, its readout on the last month", () => {
    const { container } = render(<JourneySample stop="savings-and-pension" />);
    expect(container.querySelector("[data-drawn-chart]")?.getAttribute("class")).toContain(
      "chart.series2",
    );
    const last = SAMPLE_SAVINGS.points.at(-1);
    expect(container.querySelector("[data-readout-text]")?.textContent).toBe(
      `${formatGbp(last?.value ?? 0)}, ${last?.when}`,
    );
  });

  it("gives every counting figure its final value in the server HTML and its accessible text", () => {
    const html = renderToString(<JourneySample stop="accounts" />);
    // Once for assistive technology, once in the visible digits.
    expect(html.split(formatGbpHundreds(SAMPLE_HOME.netWorth))).toHaveLength(3);
    render(<JourneySample stop="savings-and-pension" />);
    const figure = screen.getByTestId("journey-figure-savings");
    expect(figure.firstElementChild?.textContent).toBe(formatGbp(SAMPLE_SAVINGS.end));
    expect(figure.lastElementChild?.getAttribute("aria-hidden")).toBe("true");
    expect(figure.lastElementChild?.getAttribute("data-count-from")).toBe(
      String(SAMPLE_SAVINGS.points[0]?.value),
    );
  });

  it("lays the budget's outgoings along the bar in order, with what is left over and the breathing room", () => {
    const { container } = render(<JourneySample stop="budget" />);
    expect(container.querySelectorAll("[data-bar-segment]")).toHaveLength(
      SAMPLE_BUDGET.segments.length,
    );
    expect(
      Array.from(container.querySelectorAll("[data-budget-row]")).map(
        (li) => li.children[1]?.textContent,
      ),
    ).toEqual(SAMPLE_BUDGET.segments.map((seg) => seg.label));
    // Said once to assistive technology, as the figure below; the dashed legend row is hidden.
    expect(
      screen.getAllByText(formatGbp(SAMPLE_BUDGET.leftOver), { ignore: '[aria-hidden="true"] *' }),
    ).toHaveLength(1);
    // The list holds the outgoings only.
    const list = screen.getByRole("list", { name: "Example outgoings" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(SAMPLE_BUDGET.segments.length);
    expect(list.textContent).not.toContain("Left over");
    // The homeowner sample: 5,000 / (800 + 280 + 300 + 190) = 5,000 / 1,570 = 3.18, stored 3.2,
    // shown to the nearest half month as 3.
    expect(SAMPLE_HOME.monthsOfCover).toBe(3.2);
    expect(screen.getAllByText("3 months")).toHaveLength(2);
  });

  describe("the budget bar", () => {
    it("colours each outgoing apart from its neighbours, debt in the debt colour, its swatch the same", () => {
      const { container } = render(<JourneySample stop="budget" />);
      const tones = Array.from(container.querySelectorAll("[data-bar-segment]")).map((rect) =>
        rect.getAttribute("data-tone"),
      );
      // Six outgoings, six different colours (the owner could not tell six mint shades apart): five
      // named categories, and leisure, which takes the neutral colour every other category takes.
      expect(tones).toEqual(["housing", "bills", "food", "savings", "leisure", "debt"]);
      const colours = tones.map((name) => toneColour(name ?? ""));
      expect(colours).toEqual([
        "chart.series1",
        "chart.series7",
        "chart.series2",
        "chart.series6",
        "chart.series8",
        "chart.debt",
      ]);
      expect(new Set(colours).size).toBe(SAMPLE_BUDGET.segments.length);
      // Every part paints in its tone.
      for (const rect of container.querySelectorAll("[data-bar-segment]")) {
        expect(rect.getAttribute("class")).toBe(`${tone} ${barSegment}`);
      }
      expect(barSegment).toContain("fill_currentColor");
      // Never violet or rose (MC1), never a status colour (MK6), never the old mint shades.
      expect(`${tone} ${container.innerHTML}`).not.toMatch(
        /series4|series5|accentPurple|status\.|colors\.primary\}/,
      );
      const swatches = Array.from(
        container.querySelectorAll("[data-budget-row] > span:first-child"),
      );
      expect(swatches.map((sw) => sw.getAttribute("data-tone"))).toEqual(tones);
      expect(swatches.every((sw) => sw.getAttribute("class") === `${tone} ${swatch}`)).toBe(true);
    });

    it("names the dashed box as left over, with a dashed swatch and the sample's figure", () => {
      const { container } = render(<JourneySample stop="budget" />);
      const left = htmlElement(container.querySelector("[data-budget-left-row]"));
      expect(left.textContent).toBe(`Left over${formatGbp(SAMPLE_BUDGET.leftOver)}`);
      expect(left.firstElementChild?.getAttribute("data-tone")).toBe("leftOver");
      // Its own dashed key: no tone colour, a neutral outline, never the mint that housing takes.
      expect(left.firstElementChild?.getAttribute("class")).toBe(swatch);
      expect(swatch).toContain('[&[data-tone="leftOver"]]:bd-c_border.strong');
      expect(swatch).toContain('[&[data-tone="leftOver"]]:border-style_dashed');
      expect(container.querySelector("[data-bar-left]")?.getAttribute("class")).toBe(barLeftOver);
      expect(barLeftOver).toContain("stk_border.strong");
      // Pointing elsewhere steps the parts back, and lights the row: the styles behind the flags.
      expect(barSegment).toContain("[&[data-dim]]:fill-opacity_0.3");
      expect(barLeftOver).toContain("[&[data-dim]]:stk-op_0.3");
      expect(row).toContain("[&[data-active]]:bg-c_surface.subtle");
    });

    it("renders still on the server: no readout and nothing lit", () => {
      const html = renderToString(<JourneySample stop="budget" />);
      expect(html).not.toContain("data-budget-readout");
      expect(html).not.toMatch(/data-(active|dim)=/);
    });

    it("pointing at a part of the bar shows its readout, lights its legend row and dims the rest", () => {
      const { container } = render(<JourneySample stop="budget" />);
      const rects = Array.from(container.querySelectorAll("[data-bar-segment]"));
      const index = SAMPLE_BUDGET.segments.indexOf(groceries);
      fireEvent.pointerEnter(htmlOrSvg(rects[index]), { pointerType: "mouse" });
      expect(budgetReadoutText(container)).toBe(`Groceries, ${formatGbp(groceries.amount)}`);
      expect(legendRow(container, "Groceries").hasAttribute("data-active")).toBe(true);
      expect(legendRow(container, "Going out").hasAttribute("data-active")).toBe(false);
      expect(rects[index]?.hasAttribute("data-dim")).toBe(false);
      expect(rects[0]?.hasAttribute("data-dim")).toBe(true);
      // A mouse leaving the bar clears it.
      fireEvent.pointerLeave(htmlOrSvg(container.querySelector("svg")), { pointerType: "mouse" });
      expect(budgetReadoutText(container)).toBeNull();
      expect(rects[0]?.hasAttribute("data-dim")).toBe(false);
    });

    it("a tap keeps the readout once the finger lifts", () => {
      const { container } = render(<JourneySample stop="budget" />);
      const left = htmlOrSvg(container.querySelector("[data-bar-left]"));
      fireEvent.pointerEnter(left, { pointerType: "touch" });
      fireEvent.pointerLeave(htmlOrSvg(container.querySelector("svg")), { pointerType: "touch" });
      expect(budgetReadoutText(container)).toBe(`Left over, ${formatGbp(SAMPLE_BUDGET.leftOver)}`);
      expect(legendRow(container, "Left over").hasAttribute("data-active")).toBe(true);
    });

    it("pointing at a legend row lights its part of the bar; the rows are not controls or tab stops", () => {
      const { container } = render(<JourneySample stop="budget" />);
      fireEvent.pointerEnter(legendRow(container, "Groceries"), { pointerType: "mouse" });
      expect(budgetReadoutText(container)).toBe(`Groceries, ${formatGbp(groceries.amount)}`);
      expect(container.querySelector("[data-bar-segment][data-active]")).toBe(
        container.querySelectorAll("[data-bar-segment]")[SAMPLE_BUDGET.segments.indexOf(groceries)],
      );
      fireEvent.pointerLeave(legendRow(container, "Groceries"), { pointerType: "mouse" });
      expect(budgetReadoutText(container)).toBeNull();
      expect(container.querySelector("[data-active]")).toBeNull();
      expect(screen.queryAllByRole("button")).toHaveLength(0);
      expect(container.querySelectorAll("[tabindex]")).toHaveLength(0);
    });

    it("pointing at the left-over row lights the dashed box; the readout is hidden from assistive technology", () => {
      const { container } = render(<JourneySample stop="budget" />);
      const leftRow = legendRow(container, "Left over");
      expect(leftRow.getAttribute("aria-hidden")).toBe("true");
      fireEvent.pointerEnter(leftRow, { pointerType: "mouse" });
      expect(container.querySelector("[data-bar-left]")?.hasAttribute("data-active")).toBe(true);
      expect(container.querySelector("[data-budget-readout]")?.getAttribute("aria-hidden")).toBe(
        "true",
      );
      fireEvent.pointerLeave(leftRow, { pointerType: "mouse" });
      expect(budgetReadoutText(container)).toBeNull();
    });
  });

  it("shows the Home page's summary, net worth as the lead tile", () => {
    const { container } = render(<JourneySample stop="picture" />);
    const tiles = Array.from(container.querySelectorAll("[data-tile]"));
    expect(tiles.map((tile) => tile.firstElementChild?.textContent)).toEqual([
      "Net worth",
      "Left over each month",
      "Breathing room",
      "What you owe",
    ]);
    // What you owe, worked by hand: the homeowner sample's credit card £1,200 + personal loan
    // £4,800 = £6,000. The mortgage is excluded, as in the engine's What you owe rule.
    expect(tiles[3]?.textContent).toContain("£6,000");
    expect(SAMPLE_HOME_SUMMARY.owed).toBe(6000);
    expect(screen.getByTestId("journey-figure-picture-net-worth").textContent).toBe(
      formatGbpHundreds(SAMPLE_HOME.netWorth).repeat(2),
    );
  });
});

/** The Pay switch's option, by its label. */
const radio = (name: string) => screen.getByRole("radio", { name });
const payslip = () => document.querySelector("[data-payslip]");
const selfEmployed = () => document.querySelector("[data-self-employed]");

describe("the Pay set piece's switch", () => {
  it("shows the payslip, labelled Payslip, under a PAYE, Self-employed and Both switch", () => {
    render(<JourneySample setPiece stop="pay" />);
    expect(screen.getAllByRole("radio").map((r) => r.getAttribute("value"))).toEqual([
      "paye",
      "self-employed",
      "both",
    ]);
    expect(radio("PAYE")).toHaveProperty("checked", true);
    expect(payslip()).not.toBeNull();
    expect(screen.getByText("Payslip")).toBeDefined();
    expect(screen.queryByText("Payslip, one month")).toBeNull();
    expect(selfEmployed()).toBeNull();
  });

  it("Self-employed shows the example instead of the payslip, Both shows the two", () => {
    render(<JourneySample setPiece stop="pay" />);
    fireEvent.click(radio("Self-employed"));
    expect(payslip()).toBeNull();
    expect(selfEmployed()).not.toBeNull();
    fireEvent.click(radio("Both"));
    expect(payslip()).not.toBeNull();
    expect(selfEmployed()).not.toBeNull();
    fireEvent.click(radio("PAYE"));
    expect(selfEmployed()).toBeNull();
  });

  it("shows the engine's Self Assessment estimate for the self-employed example", () => {
    render(<JourneySample setPiece stop="pay" />);
    fireEvent.click(radio("Self-employed"));
    const slip = within(htmlElement(selfEmployed()));
    // Income 30,000 less costs 4,000 = 26,000 profit. Income Tax (26,000 - 12,570) x 20% =
    // 2,686; Class 4 13,430 x 6% = 805.80; the bill 2,686 + 805.80 = 3,491.80.
    expect(slip.getByText("£30,000.00")).toBeDefined();
    expect(slip.getByText("£4,000.00")).toBeDefined();
    expect(slip.getByText("£2,686.00")).toBeDefined();
    expect(slip.getByText("£805.80")).toBeDefined();
    expect(screen.getByTestId("journey-self-employed-bill").textContent).toBe("£3,491.80");
    expect(slip.getByText("Example")).toBeDefined();
    expect(slip.getByRole("button", { name: "About Unverified estimate" })).toBeDefined();
  });

  it("Both is one person with both incomes: the payslip is counted before the profit", () => {
    render(<JourneySample setPiece stop="pay" />);
    fireEvent.click(radio("Both"));
    const slip = within(htmlElement(selfEmployed()));
    expect(slip.getByText("Self-employed, one year, with the £35,000 salary")).toBeDefined();
    // The payslip's 5% net-pay pension (1,750) takes the pay Income Tax is on to 33,250, which
    // uses the 12,570 allowance and 20,680 of the 37,700 basic band, leaving 17,020.
    // Income Tax on the 26,000 profit: 17,020 x 20% + 8,980 x 40% = 3,404 + 3,592 = 6,996.
    expect(slip.getByText("£6,996.00")).toBeDefined();
    // Class 4 after the annual maximum, Class 1 being on the 35,000 before the pension:
    // 2,262 - 1,794.40 = 467.60, plus (13,430 - 467.60 / 6%) x 2% = 5,636.67 x 2% = 112.73: 580.33.
    expect(slip.getByText("£580.33")).toBeDefined();
    // The Self Assessment bill, the salary's tax being paid through PAYE: 6,996 + 580.33.
    expect(screen.getByTestId("journey-self-employed-bill").textContent).toBe("£7,576.33");
    expect(slip.queryByText("£2,686.00")).toBeNull();
  });

  it("on the home journey, shows the payslip alone with no switch", () => {
    render(<JourneySample stop="pay" />);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(payslip()).not.toBeNull();
  });
});

describe("the Savings and retirement set piece", () => {
  it("adds the pension pot, what is paid in and an estimate of the pot in 30 years", () => {
    render(<JourneySample setPiece stop="savings-and-pension" />);
    const facts = within(screen.getByTestId("journey-pension-facts"));
    // The homeowner's pension pot is 21,000. Paid in: 35,000 x (5% + 4%) / 12 = 262.50, £263.
    expect(facts.getByText("Pension pot")).toBeDefined();
    expect(facts.getByText("£21,000")).toBeDefined();
    expect(facts.getByText("£263 a month paid in")).toBeDefined();
    // Real growth (1.05 / 1.02) - 1 = 2.9412% a year, monthly m = 1.029412^(1/12) - 1 = 0.24185%.
    // 21,000 x 1.029412^30 = 21,000 x 2.38602 = 50,106.39; 262.50 x (2.38602 - 1) / m =
    // 150,433.18; together 200,539.57, to the nearest 1,000: £201,000.
    expect(facts.getByText("Estimated pot in 30 years")).toBeDefined();
    expect(facts.getByText("£201,000")).toBeDefined();
    // The assumptions sit beside the estimate (copy guide 4.4 rule 4): middle case and inflation.
    expect(
      facts.getByText("In today's money. Assumes 5% growth and 2% inflation a year."),
    ).toBeDefined();
  });

  it("carries the projection notice under the estimate, once (R6)", () => {
    render(<JourneySample setPiece stop="savings-and-pension" />);
    const notices = screen.getAllByTestId("projection-notice");
    expect(notices).toHaveLength(1);
    expect(within(htmlElement(notices[0])).getByText("Guidance, not advice.")).toBeDefined();
    expect(
      within(htmlElement(notices[0])).getByRole("button", { name: /About these estimates/ }),
    ).toBeDefined();
  });

  it("leaves the home journey's savings chart as it was, with no pension facts", () => {
    render(<JourneySample stop="savings-and-pension" />);
    expect(screen.queryByTestId("journey-pension-facts")).toBeNull();
    expect(screen.queryByTestId("projection-notice")).toBeNull();
  });

  it("gives no estimate when the employer's rate is not set", () => {
    const { pension } = sampleFiguresFor(SAMPLE_HOUSEHOLDS.homeowner.fixture, null);
    expect(pension).toMatchObject({ pot: 21_000, monthly: null, years: 30, estimate: null });
  });
});

describe("PictureSample info tips", () => {
  it("explains left over and breathing room in info tips, and only those two", () => {
    render(<JourneySample stop="picture" />);
    const tips = screen.getAllByRole("button", { name: /^About / });
    expect(tips.map((tip) => tip.getAttribute("aria-label"))).toEqual([
      "About Left over each month",
      "About Breathing room",
    ]);
  });
});

describe("sampleFiguresFor", () => {
  const renter = SAMPLE_HOUSEHOLDS.renter.fixture;
  const outgoing = renter.budget[1] as (typeof renter.budget)[number];

  it("with no cards or loans, the debt sample starts and ends at nothing, and £50 more saves nothing", () => {
    const figures = sampleFiguresFor({
      ...renter,
      accounts: renter.accounts.filter((account) => account.type !== "Credit Card"),
    });
    expect(figures.debt.start).toBe(0);
    expect(figures.debt.points).toHaveLength(1);
    expect(figures.debt.endLabel).toBe("November 2026");
    expect(figures.debt.startLabel).toBe("November 2026");
    expect(figures.debt.extra).toEqual({
      monthly: 50,
      values: [0],
      endLabel: "November 2026",
      interestLess: 0,
    });
  });

  it("reads a renter's figures, with £0 cards for the accounts they do not have", () => {
    const figures = sampleFiguresFor(renter);
    // Current £1,500 + ISA £8,500 + pension £31,000 − card £1,000 = £40,000; £2,277 in (the
    // 2026/27 take-home, the same in 2027/28) − £1,930 out = £347; £10,000 over essentials of
    // £1,430 = 6.99, which the engine gives to one decimal place: 7 months.
    expect(figures.home).toEqual({ netWorth: 40_000, leftOverMonthly: 347, monthsOfCover: 7 });
    // Cash ISA, pension, no home, no mortgage, the card, no loan.
    expect(figures.accountCards.map((card) => card.amount)).toEqual([8500, 31_000, 0, 0, 1000, 0]);
    expect(figures.budget.comesIn).toBe(2277);
    expect(figures.budget.leftOver).toBe(347);
    // Rent first: 850 / 2,277 = 0.3732982; everything out: 1,930 / 2,277 = 0.8476065
    expect(figures.budget.segments[0]?.share).toBeCloseTo(0.3732982, 6);
    expect(figures.budget.leftOverStart).toBeCloseTo(0.8476065, 6);
    expect(figures.payslip.salary).toBe(35_000);
    expect(figures.payslip.rows[2]?.label).toBe("Pension (5%)");
    // No "Cash saving" line, so only interest at 4.1% AER and the £1,200 August withdrawal:
    // a month's rate r = 0.041 / 12. Worked back 11 months from £8,500, the withdrawal 8 months
    // back from the start of the year: 8,500 / (1 + r)^11 + 1,200 / (1 + r)^8
    // = 8,500 / 1.038232 + 1,200 / 1.027662 = 8,187.00 + 1,167.70 = £9,355.
    expect(figures.savings.saving).toBe(0);
    expect(figures.savings.points[0]?.value).toBe(9355);
    expect(figures.savings.points.at(-1)?.value).toBe(8500);
    expect(figures.savings.points.at(-1)?.when).toBe("Nov");
    // The card alone: £1,000 at 22.9% APR (r = 1.9083% a month), £40 a month.
    //   Minimums: -ln(1 − 0.019083 × 1,000 / 40) / ln(1.019083) = 0.6483 / 0.018903 = 34.3, so
    //   35 months: October 2029. After 34 months it owes 1,000 × 1.90161 − 40 × 0.90161 / 0.019083
    //   = 11.74, so the last payment is 11.96: interest 34 × 40 + 11.96 − 1,000 = £371.96.
    //   £90 a month: -ln(1 − 0.019083 × 1,000 / 90) / 0.018903 = 12.6, so 13 months: December
    //   2027. After 12 months it owes 1,000 × 1.25462 − 90 × 0.25462 / 0.019083 = 53.77, last
    //   payment 54.80: interest 12 × 90 + 54.80 − 1,000 = £134.80. 371.96 − 134.80 = £237.
    expect(figures.debt).toMatchObject({
      start: 1000,
      monthly: 40,
      startLabel: "November 2026",
      endLabel: "October 2029",
      extra: { monthly: 50, endLabel: "December 2027", interestLess: 237 },
    });
  });

  it("compares the card and loan with an example £50 a month more", () => {
    // The mortgage sample: card £1,200 at 22.9% APR, £40 a month (r = 1.9083%); loan £4,800 at
    // 6.9% APR, £150 a month (r = 0.575%).
    // Minimums, £190 a month: the loan clears in -ln(1 − 0.00575 × 4,800 / 150) / ln(1.00575)
    //   = 35.5, so 36 months (last payment 70.0: interest 35 × 150 + 70.0 − 4,800 = 520.0). Its
    //   spare 80 and then the whole 190 go to the card, which owes about 326 after 36 months at
    //   40, so it clears in month 38 (interest 36 × 40 + 80 + 190 + 62.2 − 1,200 = 572.2).
    //   38 months after November 2026: January 2030. Interest 520.0 + 572.2 = £1,092.2.
    // £50 more, £240 a month, to the card first at £90: -ln(1 − 0.019083 × 1,200 / 90) / 0.018903
    //   = 15.5, so it clears in month 16 (interest 15 × 90 + 48.1 − 1,200 = 198.1); the loan, at
    //   2,712.9 after month 16, takes 240 a month and clears 12 months later, month 28: March 2029
    //   (interest 16 × 150 + 41.9 + 11 × 240 + 173.2 − 4,800 = 455.1). Interest 653.2.
    // 1,092.2 − 653.2 = £439 less interest.
    expect(SAMPLE_DEBT).toMatchObject({
      start: 6000,
      monthly: 190,
      startLabel: "November 2026",
      endLabel: "January 2030",
      extra: { monthly: 50, endLabel: "March 2029", interestLess: 439 },
    });
  });

  it("names an unnamed card and adds the loan, leaving the mortgage out of the payoff", () => {
    const figures = sampleFiguresFor({
      ...renter,
      profile: { ...renter.profile, annualSalary: null },
      accounts: [
        { type: "Credit Card", balance: 1000, interestRate: 24, monthlyContribution: 100 },
        { id: "car", name: "Car loan", type: "Loan", balance: "500", monthlyContribution: 50 },
        {
          id: "m",
          name: "Mortgage",
          type: "Mortgage",
          balance: 90_000,
          fixedRateEndDate: "2029-03-31",
        },
      ],
      budget: [{ ...outgoing, id: "save", name: "Cash saving", amount: 100 }],
    });
    // £1,000 card + £500 loan = £1,500 owed, paying £100 + £50 = £150 a month
    expect(figures.debt.start).toBe(1500);
    expect(figures.debt.monthly).toBe(150);
    expect(figures.debt.points[0]?.value).toBe(1500);
    expect(figures.debt.points.at(-1)?.value).toBe(0);
    expect(figures.debt.endLabel).toBe(figures.debt.points.at(-1)?.when);
    expect(figures.accountCards.map((card) => card.amount)).toEqual([0, 0, 0, 90_000, 1000, 500]);
    // Nothing comes in: the one outgoing takes no share of the bar.
    expect(figures.budget.segments).toEqual([
      {
        id: "save",
        category: outgoing.category,
        label: "Cash saving",
        amount: 100,
        start: 0,
        share: 0,
      },
    ]);
    expect(figures.budget.leftOver).toBe(-100);
    // No salary: no take-home breakdown, so every row is £0.
    expect(figures.payslip.salary).toBe(0);
    expect(figures.payslip.rows.map((row) => row.amount)).toEqual([0, 0, 0]);
    expect(figures.savings.saving).toBe(100);
    // £0 in − £100 out
    expect(figures.home.leftOverMonthly).toBe(-100);
  });

  it("adds the Home summary's what you owe without the mortgage, and savings to pension pots", () => {
    const figures = sampleFiguresFor({
      ...renter,
      accounts: [
        { id: "isa", name: "ISA", type: "Saving", balance: 3000 },
        { id: "fund", name: "Fund", type: "Investment", balance: 2000 },
        { id: "pot", name: "Workplace pot", type: "Pension", balance: 40_000 },
        { id: "card", name: "Card", type: "Credit Card", balance: 1000 },
        { id: "car", name: "Car loan", type: "Loan", balance: 500 },
        { id: "m", name: "Mortgage", type: "Mortgage", balance: 90_000 },
      ],
    });
    // Owed as the app's Home shows it: card £1,000 + loan £500 = £1,500 (the mortgage apart).
    expect(figures.homeSummary.owed).toBe(1500);
  });

  it("gives no what you owe when nothing is owed", () => {
    const { homeSummary } = sampleFiguresFor({ ...renter, accounts: [], budget: [] });
    expect(homeSummary).toEqual({ owed: null });
  });

  it("leaves out the Home page figures the engine cannot know", () => {
    const { home } = sampleFiguresFor({ ...renter, accounts: [], budget: [] });
    expect(home).toEqual({ netWorth: 0, leftOverMonthly: null, monthsOfCover: null });
  });
});

/** Moves a set piece's slider to a value. */
const slide = (label: string, value: number) =>
  fireEvent.change(screen.getByRole("slider", { name: label }), {
    target: { value: String(value) },
  });

describe("the example figure a visitor can change on an area page", () => {
  it("is not on the home journey's samples", () => {
    for (const stop of [
      "accounts",
      "budget",
      "savings-and-pension",
      "debt-and-borrowing",
    ] satisfies Array<JourneyStopKey>) {
      const { unmount } = render(<JourneySample stop={stop} />);
      expect(screen.queryByRole("slider")).toBeNull();
      unmount();
    }
  });

  it("adds a higher home estimate to net worth, and to its own card", () => {
    render(<JourneySample setPiece stop="accounts" />);
    // £5,000 + £21,000 + £300,000 - £155,000 - £1,200 - £4,800 = £165,000.
    slide("Home (your estimate)", 300_000);
    expect(screen.getByText("£300,000")).toBeDefined();
    expect(screen.getByTestId("account-tiles-net-worth").textContent).toContain("£165,000");
  });

  it("moves the budget's bar, what is left over and breathing room together", () => {
    const { container } = render(<JourneySample setPiece stop="budget" />);
    slide("Groceries each month", 250);
    // £2,277 in - (£800 + £280 + £250 + £150 + £250 + £190) = £357.
    const stats = [...container.querySelectorAll("[data-budget-stat]")].map((el) => el.textContent);
    expect(stats[0]).toBe("Left over each month£357");
    // £5,000 over the essentials, £800 + £280 + £250 + £190 = £1,520: 3.3, shown to the half month.
    expect(stats[1]).toContain("3.5 months");
  });

  it("says short, not a negative left over, when groceries come to more than there is", () => {
    const { container } = render(<JourneySample setPiece stop="budget" />);
    slide("Groceries each month", 700);
    // £2,277 in - (£800 + £280 + £700 + £150 + £250 + £190) = -£93.
    expect(container.querySelector("[data-budget-stat]")?.textContent).toBe("Short each month£93");
    expect(container.querySelector("[data-budget-left-row]")).toBeNull();
  });

  it("speaks the answer once the slider settles, whole and by name", async () => {
    render(<JourneySample setPiece stop="budget" />);
    expect(screen.getByRole("status").textContent).toBe("");
    slide("Groceries each month", 250);
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe(
        "Left over each month £357. Breathing room 3.5 months.",
      ),
    );
  });

  it("gives up its moment once the visitor has changed it, so none can start late", () => {
    const { container } = render(<JourneySample setPiece stop="debt-and-borrowing" />);
    expect(container.querySelector("[data-sample=debt]")).not.toBeNull();
    slide("Extra a month", 200);
    expect(container.querySelector("[data-sample]")).toBeNull();
  });

  it("looks further ahead for the pension estimate, and leaves the pot as it is", () => {
    render(<JourneySample setPiece stop="savings-and-pension" />);
    slide("Years ahead", 15);
    expect(screen.getByText("Estimated pot in 15 years")).toBeDefined();
    // Real growth is 1.05 / 1.02 a year, 1.0024185 a month. £21,000 x 1.02941^15 (1.54467) =
    // £32,438, and £262.50 a month x (0.54467 / 0.0024185) = £59,118: £91,556, shown to £1,000.
    expect(screen.getByText("£92,000")).toBeDefined();
    expect(screen.getByText("£21,000")).toBeDefined();
  });

  it("draws the debt with the extra as a second line that reaches nothing sooner", () => {
    const { container } = render(<JourneySample setPiece stop="debt-and-borrowing" />);
    const line = () => container.querySelector("[data-chart-compare]")?.getAttribute("d");
    const first = line();
    slide("Extra a month", 200);
    expect(line()).not.toBe(first);
    expect(screen.getByText(/Estimated with £200 a month more/)).toBeDefined();
    // £6,000 at £390 a month is gone in 16 to 17 months from November 2026, not 38.
    expect(screen.getByText("April 2028")).toBeDefined();
    expect(screen.getByText("£736 less interest")).toBeDefined();
    // The plan itself does not move.
    expect(screen.getByText(SAMPLE_DEBT.endLabel)).toBeDefined();
    const { extra, points } = sampleFiguresFor(
      SAMPLE_HOUSEHOLDS.homeowner.fixture,
      SAMPLE_HOUSEHOLDS.homeowner.pensionEmployerPercent,
      { extraMonthly: 200 },
    ).debt;
    expect(extra.values).toHaveLength(points.length);
    expect(extra.values.at(-1)).toBe(0);
  });
});
