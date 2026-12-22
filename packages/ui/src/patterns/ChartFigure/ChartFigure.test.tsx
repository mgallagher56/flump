import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { visuallyHiddenRecipe } from "../../primitives/VisuallyHidden/VisuallyHidden.styles";
import { domAs } from "../../testing";
import {
  CHART_FIGURE_DEFAULTS,
  ChartFigure,
  NOT_ENOUGH_DATA_TEXT,
  pickTicks,
  resolveDirectLabels,
  useChartFigure,
} from "./ChartFigure";
import type { ChartFigureConfig } from "./ChartFigure";
import { chartDrawInGlobalCss } from "./ChartFigure.drawIn";

let seenConfig: ChartFigureConfig | undefined;
/** Records what a chart drawn inside a ChartFigure reads from its context. */
const Probe = () => {
  const config = useChartFigure();
  useEffect(() => {
    seenConfig = config;
  }, [config]);
  return null;
};
/** Clears the recorded config. A function, so the assignment does not narrow `seenConfig` in the test. */
const resetSeenConfig = () => {
  seenConfig = undefined;
};

const SUMMARY = "Balance grows from £1,000 to £12,345 over 10 years.";

const renderFigure = (props: Partial<React.ComponentProps<typeof ChartFigure>> = {}) =>
  render(
    <ChartFigure summary={SUMMARY} title="Savings forecast" {...props}>
      <svg data-testid="chart">
        <title>chart</title>
      </svg>
    </ChartFigure>,
  );

describe("ChartFigure Pattern", () => {
  it("figure is named and described", () => {
    renderFigure();
    expect(screen.getByRole("figure", { name: "Savings forecast" })).toBeDefined();
    expect(screen.getByText(SUMMARY)).toBeDefined();
  });

  it("summary sits in the figcaption, the figure's first child, hidden with showSummary false", () => {
    renderFigure({ showSummary: false });
    const summary = screen.getByText(SUMMARY);
    const caption = domAs(summary.parentElement, HTMLElement);
    expect(caption.tagName).toBe("FIGCAPTION");
    expect(caption.parentElement?.firstElementChild).toBe(caption);
    expect(summary.className).toBe(visuallyHiddenRecipe({ focusable: false }));
    expect(screen.getByRole("figure").getAttribute("aria-describedby")).toBe(summary.id);
  });

  it("shows the summary visibly by default, directly under the title (P10.1)", () => {
    renderFigure();
    const summary = screen.getByText(SUMMARY);
    expect(summary.className).not.toBe(visuallyHiddenRecipe({ focusable: false }));
    expect(summary.previousElementSibling).toBe(screen.getByRole("heading"));
  });

  it("chart svg is hidden from AT", () => {
    renderFigure();
    const wrapper = screen.getByTestId("chart").closest("[aria-hidden='true']");
    expect(wrapper).not.toBeNull();
  });

  it("hideTitle hides the heading visually but still names the figure", () => {
    renderFigure({ hideTitle: true });
    const heading = screen.getByRole("heading", { name: "Savings forecast" });
    expect(heading.className).toBe(visuallyHiddenRecipe({ focusable: false }));
    expect(screen.getByRole("figure", { name: "Savings forecast" })).toBeDefined();
  });

  it("title is visible by default", () => {
    renderFigure();
    expect(screen.getByRole("heading").className).not.toBe(
      visuallyHiddenRecipe({ focusable: false }),
    );
  });

  it("removes focusable chart content from the tab order, including late additions", async () => {
    render(
      <ChartFigure summary={SUMMARY} title="Savings forecast">
        <svg data-testid="chart" ref={(el) => el?.setAttribute("tabindex", "0")}>
          <title>chart</title>
        </svg>
      </ChartFigure>,
    );
    const svg = screen.getByTestId("chart");
    expect(svg.getAttribute("tabindex")).toBe("-1");
    svg.setAttribute("tabindex", "0");
    await waitFor(() => expect(svg.getAttribute("tabindex")).toBe("-1"));
  });

  it("data table is reachable", () => {
    renderFigure({
      dataTable: (
        <table>
          <caption>Yearly balance</caption>
          <tbody>
            <tr>
              <td>£12,345</td>
            </tr>
          </tbody>
        </table>
      ),
    });
    expect(screen.queryByRole("table")).toBeNull();
    const toggle = screen.getByRole("button", { name: "Show data" });
    expect(toggle.textContent).toBe("Show data");
    fireEvent.click(toggle);
    expect(screen.getByRole("table")).toBeDefined();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toBe("Hide data");
    fireEvent.click(toggle);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("draws no chart, and shows the summary with a prompt, below minPoints", () => {
    renderFigure({ pointCount: 2, legend: <ul aria-label="Chart key" /> });
    expect(screen.queryByTestId("chart")).toBeNull();
    expect(screen.queryByRole("list", { name: "Chart key" })).toBeNull();
    expect(screen.getByText(SUMMARY).className).not.toBe(
      visuallyHiddenRecipe({ focusable: false }),
    );
    expect(screen.getByText(NOT_ENOUGH_DATA_TEXT)).toBeDefined();
  });

  it("draws the chart at minPoints, or when no pointCount is given", () => {
    const { unmount } = renderFigure({ pointCount: 3 });
    expect(screen.getByTestId("chart")).toBeDefined();
    expect(screen.queryByText(NOT_ENOUGH_DATA_TEXT)).toBeNull();
    unmount();
    renderFigure({ pointCount: 4, minPoints: 5, notEnoughDataText: "Add another year." });
    expect(screen.getByText("Add another year.")).toBeDefined();
  });

  it("hands directLabels, annotation and maxTicks to the chart through context", () => {
    resetSeenConfig();
    render(
      <ChartFigure
        annotation={{ x: 2030, label: "Paid off, Mar 2030" }}
        directLabels
        maxTicks={4}
        summary={SUMMARY}
        title="Debt"
      >
        <Probe />
      </ChartFigure>,
    );
    expect(seenConfig).toEqual({
      directLabels: true,
      annotation: { x: 2030, label: "Paid off, Mar 2030" },
      maxTicks: 4,
      labelOffset: CHART_FIGURE_DEFAULTS.labelOffset,
      plotPaddingRight: CHART_FIGURE_DEFAULTS.plotPaddingRight,
    });
  });

  it("useChartFigure outside a figure returns the defaults", () => {
    resetSeenConfig();
    render(<Probe />);
    expect(seenConfig).toEqual({
      directLabels: false,
      maxTicks: 6,
      labelOffset: CHART_FIGURE_DEFAULTS.labelOffset,
      plotPaddingRight: CHART_FIGURE_DEFAULTS.plotPaddingRight,
    });
  });

  it("names series with direct labels by default, offset off the line end (R2-2)", () => {
    resetSeenConfig();
    render(
      <ChartFigure summary={SUMMARY} title="Debt">
        <Probe />
      </ChartFigure>,
    );
    expect(seenConfig?.directLabels).toBe(true);
    expect(seenConfig?.maxTicks).toBe(6);
    expect(seenConfig?.labelOffset.dx).toBeGreaterThan(0);
    expect(seenConfig?.labelOffset.dy).not.toBe(0);
    expect(seenConfig?.plotPaddingRight).toBeGreaterThan(0);
  });

  it("uses a legend instead of direct labels only when asked or when series do not fit", () => {
    expect(resolveDirectLabels({ hasLegend: false })).toBe(true);
    expect(resolveDirectLabels({ hasLegend: true })).toBe(false);
    expect(resolveDirectLabels({ hasLegend: false, seriesCount: 3 })).toBe(true);
    expect(resolveDirectLabels({ hasLegend: false, seriesCount: 4 })).toBe(false);
    expect(resolveDirectLabels({ directLabels: true, hasLegend: true })).toBe(true);
    expect(resolveDirectLabels({ directLabels: false, hasLegend: false })).toBe(false);
  });

  it("hands the annotation to the chart", () => {
    resetSeenConfig();
    render(
      <ChartFigure
        annotation={{ x: "2029-12", label: "Paid off, Dec 2029" }}
        summary={SUMMARY}
        title="Debt"
      >
        <Probe />
      </ChartFigure>,
    );
    expect(seenConfig?.annotation).toEqual({ x: "2029-12", label: "Paid off, Dec 2029" });
  });

  it("keeps at most 6 x ticks by default, whatever the data length", () => {
    for (const length of [2, 6, 7, 12, 48, 361]) {
      const months = Array.from({ length }, (_, i) => i);
      const ticks = pickTicks(months);
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect(ticks.at(-1)).toBe(length - 1);
    }
  });

  it("titles use heading.sm with normal letter-spacing so words keep their gaps", () => {
    render(
      <ChartFigure summary={SUMMARY} title="Your pension pot">
        <svg />
      </ChartFigure>,
    );
    const title = screen.getByRole("heading", { name: "Your pension pot" });
    expect(title.className).toContain("textStyle_heading.sm");
    expect(title.className).toContain("ls_normal");
  });

  it("pickTicks keeps the ends and at most maxTicks values", () => {
    const years = Array.from({ length: 26 }, (_, i) => 2025 + i);
    const ticks = pickTicks(years);
    expect(ticks).toHaveLength(6);
    expect(ticks[0]).toBe(2025);
    expect(ticks.at(-1)).toBe(2050);
    expect(pickTicks([1, 2, 3], 6)).toEqual([1, 2, 3]);
    expect(pickTicks(years, 3)).toEqual([2025, 2038, 2050]);
    expect(pickTicks(years, Number.NaN)).toHaveLength(6);
  });

  it("renders a notice slot above the chart and a legend slot below it", () => {
    render(
      <ChartFigure
        legend={
          <ul aria-label="Chart key">
            <li>Net worth</li>
          </ul>
        }
        notice={<p>Sample data</p>}
        summary={SUMMARY}
        title="Savings forecast"
      >
        <svg data-testid="chart">
          <title>chart</title>
        </svg>
      </ChartFigure>,
    );
    const notice = screen.getByText("Sample data");
    const chart = screen.getByTestId("chart");
    const legend = screen.getByRole("list", { name: "Chart key" });
    expect(notice.compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chart.compareDocumentPosition(legend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The legend sits outside the aria-hidden chart wrapper, so assistive tech can read it.
    expect(legend.closest("[aria-hidden='true']")).toBeNull();
  });

  it("headingLevel sets the title element, h3 by default", () => {
    const { unmount } = renderFigure();
    expect(screen.getByRole("heading", { level: 3 })).toBeDefined();
    unmount();
    renderFigure({ headingLevel: "h2" });
    expect(screen.getByRole("heading", { level: 2, name: "Savings forecast" })).toBeDefined();
  });

  it("draws no notice unless one is passed", () => {
    const { container } = renderFigure();
    expect(container.querySelector("[data-notice]")).toBeNull();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("spaces a summary list and the table in the data drawer apart", () => {
    // Owner, 20 December 2026: on Savings, "You pay in" and "Interest" sat flush on the table.
    renderFigure({
      dataTable: (
        <>
          <dl data-testid="split" />
          <table>
            <caption>Yearly balance</caption>
          </table>
        </>
      ),
    });
    fireEvent.click(screen.getByRole("button", { name: "Show data" }));
    const wrap = screen.getByTestId("split").parentElement;
    expect(wrap?.className).toContain("d_flex");
    expect(wrap?.className).toContain("flex-d_column");
    expect(wrap?.className).toContain("gap_4");
  });

  it("omits the drawer without a dataTable", () => {
    renderFigure();
    expect(screen.queryByRole("button", { name: "Show data" })).toBeNull();
  });

  it("removes focusable children from the tab order without a mutation loop", async () => {
    const original = Element.prototype.setAttribute;
    let tabindexWrites = 0;
    const spy = vi.spyOn(Element.prototype, "setAttribute").mockImplementation(function (
      this: Element,
      name: string,
      value: string,
    ) {
      if (name !== "tabindex") {
        return original.call(this, name, value);
      }
      tabindexWrites += 1;
      // Past the budget, stop writing so a regression ends instead of looping forever.
      if (tabindexWrites > 20) {
        return;
      }
      return original.call(this, name, value);
    });
    try {
      render(
        <ChartFigure summary={SUMMARY} title="Savings forecast">
          <button type="button">point</button>
          <input aria-label="x" />
          <a href="/x">savings detail</a>
          <button tabIndex={-1} type="button">
            already out
          </button>
        </ChartFigure>,
      );
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
      // One write each for the button, input and link, plus React's own write for the element
      // rendered with tabIndex={-1}; none from the sweep for that one, and none from the observer
      // re-firing on its own writes.
      expect(tabindexWrites).toBe(4);
    } finally {
      spy.mockRestore();
    }
    for (const el of document.querySelectorAll("button, input, a")) {
      expect(el.getAttribute("tabindex")).toBe("-1");
    }
  });
});

describe("ChartFigure, later changes", () => {
  it("takes a control added to the chart later out of the tab order", async () => {
    render(
      <ChartFigure summary={SUMMARY} title="Savings forecast">
        <svg data-testid="chart">
          <title>chart</title>
        </svg>
      </ChartFigure>,
    );
    const added = document.createElement("button");
    screen.getByTestId("chart").parentElement?.append(added);
    await waitFor(() => expect(added.getAttribute("tabindex")).toBe("-1"));
  });

  it("takes the chart out of the tab order when it first draws after too few points", () => {
    const figure = (pointCount: number) => (
      <ChartFigure minPoints={2} pointCount={pointCount} summary={SUMMARY} title="Savings forecast">
        <svg data-testid="chart" ref={(el) => el?.setAttribute("tabindex", "0")}>
          <title>chart</title>
        </svg>
      </ChartFigure>
    );
    const { rerender } = render(figure(1));
    rerender(figure(5));
    expect(screen.getByTestId("chart").getAttribute("tabindex")).toBe("-1");
  });

  it("hands the chart a legend instead of direct labels when a legend is given", () => {
    resetSeenConfig();
    render(
      <ChartFigure legend={<p>Legend</p>} summary={SUMMARY} title="Debt">
        <Probe />
      </ChartFigure>,
    );
    expect(seenConfig?.directLabels).toBe(false);
  });

  it("hands the chart a new tick limit when it changes", () => {
    resetSeenConfig();
    const figure = (maxTicks: number) => (
      <ChartFigure maxTicks={maxTicks} summary={SUMMARY} title="Debt">
        <Probe />
      </ChartFigure>
    );
    const { rerender } = render(figure(4));
    rerender(figure(8));
    expect(seenConfig?.maxTicks).toBe(8);
  });

  it("hides the caption visually only when both the title and the summary are hidden", () => {
    const hidden = visuallyHiddenRecipe({ focusable: false });
    const caption = (props: { hideTitle?: boolean; showSummary?: boolean }) => {
      const { container, unmount } = render(
        <ChartFigure summary={SUMMARY} title="Savings forecast" {...props}>
          <svg>
            <title>chart</title>
          </svg>
        </ChartFigure>,
      );
      const className = container.querySelector("figcaption")?.className;
      unmount();
      return className;
    };
    expect(caption({})).not.toBe(hidden);
    expect(caption({ hideTitle: true })).not.toBe(hidden);
    expect(caption({ showSummary: false })).not.toBe(hidden);
    expect(caption({ hideTitle: true, showSummary: false })).toBe(hidden);
  });
});

const chart = (pointCount: number) => (
  <ChartFigure pointCount={pointCount} summary="Up." title="A chart never seen before">
    <svg data-testid="plot" />
  </ChartFigure>
);

describe("ChartFigure drawing in", () => {
  it("holds a chart that is off screen at its start, and leaves a line of words alone", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    const { rerender } = render(chart(12));
    const plot = screen.getByTestId("plot").parentElement;
    expect(plot?.getAttribute("data-draw")).toBe("waiting");
    // The state is carried by a variable the animation reads, so rule order cannot undo it.
    const [css] = Object.values(chartDrawInGlobalCss);
    expect(css?.["[data-draw=waiting]"]).toEqual({ "--chart-play": "paused" });
    expect(css?.["[data-draw]"]["--chart-draw"]).toContain("var(--chart-play,)");
    rerender(chart(1));
    expect(screen.queryByTestId("plot")).toBeNull();
    vi.unstubAllGlobals();
  });
});
