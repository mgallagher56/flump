import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ChartKind } from "./ChartKind";

describe("ChartKind", () => {
  it("draws the person's own figures over what the chart shows", () => {
    const { container } = render(<ChartKind data={exampleHomeCharts()} type="line" />);
    expect(screen.getByText("Follows amounts over time")).toBeDefined();
    expect(container.querySelector("svg path")).not.toBeNull();
  });

  it("says what a kind with nothing to draw still needs", () => {
    render(<ChartKind data={exampleHomeCharts({ goals: [] })} type="goalMarks" />);
    expect(screen.getByText("Add a savings goal with an amount to draw this chart.")).toBeDefined();
  });
});
