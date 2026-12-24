import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import type { HomeCardLineView } from "../../homeCardLines";
import { HomeLineGraph } from "./HomeLineGraph";

const LINE: HomeCardLineView = {
  summary: "Savings and investments from £9,800 in September 2026 to £12,480 now.",
  estimate: "£16,048 in Dec 2027",
  notes: [],
  colour: "sage",
  ticks: [0, 20, 100],
  labels: [
    { text: "£9.8k", row: "amount", x: 0, hideBelow: "5.25rem" },
    { text: "Now", row: "month", x: 20, hideBelow: "11.75rem" },
    { text: "Dec 2027", row: "month", x: 100, hideBelow: "3.5rem" },
  ],
  recorded: [
    [0, 100],
    [20, 57],
  ],
  ahead: [
    [20, 57],
    [100, 0],
  ],
  checkedIn: true,
};

const draw = (line: Partial<HomeCardLineView> = {}) => {
  render(<HomeLineGraph id="graph" line={{ ...LINE, ...line }} />);
  const root = screen.getByTestId("graph");
  return {
    points: (name: string) =>
      root.querySelector(`[data-line="${name}"]`)?.getAttribute("points") ?? null,
    label: (text: string) => {
      const el = screen.getByText(text);
      return ["data-row", "x", "text-anchor"].map((a) => el.getAttribute(a));
    },
    dot: root.querySelector("[data-now]"),
    ticks: Array.from(root.querySelectorAll("[data-tick]")).map((t) => t.getAttribute("x1")),
  };
};

describe("HomeLineGraph", () => {
  it("draws the recorded months, then the estimate from the same point", () => {
    const { points, dot, ticks } = draw();
    expect(points("recorded")).toBe("0,100 20,57");
    expect(points("estimate")).toBe("20,57 100,0");
    expect(dot?.getAttribute("cx")).toBe("20%");
    expect(dot?.getAttribute("cy")).toBe("57%");
    expect(ticks).toEqual(["0%", "20%", "100%"]);
  });

  it("writes each label at its place, ending inside the panel", () => {
    const { label } = draw();
    expect(label("£9.8k")).toEqual(["amount", "0%", "start"]);
    expect(label("Now")).toEqual(["month", "20%", "middle"]);
    expect(label("Dec 2027")).toEqual(["month", "100%", "end"]);
  });

  it("is one picture with its sentence for a screen reader", () => {
    draw();
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img", { name: LINE.summary })).toBeTruthy();
  });

  it("opens the dot until this month's check-in is done", () => {
    expect(draw({ checkedIn: false }).dot?.getAttribute("data-now")).toBe("open");
  });

  it("fills the dot once it is", () => {
    expect(draw().dot?.getAttribute("data-now")).toBe("recorded");
  });

  it("draws the estimate alone from the left when there is no history", () => {
    const { points, dot } = draw({
      recorded: [[0, 100]],
      ahead: [
        [0, 100],
        [100, 0],
      ],
    });
    expect(points("recorded")).toBeNull();
    expect(points("estimate")).toBe("0,100 100,0");
    expect(dot?.getAttribute("cx")).toBe("0%");
  });

  it("ends at now when there is no estimate", () => {
    const { points, dot } = draw({
      recorded: [
        [0, 100],
        [100, 0],
      ],
      ahead: [],
    });
    expect(points("estimate")).toBeNull();
    expect(points("recorded")).toBe("0,100 100,0");
    expect(dot?.getAttribute("cx")).toBe("100%");
  });
});
