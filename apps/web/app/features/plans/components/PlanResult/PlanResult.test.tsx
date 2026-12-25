import { PLAN_RESULT } from "@flump/copy/planAChange";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { planBasisFrom, planOutcome } from "../../planBasis";
import type { PlanRows } from "../../planBasis";
import {
  BUDGET_ROWS,
  CAR_CHANGE,
  EMPTY_ROWS,
  NO_SAVINGS_ROWS,
  PAY,
  PAY_STOP,
  PLAN_ROWS,
  RENT_CHANGE,
} from "../../plans.fixtures";
import { PlanResult } from "./PlanResult";

const show = (rows: PlanRows, changes: Parameters<typeof planOutcome>[1]) =>
  render(<PlanResult outcome={planOutcome(planBasisFrom(rows), changes)} />);
const termsOf = (id: string) =>
  within(screen.getByTestId(id))
    .getAllByRole("term")
    .map((term): [string | null, string | null | undefined] => [
      term.textContent,
      term.nextElementSibling?.textContent,
    ]);
const isBefore = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("<PlanResult />", () => {
  it("sets the same figures side by side, in the same words and order", () => {
    show(PLAN_ROWS, [CAR_CHANGE, RENT_CHANGE]);
    expect(termsOf("plan-yours")).toEqual([
      ["Left over", "£3,600"], // 12 x 300 = 3,600
      ["Short months", "None"],
      ["Set aside by the end", "£2,200"], // 11 x 200 = 2,200
      // 5,000 today, and 200 a month from February.
      ["Savings balance", "Lowest: £5,000 in January 2027.At the end: £7,200 in December 2027."],
      ["Breathing room at the end", "About 4 months"], // 7,200 / 1,850 essential = 3.9
    ]);
    const plan = termsOf("plan-with-plan");
    expect(plan.map(([term]) => term)).toEqual(termsOf("plan-yours").map(([term]) => term));
    expect(plan[0]?.[1]).toBe("-£1,100minus £1,100£4,700 less than your figures"); // 3,600 - 4,000 - 700 = -1,100
    expect(plan[1]?.[1]).toBe("1 month");
    expect(plan[2]?.[1]).toBe("£2,200The same as your figures");
  });

  it("labels the plan Illustration before anything else, and the person's own Estimate", () => {
    show(PLAN_ROWS, [CAR_CHANGE]);
    expect(screen.getByTestId("plan-with-plan").textContent).toMatch(/^IllustrationWith this plan/);
    expect(screen.getByTestId("plan-yours").textContent).toMatch(/^EstimateYour figures/);
  });

  it("keeps the guidance and the basis in view, once each, after the figures", () => {
    show(PLAN_ROWS, [CAR_CHANGE]);
    const notice = screen.getByRole("note", { name: "Guidance, not advice" });
    const basis = screen.getByText(PLAN_RESULT.balanceBasis);
    expect(isBefore(screen.getByTestId("plan-with-plan"), notice)).toBe(true);
    expect(isBefore(notice, basis)).toBe(true);
    expect(isBefore(basis, screen.getByTestId("plan-months"))).toBe(true);
    expect(screen.getByText(PLAN_RESULT.childrenOut)).toBeDefined();
    expect(screen.queryByTestId("plan-cover")).toBeNull();
  });

  it("says how far savings go in place of breathing room when money in stops", () => {
    show(PLAN_ROWS, [PAY_STOP]);
    expect(screen.queryByText(PLAN_RESULT.breathingRoom)).toBeNull();
    const cover = screen.getByTestId("plan-cover");
    expect(cover.textContent).toMatch(/^Illustration/);
    // 5,000 + 200 (Feb) + 300 kept a month before March; each month from March needs 2,100.
    expect(cover.textContent).toContain("Savings in Flump would cover");
    expect(cover.textContent).not.toMatch(/run out|overdraft|borrow|only|low\b|runway/i);
  });

  it("says Not set, never £0, for a balance with no savings account", () => {
    show(NO_SAVINGS_ROWS, [CAR_CHANGE]);
    const plan = new Map(termsOf("plan-with-plan"));
    expect(plan.get("Savings balance")).toBe("Not set");
    expect(plan.get("Breathing room at the end")).toBe("Not set");
  });

  it("says Not set for how far savings go with no savings account", () => {
    show(NO_SAVINGS_ROWS, [PAY_STOP]);
    expect(screen.getByTestId("plan-cover").textContent).toContain("Not set");
  });

  it("says Not set on both sides while a linked figure is not set", () => {
    show(
      {
        ...PLAN_ROWS,
        budgetEntries: BUDGET_ROWS.map((row) =>
          row.id === PAY ? { ...row, amount: 0, linkKind: "take_home" as const } : row,
        ),
      },
      [CAR_CHANGE],
    );
    for (const id of ["plan-yours", "plan-with-plan"]) {
      expect(termsOf(id).map(([, value]) => value)).toEqual(Array(5).fill("Not set"));
    }
  });

  it("says Not set for left over with no money in", () => {
    show(EMPTY_ROWS, [CAR_CHANGE]);
    expect(termsOf("plan-with-plan").slice(0, 2)).toEqual([
      ["Left over", "Not set"],
      ["Short months", "Not set"],
    ]);
  });

  it("opens both figures in each month, for the next 12 months and the 12 after", () => {
    show(PLAN_ROWS, [CAR_CHANGE]);
    fireEvent.click(screen.getByRole("button", { name: /Month by month/ }));
    const table = screen.getByRole("table", { name: "Left over in the next 12 months" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(13);
    expect(rows[0]?.textContent).toBe("MonthEstimateYour figuresIllustrationWith this plan");
    expect(rows[4]?.textContent).toBe("Apr 2027£300-£3,700minus £3,700"); // 300 - 4,000 = -3,700

    fireEvent.click(screen.getByRole("radio", { name: "Going out" }));
    expect(
      within(screen.getByRole("table", { name: /Going out/ })).getAllByRole("row")[4]?.textContent,
    ).toBe("Apr 2027£1,900£5,900");

    const later = screen.getByRole("tab", { name: "The 12 months after" });
    fireEvent.mouseDown(later, { button: 0 });
    const after = screen.getByRole("table", { name: "Going out in the 12 months after" });
    expect(within(after).getAllByRole("row")[1]?.textContent).toBe("Jan 2028£1,900£1,900");
  });
});
