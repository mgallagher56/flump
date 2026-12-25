import { HOME_CHART_TYPES } from "@flump/api-contract";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { withRootLoader } from "~/test/rootLoaderRouter";
import { AddChartPanel } from "./AddChartPanel";
import type { AddChartPanelProps } from "./AddChartPanel";

const show = (props: Partial<AddChartPanelProps> = {}) => {
  const onPick = vi.fn();
  render(
    <AddChartPanel
      open
      canAdd={() => true}
      data={exampleHomeCharts()}
      isFull={false}
      needsPlus={false}
      onHome={["pie"]}
      returnFocusTo={() => null}
      onOpenChange={vi.fn()}
      onPick={onPick}
      {...props}
    />,
    { wrapper: withRootLoader({ features: ["homeCharts", "plus"] }) },
  );
  return onPick;
};

describe("AddChartPanel", () => {
  it("offers every kind and hands back the one pressed", async () => {
    const onPick = show();
    for (const type of HOME_CHART_TYPES) {
      expect(screen.getByTestId(`add-chart-${type}`).tagName).toBe("BUTTON");
    }
    await userEvent.setup().click(screen.getByTestId("add-chart-line"));
    expect(onPick).toHaveBeenCalledExactlyOnceWith("line");
  });

  it("marks the kinds already on Home", () => {
    show();
    expect(within(screen.getByTestId("add-chart-pie")).getByText("On Home")).toBeDefined();
    expect(within(screen.getByTestId("add-chart-line")).queryByText("On Home")).toBeNull();
  });

  it("says what a kind with nothing to draw still needs", () => {
    show({ data: exampleHomeCharts({ goals: [] }) });
    expect(screen.getByTestId("add-chart-goalMarks").textContent).toContain(
      "Add a savings goal with an amount to draw this chart.",
    );
  });

  it("shows the kinds without buttons once Home is full", () => {
    show({ isFull: true });
    expect(screen.getByTestId("add-chart-line").tagName).toBe("DIV");
  });
});
