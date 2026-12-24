import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { LineChart } from "./LineChart";

const points = [
  { x: 0, y: 100, mark: "£100" },
  { x: 5, y: 50, mark: "£50", under: true },
  { x: 10, y: 0, mark: "£0" },
];
const path = (container: HTMLElement, id: string) =>
  container.querySelector(`[data-line="${id}"]`)?.getAttribute("d");

describe("LineChart", () => {
  it("draws on one scale, says the picture in words and writes the marks and names", () => {
    const { container } = render(
      <LineChart
        label="Owed"
        lines={[
          { id: "a", points, tone: "teal" },
          { id: "b", points: [points[0] ?? { x: 0, y: 0 }, { x: 5, y: 0 }], tone: "sky" },
        ]}
        max={200}
        ticks={["2026", "2027"]}
      />,
    );
    expect(screen.getByRole("img", { name: "Owed" })).toBeDefined();
    expect(path(container, "a")).toBe("M0.00 50.00 L50.00 75.00 L100.00 100.00");
    // Half as long, so it ends halfway across the same scale.
    expect(path(container, "b")).toBe("M0.00 50.00 L50.00 100.00");
    for (const words of ["£100", "£50", "£0", "2026", "2027"]) {
      expect(screen.getAllByText(words).length).toBeGreaterThan(0);
    }
  });

  it("writes a mark over its point, or under it when asked", () => {
    render(
      <LineChart label="Owed" lines={[{ id: "a", points, tone: "teal" }]} max={200} ticks={[]} />,
    );
    expect(Number(screen.getByText("£100").getAttribute("dy"))).toBeLessThan(0);
    expect(Number(screen.getByText("£50").getAttribute("dy"))).toBeGreaterThan(0);
  });

  it("holds each amount until the next when it steps, from a scale that need not start at 0", () => {
    const { container } = render(
      <LineChart
        label="Left over"
        lines={[{ id: "a", points, tone: "teal" }]}
        max={150}
        min={-50}
        step
        ticks={["Dec", "Nov"]}
      />,
    );
    expect(path(container, "a")).toBe("M0.00 25.00 H50.00 V50.00 H100.00 V75.00");
  });
});
