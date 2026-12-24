import { calculateUKTax, compareExpensesWithAllowance } from "@flump/finance-engine";
import type { TaxRecordFields } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { AllowanceComparison } from "./AllowanceComparison";

const selfEmployed = (grossIncome: number, recordedExpenses: number) =>
  compareExpensesWithAllowance({
    source: "self-employed",
    taxYear: "2026/27",
    grossIncome,
    recordedExpenses,
  });

const rentalRecord = (
  category: string,
  type: TaxRecordFields["type"],
  amount: number,
): TaxRecordFields => ({
  id: `${category}-${amount}`,
  type,
  source: "rental",
  category,
  name: category,
  amount,
  frequency: "annual",
  date: "2026-04-06",
  endDate: "2027-04-05",
  notes: null,
});

/** The section starts closed (it is supplementary): open it by its title. */
const openSection = () =>
  fireEvent.click(
    screen.getByRole("button", { name: /^Expenses and the (trading|property) allowance/ }),
  );

describe("<AllowanceComparison />", () => {
  // The open state is remembered per device: each test starts from the default.
  beforeEach(() => localStorage.clear());

  it("starts closed with its rule under its title, and opens on a press", () => {
    render(
      <AllowanceComparison allowanceUsedInEstimate={1000} comparison={selfEmployed(12_000, 250)} />,
    );
    const toggle = screen.getByRole("button", { name: /^Expenses and the trading allowance/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("allowance-self-employed").textContent).toContain(
      "You can deduct the expenses you have recorded or the trading allowance, not both.",
    );
    expect(screen.queryAllByRole("term")).toHaveLength(0);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("term")).toHaveLength(2);
  });

  it("starts open while the estimate is unknown, so the prompt for what is missing shows", () => {
    render(
      <AllowanceComparison
        allowanceUsedInEstimate={null}
        comparison={selfEmployed(12_000, 250)}
        unknownEstimate={<span>Add your salary to see the estimate.</span>}
      />,
    );
    expect(
      screen
        .getByRole("button", { name: /^Expenses and the trading allowance/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(screen.getByText("Add your salary to see the estimate.")).toBeDefined();
  });

  it("stays open while the estimate is unknown, even when closed here before", () => {
    const { unmount } = render(
      <AllowanceComparison allowanceUsedInEstimate={1000} comparison={selfEmployed(12_000, 250)} />,
    );
    openSection();
    openSection();
    unmount();
    render(
      <AllowanceComparison
        allowanceUsedInEstimate={null}
        comparison={selfEmployed(12_000, 250)}
        unknownEstimate={<span>Add your salary to see the estimate.</span>}
      />,
    );
    expect(
      screen
        .getByRole("button", { name: /^Expenses and the trading allowance/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("shows the recorded expenses and the trading allowance side by side", () => {
    render(
      <AllowanceComparison allowanceUsedInEstimate={1000} comparison={selfEmployed(12_000, 250)} />,
    );
    openSection();
    expect(
      screen.getByRole("heading", { name: /^Expenses and the trading allowance/ }),
    ).toBeDefined();
    expect(screen.getByTestId("allowance-self-employed").id).toBe("allowance-self-employed");
    const terms = screen.getAllByRole("term").map((t) => t.textContent);
    expect(terms).toEqual(["Expenses you have recorded", "Trading allowance"]);
    expect(screen.getByText("£250")).toBeDefined();
    expect(screen.getByText("£1,000")).toBeDefined();
    expect(
      screen.getByText(
        "The trading allowance is larger than the expenses you have recorded. Your Self Assessment estimate compares the two deductions and uses the trading allowance, which is larger.",
      ),
    ).toBeDefined();
    expect(
      screen.getByText("The allowance replaces your expenses. It is not added to them."),
    ).toBeDefined();
  });

  it("says when the recorded expenses are larger and the estimate uses them", () => {
    const { container } = render(
      <AllowanceComparison allowanceUsedInEstimate={0} comparison={selfEmployed(20_000, 3500)} />,
    );
    expect(container.textContent).toContain(
      "The expenses you have recorded are larger than the trading allowance. Your Self Assessment estimate compares the two deductions and uses the expenses you have recorded, which is larger.",
    );
  });

  it("limits the allowance to the income and says the income is covered in full", () => {
    const { container } = render(
      <AllowanceComparison allowanceUsedInEstimate={600} comparison={selfEmployed(600, 0)} />,
    );
    expect(container.textContent).toContain(
      "Limited to your income because it is below the allowance of",
    );
    expect(container.textContent).toContain(
      "Income of £1,000 or less is covered in full by the allowance. You usually do not need to report it. HMRC still asks you to keep records.",
    );
  });

  it("for rental, names the property allowance, the share and the finance cost rule", () => {
    const comparison = compareExpensesWithAllowance({
      source: "rental",
      taxYear: "2026/27",
      grossIncome: 12_000,
      recordedExpenses: 600,
      financeCosts: 4000,
      ownershipSharePct: 50,
    });
    const { container } = render(
      <AllowanceComparison
        allowanceUsedInEstimate={0}
        comparison={comparison}
        ownershipSharePct={50}
      />,
    );
    expect(container.textContent).toContain("These figures are your 50% share of the property.");
    expect(container.textContent).toContain(
      "Your Self Assessment estimate compares the total tax each way and uses the expenses you have recorded, which gives the lower total.",
    );
    expect(container.textContent).toContain("Mortgage interest is not in these expenses.");
    openSection();
    fireEvent.click(screen.getByRole("button", { name: /Who cannot use the property allowance/ }));
    expect(screen.getByText(/Rent a Room Scheme/)).toBeDefined();
    expect(screen.getByText(/tax reduction for finance costs/)).toBeDefined();
  });

  it("for rental, says plainly when the total tax is the same either way", () => {
    // No salary, a 50% share of 6,000 rent and 200 expenses. Own share: rent 3,000, expenses 100.
    // With expenses the profit is 2,900; with the allowance it is 2,000. Both are under the
    // personal allowance of 12,570, so the tax is 0 either way. The engine keeps the expenses
    // on a tie (propertyRoutesTie true, propertyAllowanceUsed 0).
    const result = calculateUKTax(
      "2026/27",
      [
        rentalRecord("rental_income", "income", 6000),
        rentalRecord("repairs_maintenance", "expense", 200),
      ],
      0,
      50,
    );
    expect(result.propertyRoutesTie).toBe(true);
    expect(result.propertyAllowanceUsed).toBe(0);
    const comparison = compareExpensesWithAllowance({
      source: "rental",
      taxYear: "2026/27",
      grossIncome: result.rentalIncomeGross,
      recordedExpenses: result.rentalExpensesExclInterest,
      financeCosts: result.rentalMortgageInterest,
      ownershipSharePct: 50,
    });
    const { container } = render(
      <AllowanceComparison
        allowanceUsedInEstimate={result.propertyAllowanceUsed}
        comparison={comparison}
        ownershipSharePct={50}
        routesTie={result.propertyRoutesTie}
      />,
    );
    expect(container.textContent).toContain(
      "The total tax is the same either way. Your Self Assessment estimate uses the expenses you have recorded.",
    );
    expect(container.textContent).not.toContain("lower total");
  });

  it("leaves out the full-relief line when the estimate deducts the expenses", () => {
    // Income 800, expenses 900. The usable allowance is capped at the income: 800. Expenses of
    // 900 are larger, so the estimate deducts them (tradingAllowanceUsed 0). The income is under
    // 1,000, but it is not covered by the allowance in this estimate.
    const comparison = selfEmployed(800, 900);
    expect(comparison.withinFullRelief).toBe(true);
    const { container } = render(
      <AllowanceComparison allowanceUsedInEstimate={0} comparison={comparison} />,
    );
    expect(container.textContent).not.toContain("covered in full");
    expect(container.textContent).toContain(
      "The expenses you have recorded are larger than the trading allowance. Your Self Assessment estimate compares the two deductions and uses the expenses you have recorded, which is larger.",
    );
  });

  it("lists who cannot use the trading allowance and links to GOV.UK in a new tab", () => {
    render(
      <AllowanceComparison allowanceUsedInEstimate={1000} comparison={selfEmployed(5000, 100)} />,
    );
    openSection();
    fireEvent.click(screen.getByRole("button", { name: /Who cannot use the trading allowance/ }));
    expect(screen.getByText("Income from a partnership you are a partner in.")).toBeDefined();
    const link = screen.getByRole("link", { name: /on GOV.UK/ });
    expect(link.getAttribute("href")).toBe(
      "https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income",
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("gives no advice and no judgement colour", () => {
    const { container } = render(
      <AllowanceComparison allowanceUsedInEstimate={1000} comparison={selfEmployed(5000, 100)} />,
    );
    expect(container.textContent).not.toMatch(/you should|better|\bsave\b/i);
    expect(container.innerHTML).not.toMatch(/positive|danger/);
  });
});
