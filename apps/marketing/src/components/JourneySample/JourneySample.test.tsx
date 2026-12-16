import { SAMPLE_HOUSEHOLDS } from "@flump/finance-engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
    ["debt-and-borrowing", "violet"],
    ["savings-and-pension", "sky"],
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

  it("draws the debt line in violet as prototype 11, never rose", () => {
    const { container } = render(<JourneySample stop="debt-and-borrowing" />);
    const chart = container.querySelector("[data-drawn-chart]");
    expect(chart?.getAttribute("class")).toContain("chart.series4");
    expect(container.innerHTML).not.toMatch(/series5|violetRose\.shade|tint\.rose/);
    expect(screen.getByText(SAMPLE_DEBT.endLabel)).toBeTruthy();
  });

  it("draws the savings line in sky as prototype 11, its readout on the last month", () => {
    const { container } = render(<JourneySample stop="savings-and-pension" />);
    expect(container.querySelector("[data-drawn-chart]")?.getAttribute("class")).toContain(
      "chart.series6",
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
    // The homeowner sample: 21,000 / 2,060 = 10.19, stored 10.2, shown to the nearest half month
    // as 10.
    expect(SAMPLE_HOME.monthsOfCover).toBe(10.2);
    expect(screen.getAllByText("10 months")).toHaveLength(2);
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
    // What you owe, read from the engine's figures, never typed in or summed here.
    expect(tiles[3]?.textContent).toContain(formatGbp(SAMPLE_HOME_SUMMARY.owed ?? Number.NaN));
    expect(screen.getByTestId("journey-figure-picture-net-worth").textContent).toBe(
      formatGbpHundreds(SAMPLE_HOME.netWorth).repeat(2),
    );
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

  it("reads a renter's figures, with £0 cards and no debt for the accounts they do not have", () => {
    const figures = sampleFiguresFor(renter);
    // Current £1,850 + ISA £4,200 = £6,050 (the default basis leaves the student loan out);
    // £2,382 in − £1,630 out = £752; £6,050 over essentials of £1,280 = 4.73, which the engine
    // gives to one decimal place: 4.7 months.
    expect(figures.home).toEqual({ netWorth: 6050, leftOverMonthly: 752, monthsOfCover: 4.7 });
    expect(figures.accountCards.map((card) => card.amount)).toEqual([4200, 0, 0, 0, 0, 0]);
    expect(figures.budget.comesIn).toBe(2382);
    expect(figures.budget.leftOver).toBe(752);
    // Rent first: 850 / 2,382 = 0.3568430; everything out: 1,630 / 2,382 = 0.6842989
    expect(figures.budget.segments[0]?.share).toBeCloseTo(0.356843, 6);
    expect(figures.budget.leftOverStart).toBeCloseTo(0.6842989, 6);
    expect(figures.payslip.salary).toBe(38_000);
    expect(figures.payslip.rows[2]?.label).toBe("Pension (5%)");
    // No "Cash saving" line, so only interest at 4.1% AER and the £1,200 August withdrawal:
    // a month's rate r = 0.041 / 12. Worked back 11 months from £4,200, the withdrawal 8 months
    // back from the start of the year: 4,200 / (1 + r)^11 + 1,200 / (1 + r)^8
    // = 4,045.33 + 1,167.70 = £5,213.
    expect(figures.savings.saving).toBe(0);
    expect(figures.savings.points[0]?.value).toBe(5213);
    expect(figures.savings.points.at(-1)?.value).toBe(4200);
    expect(figures.savings.points.at(-1)?.when).toBe("Nov");
    // No card or loan: nothing to pay off, so the line starts and ends in November 2026.
    expect(figures.debt).toMatchObject({
      start: 0,
      monthly: 0,
      startLabel: "November 2026",
      endLabel: "November 2026",
      fixedEndLabel: null,
    });
    expect(figures.debt.points).toHaveLength(1);
  });

  it("names an unnamed card, adds the loan, and reads the mortgage's fixed date", () => {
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
    expect(figures.debt.fixedEndLabel).toBe("March 2029");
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
