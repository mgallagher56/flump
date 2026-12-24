import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { hasAreaCharts } from "../../utils/areaCharts";
import type { ChartsArea } from "../../utils/areaCharts";
import { AreaCharts } from "./AreaCharts";

const cardsFor = (area: ChartsArea, open: ReadonlyArray<string>) => {
  vi.stubGlobal("__FLUMP_OPEN_AREAS__", open);
  const { container, unmount } = render(<AreaCharts area={area} tone="card" />);
  const titles = screen.queryAllByRole("heading", { level: 3 }).map((title) => title.textContent);
  expect(hasAreaCharts(area)).toBe(titles.length > 0);
  expect(container.querySelector("[data-charts]")?.getAttribute("data-charts") ?? "0").toBe(
    `${titles.length}`,
  );
  unmount();
  return titles;
};

describe("AreaCharts", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each<[ChartsArea, Array<string>]>([
    ["accounts", ["You choose what counts"]],
    ["budget", ["Costs in a month"]],
    ["pay", ["Where a month's pay goes", "Child Benefit kept after the charge"]],
    ["savings-and-pension", []],
    ["debt-and-borrowing", ["£50 more a month", "Pick a month to finish by"]],
    ["ai-connection", ["You ask", "It proposes", "You decide"]],
  ])("shows %s only what has no switch of its own while every switch is off", (area, titles) => {
    expect(cardsFor(area, [])).toEqual(titles);
  });

  it("adds each card once its own switch is on", () => {
    expect(cardsFor("accounts", ["yourYear"])).toEqual([
      "Up £3,000 in 2026",
      "You choose what counts",
    ]);
    expect(cardsFor("budget", ["budgetDates"])).toEqual(["Costs in a month", "The months ahead"]);
    expect(cardsFor("savings-and-pension", ["allowances"])).toEqual(["This tax year's allowances"]);
    expect(cardsFor("savings-and-pension", ["retirementSpendingByAge"])).toEqual([
      "Spending that changes with age",
    ]);
  });

  it("labels each tax figure as an unverified estimate", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["allowances"]);
    render(
      <>
        <AreaCharts area="pay" tone="card" />
        <AreaCharts area="savings-and-pension" tone="card" />
      </>,
    );
    expect(screen.getAllByTestId("unverified-label")).toHaveLength(3);
  });
});
