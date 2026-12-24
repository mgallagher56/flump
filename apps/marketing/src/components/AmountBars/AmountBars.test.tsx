import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { AmountBars } from "./AmountBars";
import type { AmountBar } from "./AmountBars";

const BARS: ReadonlyArray<AmountBar> = [
  { name: "Accountant", amount: 80, tone: "sky" },
  { name: "Software", amount: 20, tone: "sky", from: 60, spoken: "taken off" },
];

const places = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-amount-bar]")].map((bar) => [
    bar.getAttribute("x"),
    bar.getAttribute("width"),
  ]);

describe("AmountBars", () => {
  it("draws every bar on one scale, from £0 or from where it carries on", () => {
    const { container } = render(<AmountBars bars={BARS} label="Costs" />);
    // The furthest reach is 80 (80, and 60 + 20), so 60 is 75% along and 20 is 25% wide.
    expect(places(container)).toEqual([
      ["0.00%", "100.00%"],
      ["75.00%", "25.00%"],
    ]);
    expect(container.querySelectorAll("rect")).toHaveLength(2);
  });

  it("lists each name and amount, and hides the drawing", () => {
    const { container } = render(<AmountBars bars={BARS} label="Costs" tracks />);
    expect(screen.getByRole("list", { name: "Costs" })).toBeDefined();
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Accountant £80.00",
      "Software, taken off £20.00",
    ]);
    for (const svg of container.querySelectorAll("svg")) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      // The track, then the bar over it.
      expect(svg.querySelectorAll("rect")).toHaveLength(2);
    }
  });

  it("draws an amount as its share of its own whole, in the words asked for", () => {
    const { container } = render(
      <AmountBars
        bars={[
          { name: "ISA allowance", amount: 4200, of: 20_000, tone: "sage" },
          { name: "Dividend allowance", amount: 60, of: 500, tone: "teal" },
        ]}
        format={(amount) => `£${amount}`}
        label="Allowances"
      />,
    );
    expect(places(container)).toEqual([
      ["0.00%", "21.00%"],
      ["0.00%", "12.00%"],
    ]);
    expect(screen.getByText("£4200 of £20000")).toBeDefined();
  });

  it("draws nothing of nothing, not a broken width", () => {
    const { container } = render(
      <AmountBars bars={[{ name: "Software", amount: 0, tone: "sky" }]} label="Costs" />,
    );
    expect(places(container)).toEqual([["0.00%", "0.00%"]]);
  });
});
