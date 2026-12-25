import { newHomeChart } from "@flump/api-contract";
import type { HomeChartType } from "@flump/api-contract";
import { homeChartWords } from "@flump/copy/homeCharts";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HomeChartDrawing } from "./HomeChartDrawing";

const draw = (type: HomeChartType) => {
  const chart = newHomeChart(type, type);
  const figures = selectHomeChart(chart, exampleHomeCharts());
  const table = homeChartWords(chart, figures)?.table ?? { columns: [], rows: [] };
  const { container } = render(<HomeChartDrawing figures={figures} table={table} />);
  const svg = container.querySelector("svg");
  if (!svg) {
    throw new Error("Nothing was drawn");
  }
  return { container, svg };
};

describe("HomeChartDrawing", () => {
  it("reads out the row under the pointer, and nothing once it leaves", () => {
    const { svg } = draw("pie");
    fireEvent(svg, new MouseEvent("pointermove", { bubbles: true, clientX: 130, clientY: 30 }));
    expect(screen.getByTestId("home-chart-tooltip").textContent).toContain("Housing");
    expect(screen.getByTestId("home-chart-tooltip").textContent).toContain("£812");
    fireEvent(svg, new MouseEvent("pointerout", { bubbles: true, relatedTarget: document.body }));
    expect(screen.queryByTestId("home-chart-tooltip")).toBeNull();
  });

  it("keeps the figures up when a finger lifts, until a press somewhere else", () => {
    const { svg } = draw("pie");
    const at = { bubbles: true, clientX: 130, clientY: 30 };
    fireEvent(svg, new MouseEvent("pointerdown", at));
    const lift = new MouseEvent("pointerout", { bubbles: true, relatedTarget: document.body });
    fireEvent(svg, Object.assign(lift, { pointerType: "touch" }));
    expect(screen.getByTestId("home-chart-tooltip")).toBeDefined();
    fireEvent(document.body, new MouseEvent("pointerdown", { bubbles: true }));
    expect(screen.queryByTestId("home-chart-tooltip")).toBeNull();
  });

  it("raises bars and draws lines across, with every word there from the start", () => {
    const bars = draw("bar").container;
    expect(bars.querySelector("[data-draws-up] path")).not.toBeNull();
    const line = draw("line").container;
    expect(line.querySelector("[data-draws-across] path")).not.toBeNull();
    expect(line.querySelector("[data-draws-across] text")).toBeNull();
  });
});
