import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { BarChart } from "./BarChart";
import type { ChartBar } from "./BarChart";

const YEARS: ReadonlyArray<ChartBar> = [
  { name: "2025/26", value: 1000, mark: "£1,000", faint: true },
  { name: "2026/27", value: 4000 },
];

const places = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-bar]")].map((bar) =>
    ["x", "width", "y", "height"].map((name) => bar.getAttribute(name)),
  );
const texts = (container: HTMLElement) =>
  [...container.querySelectorAll("text")].map((text) => text.textContent);

describe("BarChart", () => {
  it("draws each bar up from £0 on the tallest bar's scale", () => {
    const { container } = render(<BarChart bars={YEARS} label="Costs" />);
    // One gap of 4 leaves 96: 48 each, the second from 52. 1,000 of 4,000 is 25% high, from 75%.
    expect(places(container)).toEqual([
      ["0.00%", "48.00%", "75.00%", "25.00%"],
      ["52.00%", "48.00%", "0.00%", "100.00%"],
    ]);
  });

  it("shares another chart's scale when given its top", () => {
    const { container } = render(<BarChart bars={YEARS} label="Costs" max={8000} />);
    expect(places(container).map((place) => place[3])).toEqual(["12.50%", "50.00%"]);
  });

  it("narrows the gaps of a long run", () => {
    const bars = Array.from({ length: 12 }, (_, i) => ({ name: `m${i}`, value: 1 }));
    const { container } = render(<BarChart bars={bars} label="Months" />);
    // 24 / 12 = 2 a gap; 11 gaps leave 78, and 78 / 12 = 6.5.
    expect(places(container)[1]?.slice(0, 2)).toEqual(["8.50%", "6.50%"]);
  });

  it("says every bar, marked or not, and writes only the marks given", () => {
    const { container } = render(<BarChart bars={YEARS} label="Costs" />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Costs: 2025/26 £1,000, 2026/27 £4,000",
    );
    expect(texts(container)).toEqual(["£1,000", "2025/26", "2026/27"]);
  });

  it("draws and says a target above the bars, which sets the scale", () => {
    const { container } = render(
      <BarChart
        bars={YEARS}
        label="Pot"
        summary="£1,000 now, £4,000 next year"
        target={{ value: 5000, label: "Bill, £5,000" }}
      />,
    );
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Pot: £1,000 now, £4,000 next year. Bill, £5,000",
    );
    expect(places(container).map((place) => place[3])).toEqual(["20.00%", "80.00%"]);
    expect(container.querySelector("[data-target] line")?.getAttribute("y1")).toBe("0.00%");
    expect(texts(container)).toContain("Bill, £5,000");
  });

  it("stacks a bar's parts from £0 up, and says each one", () => {
    const parts = [
      { name: "costs", value: 1000, tone: "slate" },
      { name: "remaining", value: 3000, tone: "teal" },
    ] as const;
    const { container } = render(
      <BarChart bars={[{ name: "2026/27", value: 4000, parts }]} label="Income" />,
    );
    expect(
      [...container.querySelectorAll("[data-part]")].map((part) =>
        ["data-part", "y", "height", "rx"].map((name) => part.getAttribute(name)),
      ),
    ).toEqual([
      ["remaining", "0.00%", "200%", "6"],
      ["costs", "75.00%", "25.00%", null],
    ]);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Income: 2026/27 £4,000 (costs £1,000, remaining £3,000)",
    );
  });

  it("names only the first and last bar of a long run when asked", () => {
    const bars = ["Dec", "Jan", "Feb"].map((name) => ({ name, value: 2 }));
    const { container } = render(<BarChart bars={bars} label="Pot" names="ends" />);
    expect(texts(container)).toEqual(["Dec", "Feb"]);
  });

  it("draws nothing for nothing, not a broken height", () => {
    const { container } = render(<BarChart bars={[{ name: "Wed", value: 0 }]} label="Hours" />);
    expect(places(container)).toEqual([["0.00%", "100.00%", "100.00%", "0.00%"]]);
  });
});
