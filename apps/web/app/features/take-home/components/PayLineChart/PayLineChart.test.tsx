import { selectPayHistory } from "@flump/finance-engine";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { THREE_SALARIES } from "../../payHistory.fixtures";
import { PayLineChart } from "./PayLineChart";

const setup = () => {
  const { line } = selectPayHistory(THREE_SALARIES, { kind: "salary", amount: 45_000 }, "2026-12");
  if (!line) {
    throw new Error("no line");
  }
  return render(<PayLineChart line={line} />).container;
};

describe("<PayLineChart />", () => {
  it("steps along at each pay and straight up or down to the next", () => {
    const points = (setup().querySelector('[data-line="pay"]')?.getAttribute("points") ?? "")
      .split(" ")
      .map((point) => point.split(",").map(Number));
    // Two corners for each of the two changes, with the start and now at the ends.
    expect(points).toHaveLength(6);
    points.slice(1).forEach(([x, y], i) => {
      const [beforeX, beforeY] = points[i] ?? [];
      expect(x === beforeX || y === beforeY).toBe(true);
    });
    // April 2022 to December 2026 is 56 months, and April 2024 is 24 in: 42.86%.
    expect(points.map(([x]) => x)).toEqual([0, 42.86, 42.86, 85.71, 85.71, 100]);
  });

  it("marks each change and writes only the two end amounts", () => {
    const container = setup();
    expect(
      [...container.querySelectorAll("[data-dot]")].map((dot) => dot.getAttribute("data-dot")),
    ).toEqual(["2024-04", "2026-04"]);
    expect(
      [...container.querySelectorAll("[data-side]")].map((amount) => amount.textContent),
    ).toEqual(["£36,000", "£45,000"]);
  });
});
