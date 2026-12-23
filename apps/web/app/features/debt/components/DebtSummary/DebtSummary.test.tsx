import { fireEvent } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { DebtSummary } from "./DebtSummary";
import type { DebtSummaryProps } from "./DebtSummary";

const props: DebtSummaryProps = {
  totalDebt: 8400,
  debtCount: 2,
  monthlyMinimumTotal: 210,
  debtFreeDate: "August 2028",
};

describe("<DebtSummary />", () => {
  test("puts the saved total in the hero and the estimated date first in the strip", () => {
    const { container, getByText } = customRender(<DebtSummary {...props} />);
    const heroes = container.querySelectorAll("[data-tone='hero']");
    expect(heroes).toHaveLength(1);
    expect(heroes[0]?.textContent).toContain("Cards and loans");
    expect(heroes[0]?.textContent).toContain("£8,400");
    expect(heroes[0]?.textContent).not.toMatch(/estimate/i);
    expect(heroes[0]?.textContent).not.toContain("August 2028");
    expect(getByText("Debt-free date")).toBeDefined();
    expect(container.textContent).toContain("August 2028");
    expect(container.textContent).toContain("Estimate");
    expect(container.textContent).not.toContain("Interest this year");
    expect(container.textContent).toContain("£210");
  });

  test("shows a liability stored as a negative balance as a positive amount owed", () => {
    const { container } = customRender(<DebtSummary {...props} totalDebt={-8400} />);
    const hero = container.querySelector("[data-tone='hero']");
    expect(hero?.textContent).toContain("£8,400");
    expect(hero?.textContent).not.toMatch(/[-−]£|minus/);
  });

  test("a missing APR shows one prompt with one button, never 'Not set' cards", () => {
    const onAddRate = vi.fn();
    const { container, getByRole, getByText } = customRender(
      <DebtSummary {...props} missingAprCount={2} onAddRate={onAddRate} />,
    );
    expect(container.textContent).not.toContain("Not set");
    expect(container.textContent).not.toContain("August 2028");
    expect(getByText("Add the rate for 2 debts to see your debt-free date")).toBeDefined();
    fireEvent.click(getByRole("button", { name: "Add a rate" }));
    expect(onAddRate).toHaveBeenCalledTimes(1);
  });

  test("payments that never pay off the debt are stated, not projected", () => {
    const { container } = customRender(<DebtSummary {...props} payoffAchievable={false} />);
    expect(container.textContent).toContain("Not paid off");
    expect(container.textContent).not.toContain("August 2028");
  });

  test("with no workings, both strip cards keep the explain mobile shows; the hero has none", () => {
    const { getByRole, queryByRole } = customRender(<DebtSummary {...props} />);
    expect(getByRole("button", { name: "About Debt-free date" })).toBeDefined();
    // The monthly total is added up from the saved minimums (mobile's SUMMARY.payingExplain).
    expect(getByRole("button", { name: "About Paying each month" })).toBeDefined();
    expect(queryByRole("button", { name: "About Cards and loans" })).toBeNull();
  });

  test("passes plain values so every KPI value renders at the strip's one size", () => {
    const { container } = customRender(<DebtSummary {...props} />);
    expect(container.textContent).not.toContain("a month£");
    expect(container.textContent).not.toMatch(/£210\s*a month/);
  });

  test("flags estimated minimum payments in plain words", () => {
    const { container } = customRender(<DebtSummary {...props} minimumEstimated />);
    expect(container.textContent).toContain("Minimum payments, some are estimates");
  });
  test("says once, quietly, when a 0% deal's rate for after it is assumed", () => {
    const line =
      "After a 0% deal ends we assume 24.9% APR, as no rate for after the deal is saved.";
    const { container, getByText } = customRender(<DebtSummary {...props} promoRevertAssumed />);
    expect(getByText(line)).toBeDefined();
    expect(container.textContent?.split(line)).toHaveLength(2);
    // Not shown when nothing is assumed, or when no date is shown because an APR is missing.
    expect(customRender(<DebtSummary {...props} />).container.textContent).not.toContain(line);
    expect(
      customRender(<DebtSummary {...props} missingAprCount={1} promoRevertAssumed />).container
        .textContent,
    ).not.toContain(line);
  });

  test("wires FigureWorking on Cards and loans, Debt-free date and Paying each month", () => {
    const workings = {
      totalDebt: {
        kind: "sum" as const,
        figureLabel: "cards and loans",
        parts: [{ labelKey: "d1", label: "Card", sign: "+" as const, amount: 8400 }],
        total: 8400,
      },
      debtFreeDate: {
        kind: "formula" as const,
        figureLabel: "debt-free date",
        sentence: "Paying minimum payments gives August 2028.",
      },
      monthlyMinimumTotal: {
        kind: "sum" as const,
        figureLabel: "paying each month",
        parts: [{ labelKey: "d1", label: "Card", sign: "+" as const, amount: 210 }],
        total: 210,
      },
    };
    const { getByRole } = customRender(<DebtSummary {...props} workings={workings} />);
    expect(getByRole("button", { name: "How cards and loans are worked out" })).toBeDefined();
    expect(getByRole("button", { name: "How debt-free date is worked out" })).toBeDefined();
    expect(getByRole("button", { name: "How paying each month is worked out" })).toBeDefined();
  });

  test("omits Debt-free date FigureWorking when an APR is missing", () => {
    const workings = {
      totalDebt: {
        kind: "sum" as const,
        figureLabel: "cards and loans",
        parts: [{ labelKey: "d1", label: "Card", sign: "+" as const, amount: 8400 }],
        total: 8400,
      },
      debtFreeDate: {
        kind: "formula" as const,
        figureLabel: "debt-free date",
        sentence: "Paying minimum payments gives August 2028.",
      },
      monthlyMinimumTotal: {
        kind: "sum" as const,
        figureLabel: "paying each month",
        parts: [{ labelKey: "d1", label: "Card", sign: "+" as const, amount: 210 }],
        total: 210,
      },
    };
    const { queryByRole, getByText } = customRender(
      <DebtSummary {...props} missingAprCount={1} workings={workings} />,
    );
    expect(queryByRole("button", { name: "How debt-free date is worked out" })).toBeNull();
    expect(getByText("Add the rate for 1 debt to see your debt-free date")).toBeDefined();
  });

  test("pairs KPI card ids with working triggers", () => {
    const workings = {
      totalDebt: {
        kind: "sum" as const,
        figureLabel: "cards and loans",
        parts: [{ labelKey: "d1", label: "Card", sign: "+" as const, amount: 8400 }],
        total: 8400,
      },
      debtFreeDate: {
        kind: "formula" as const,
        figureLabel: "debt-free date",
        sentence: "Paying minimum payments gives August 2028.",
      },
      monthlyMinimumTotal: {
        kind: "sum" as const,
        figureLabel: "paying each month",
        parts: [{ labelKey: "d1", label: "Card", sign: "+" as const, amount: 210 }],
        total: 210,
      },
    };
    const { container } = customRender(<DebtSummary {...props} workings={workings} />);
    expect(container.querySelector('[data-working-id="debt-total-working"]')).not.toBeNull();
    expect(container.querySelector('[data-working-id="debt-free-date-working"]')).not.toBeNull();
    expect(
      container.querySelector('[data-working-id="debt-paying-monthly-working"]'),
    ).not.toBeNull();
  });
});
