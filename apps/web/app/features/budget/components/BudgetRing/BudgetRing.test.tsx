import { budgetRingSlices } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BudgetRing } from "./BudgetRing";
import type { BudgetRingProps } from "./BudgetRing";

const slices = budgetRingSlices(
  [
    { key: "housing", total: 500, notSet: false },
    { key: "bills", total: 300, notSet: false },
    { key: "other", total: 200, notSet: false },
  ],
  1000,
);

const renderRing = (props: Partial<BudgetRingProps> = {}) => {
  const onChoose = vi.fn();
  render(
    <BudgetRing
      chosen={null}
      goingOut={1000}
      nameFor={(key) => `Name of ${key}`}
      slices={slices ?? []}
      onChoose={onChoose}
      {...props}
    />,
  );
  return onChoose;
};

const arc = (key: string) => screen.getByTestId(`budget-ring-slice-${key}`);
const middle = () =>
  [...screen.getByTestId("budget-ring-middle").children].map((p) => p.textContent);

describe("BudgetRing", () => {
  it("shows going out a month in the middle while no slice is chosen", () => {
    renderRing();
    expect(middle()).toEqual(["Going out", "£1,000", "a month"]);
    // The Going out card and the list say it all, so a screen reader skips the ring.
    expect(screen.getByTestId("budget-ring").getAttribute("aria-hidden")).toBe("true");
  });

  it("shows the chosen slice's name, amount and share, and only it is thicker", () => {
    renderRing({ chosen: "bills" });
    expect(middle()).toEqual(["Name of bills", "£300", "30% of going out"]);
    expect(arc("bills").getAttribute("stroke-width")).toBe("29");
    expect(arc("housing").getAttribute("stroke-width")).toBe("20");
  });

  it("draws each slice to its share, less the gap, one after another", () => {
    renderRing();
    // The radius is (236 - 29) / 2 = 103.5, so the ring is 207 pi = 650.31 long. Bills is 30%:
    // 195.09, less 3 = 192.09, and starts at half way, 325.15, plus half a gap = 326.65.
    expect(Number(arc("bills").getAttribute("stroke-dasharray")?.split(" ")[0])).toBeCloseTo(
      192.09,
      1,
    );
    expect(Number(arc("bills").getAttribute("stroke-dashoffset"))).toBeCloseTo(-326.65, 1);
  });

  it("gives each slice its category's colour", () => {
    renderRing();
    expect(["housing", "bills", "other"].map((k) => arc(k).getAttribute("data-tile-tone"))).toEqual(
      ["teal", "violet", "slate"],
    );
  });

  it("says which slice was pressed", () => {
    const onChoose = renderRing();
    fireEvent.click(screen.getByTestId("budget-ring-hit-other"));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith("other");
  });
});
