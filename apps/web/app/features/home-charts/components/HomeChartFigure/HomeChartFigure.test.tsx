import { newHomeChart } from "@flump/api-contract";
import type { HomeChart, HomeChartType } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartData } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HomeChartFigure } from "./HomeChartFigure";

const show = (type: HomeChartType, change: Partial<HomeChart> = {}, data?: HomeChartData) => {
  const chart = { ...newHomeChart(type, type), ...change };
  render(
    <HomeChartFigure
      chart={chart}
      figures={selectHomeChart(chart, data ?? exampleHomeCharts())}
      id="shown"
    />,
  );
};

describe("HomeChartFigure", () => {
  it("draws the chart with its title and note", () => {
    show("pie");
    const figure = screen.getByRole("figure", {
      name: "Housing takes 33% of your monthly money in",
    });
    expect(figure.textContent).toContain("going into your budget each month");
  });

  it("says tax is unverified and the months ahead are an estimate", () => {
    show("taxSteps");
    expect(screen.getByText("Unverified estimate")).toBeDefined();
    show("inAndOut");
    expect(screen.getByText("Estimate")).toBeDefined();
  });

  it("shows only the table in Table view", () => {
    show("pie", { view: "table" });
    expect(screen.queryByRole("figure")).toBeNull();
    expect(screen.getByRole("table")).toBeDefined();
  });

  it("says what is missing when there is nothing to draw", () => {
    show("goalMarks", {}, exampleHomeCharts({ goals: [] }));
    expect(screen.getByTestId("shown-empty").textContent).toContain("Add a savings goal");
  });
});
