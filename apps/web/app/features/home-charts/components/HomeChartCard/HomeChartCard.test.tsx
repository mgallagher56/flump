import { newHomeChart } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { HomeChartCard } from "./HomeChartCard";

const chart = newHomeChart("blocks", "b");

const show = () => {
  const handlers = { onChange: vi.fn(), onTakeOff: vi.fn() };
  render(
    <HomeChartCard
      chart={chart}
      figures={selectHomeChart(chart, exampleHomeCharts())}
      {...handlers}
    />,
  );
  return { ...handlers, user: userEvent.setup() };
};

describe("HomeChartCard", () => {
  it("names its menu after what the chart shows", () => {
    show();
    expect(screen.getByRole("button", { name: /^Options for £105,920 is yours/ })).toBeDefined();
  });

  it.each([
    ["Change this chart", "onChange"],
    ["Take off Home", "onTakeOff"],
  ] as const)("%s", async (name, handler) => {
    const { user, ...handlers } = show();
    await user.click(screen.getByTestId("home-chart-b-options"));
    await user.click(await screen.findByRole("menuitem", { name }));
    expect(handlers[handler]).toHaveBeenCalledOnce();
  });
});
