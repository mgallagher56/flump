import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import type { ValueBarsProps } from "~/features/charts/components/ValueBars/ValueBars";
import { YearBars } from "./YearBars";

// The drawing needs a real size, which only the stories have: here, what it is asked to draw.
vi.mock("~/features/charts/components/ValueBars/ValueBars", () => ({
  ValueBars: ({ bars, amounts, seriesName }: ValueBarsProps) => (
    <ul aria-label={seriesName}>
      {bars.map((bar) => (
        <li key={bar.id}>{[bar.label, bar.note, bar.name, amounts.whole(bar.value)].join("|")}</li>
      ))}
    </ul>
  ),
}));

it("draws net worth for each year in order, naming the month an unfinished one stops at", () => {
  render(
    <YearBars
      years={[
        { year: 2025, month: "2025-12", netWorth: -900, comparison: null, isCurrent: false },
        { year: 2026, month: "2026-10", netWorth: 7100, comparison: null, isCurrent: true },
      ]}
    />,
  );
  expect(screen.getByRole("list", { name: "Net worth" })).toBeDefined();
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "2025||2025|-£900",
    "2026|to Oct|2026 so far|£7,100",
  ]);
});
