import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { DashboardKpiStrip, LEFT_OVER_CAPTION, stripShowsDebt } from "./DashboardKpiStrip";
import type { DashboardKpiStripProps } from "./DashboardKpiStrip";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const base: DashboardKpiStripProps = {
  monthlySurplus: 1500,
  totalOwed: null,
  pensionPot: 30_000,
};

const renderStrip = (overrides: Partial<DashboardKpiStripProps> = {}) =>
  render(
    <MemoryRouter>
      <DashboardKpiStrip {...base} {...overrides} />
    </MemoryRouter>,
  );

describe("DashboardKpiStrip", () => {
  it("shows two figures, left over and the pension pots, when there is no debt (N1 4)", () => {
    const { container } = renderStrip();
    expect(screen.getByText("Left over each month")).toBeTruthy();
    expect(screen.getByText("£1,500")).toBeTruthy();
    // Breathing room belongs to Budget (P6), so the strip keeps to two cards.
    expect(screen.queryByText(/months of cover/i)).toBeNull();
    expect(container.querySelectorAll('[data-figure="budget.surplus"]')).toHaveLength(1);
    expect(screen.getByText("Pension pots")).toBeTruthy();
    expect(screen.queryByText(/net worth/i)).toBeNull();
    expect(container.textContent).not.toContain("+");
  });

  it("shows what you owe instead of the pension when there is debt", () => {
    renderStrip({ totalOwed: 8000 });
    expect(screen.getByText("What you owe")).toBeTruthy();
    expect(screen.getByText("£8,000")).toBeTruthy();
    expect(screen.queryByText("Pension pots")).toBeNull();
    expect(stripShowsDebt(8000)).toBe(true);
    expect(stripShowsDebt(0)).toBe(false);
  });

  it("calls a shortfall short in the usual colour, with no minus sign", () => {
    // The label says it is short, so no minus says it again, as Budget's hero (Marc, 16 Dec 2026).
    const { container } = renderStrip({ monthlySurplus: 250, short: true });
    expect(screen.getByText("Short each month")).toBeTruthy();
    const figure = container.querySelector('[data-figure="budget.surplus"]');
    expect(figure?.textContent).toBe("£250");
    expect(figure?.innerHTML).not.toMatch(/danger|positive/);
  });

  it("replaces the strip with one prompt when there is no budget", () => {
    renderStrip({ monthlySurplus: null });
    expect(screen.getByText("Add your budget to see what is left over each month")).toBeTruthy();
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it('keeps to the one known figure, with no "Not set" card, when there is no pension or debt', () => {
    renderStrip({ pensionPot: null });
    expect(screen.getByText("Left over each month")).toBeTruthy();
    expect(screen.queryByText("Pension pots")).toBeNull();
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it("shows the budget income and asks for spending when the budget has income only", () => {
    const { container } = renderStrip({ monthlySurplus: null, incomeOnly: 2085 });
    expect(screen.getByText("Income in your budget")).toBeTruthy();
    expect(container.querySelector('[data-figure="budget.income"]')?.textContent).toBe("£2,085");
    const link = screen.getByRole("link", {
      name: "Add your spending to see what is left over each month",
    });
    expect(link.getAttribute("href")).toBe("/app/budget");
    // Never "left over" as income minus nothing, and never the no-budget prompt.
    expect(screen.queryByText(/Left over each month/)).toBeNull();
    expect(container.querySelector('[data-figure="budget.surplus"]')).toBeNull();
    expect(screen.queryByText("Add your budget to see what is left over each month")).toBeNull();
    expect(screen.getByText("Pension pots")).toBeTruthy();
  });

  it("gives every card one plain caption", () => {
    renderStrip();
    expect(screen.getByText("From your budget")).toBeTruthy();
    expect(screen.getByText("From your accounts")).toBeTruthy();
    renderStrip({ totalOwed: 8000 });
    expect(screen.getByText("Cards, loans and overdrafts")).toBeTruthy();
  });
});

describe("<DashboardKpiStrip /> leaves-out caption", () => {
  it("says what left over leaves out in place of the plain caption", () => {
    renderStrip({
      monthlySurplus: 400,
      leavesOut:
        "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
    });
    expect(
      screen.getByText(
        "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
      ),
    ).toBeDefined();
    expect(screen.queryByText(LEFT_OVER_CAPTION)).toBeNull();
  });

  it("renders FigureWorking on both strip cards when firstWorking and secondWorking are provided", () => {
    renderStrip({
      firstWorking: {
        kind: "sum",
        figureLabel: "left over each month",
        parts: [
          { labelKey: "in", label: "money in", sign: "+", amount: 3000 },
          { labelKey: "out", label: "going out", sign: "-", amount: 1500 },
        ],
        total: 1500,
      },
      secondWorking: {
        kind: "sum",
        figureLabel: "pension pots",
        parts: [{ labelKey: "p1", label: "Workplace", sign: "+", amount: 30_000 }],
        total: 30_000,
      },
    });
    expect(
      screen
        .getByRole("button", { name: "How left over each month is worked out" })
        .getAttribute("data-working-id"),
    ).toBe("home-left-over-working");
    expect(
      screen
        .getByRole("button", { name: "How pension pots is worked out" })
        .getAttribute("data-working-id"),
    ).toBe("home-pension-pots-working");
  });
});
