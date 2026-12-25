import { newHomeChart } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { HomeChartCard } from "./HomeChartCard";

const chart = newHomeChart("blocks", "b");

const show = () => {
  const handlers = { onChange: vi.fn(), onMove: vi.fn(), onTakeOff: vi.fn() };
  render(
    <HomeChartCard
      isFirst
      chart={chart}
      figures={selectHomeChart(chart, exampleHomeCharts())}
      isAlone={false}
      isLast={false}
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
    ["Change this chart", "onChange", []],
    ["Move down", "onMove", [1]],
    ["Take off Home", "onTakeOff", []],
  ] as const)("%s", async (name, handler, args) => {
    const { user, ...handlers } = show();
    await user.click(screen.getByTestId("home-chart-b-options"));
    await user.click(await screen.findByRole("menuitem", { name }));
    expect(handlers[handler]).toHaveBeenCalledOnce();
    expect(handlers[handler].mock.calls[0]?.slice(0, args.length)).toEqual(args);
  });

  it("cannot move the first chart up", async () => {
    const { user } = show();
    await user.click(screen.getByTestId("home-chart-b-options"));
    const up = await screen.findByRole("menuitem", { name: "Move up" });
    expect(up.getAttribute("aria-disabled")).toBe("true");
  });
});
