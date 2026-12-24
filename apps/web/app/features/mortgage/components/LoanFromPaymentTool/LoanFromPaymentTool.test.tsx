import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { LoanFromPaymentTool } from "./LoanFromPaymentTool";

const noop = {
  onMonthlyPaymentChange: vi.fn(),
  onAnnualRateChange: vi.fn(),
  onTermYearsChange: vi.fn(),
  onDepositChange: vi.fn(),
  onBuyingCostsChange: vi.fn(),
};

describe("LoanFromPaymentTool", () => {
  it("computes the hand-worked loan at £1,000/mo, 4.5%, 25 years and deposit LTV", () => {
    // £1,000 at 4.5% over 25 years = £179,910.32 -> ~£180,000.
    // With £30,000 deposit: property price ~£210,000, LTV 86%.
    render(
      <LoanFromPaymentTool
        annualRatePct={4.5}
        buyingCostsGbp={null}
        depositGbp={30_000}
        monthlyPaymentGbp={1000}
        referenceDate={new Date("2026-11-21T00:00:00Z")}
        termYears={25}
        {...noop}
      />,
    );

    const text = screen.getByTestId("loan-from-payment-result").textContent ?? "";
    expect(text).toContain("~£180,000");
    expect(text).toContain("With a £30,000 deposit");
    expect(text).toContain("Property price ~£210,000, loan to value 86%");
  });

  it("shows a part-year term to two decimals in the note and the term pill", () => {
    // 235 months / 12 = 19.58333... years, shown as 19.58 (en-GB, at most 2 decimals).
    render(
      <LoanFromPaymentTool
        annualRatePct={4.5}
        buyingCostsGbp={null}
        depositGbp={null}
        monthlyPaymentGbp={1000}
        referenceDate={new Date("2026-11-21T00:00:00Z")}
        termYears={235 / 12}
        {...noop}
      />,
    );
    const text = screen.getByTestId("loan-from-payment-result").textContent ?? "";
    expect(text).toContain("repayment mortgage over 19.58 years");
    expect(text).not.toContain("19.583");
    expect(
      (screen.getByRole("textbox", { name: "Term in years input" }) as HTMLInputElement).value,
    ).toBe("19.58");
  });

  it("uses the LTV default rate range when deposit is set and rate is empty", () => {
    render(
      <LoanFromPaymentTool
        annualRatePct={null}
        buyingCostsGbp={null}
        depositGbp={50_000}
        monthlyPaymentGbp={1000}
        referenceDate={new Date("2026-11-21T00:00:00Z")}
        termYears={25}
        {...noop}
      />,
    );

    expect(
      screen.getByText(/Assumption: rates seen in November 2026 for this loan to value/),
    ).not.toBeNull();
    expect(screen.queryByTestId("stale-rate-notice")).toBeNull();
    expect(screen.getByTestId("loan-from-payment-result").textContent).toContain("~£");
  });

  it("shows the stale notice when referenceDate is more than 6 months after November 2026", () => {
    render(
      <LoanFromPaymentTool
        annualRatePct={null}
        buyingCostsGbp={null}
        depositGbp={50_000}
        monthlyPaymentGbp={1000}
        referenceDate={new Date("2027-07-01T00:00:00Z")}
        termYears={25}
        {...noop}
      />,
    );

    expect(screen.getByTestId("stale-rate-notice").textContent).toContain(
      "These rates are from November 2026, more than six months ago. You can type a current rate.",
    );
  });

  it("subtracts buying costs from deposit", () => {
    render(
      <LoanFromPaymentTool
        annualRatePct={4.5}
        buyingCostsGbp={5000}
        depositGbp={35_000}
        monthlyPaymentGbp={1000}
        referenceDate={new Date("2026-11-21T00:00:00Z")}
        termYears={25}
        {...noop}
      />,
    );

    expect(screen.getByTestId("loan-from-payment-result").textContent).toContain(
      "With a £30,000 deposit",
    );
  });

  it("takes the estimated stamp duty off the deposit once the tax answers are in (E39 S1c)", () => {
    // 0% over 25 years: £750 x 300 = £225,000 loan. Deposit £27,500.
    // Without tax: price 225,000 + 27,500 = £252,500 -> ~£253,000; LTV 225,000 / 252,500 = 89.1% -> 89%.
    // With SDLT (England, not first-time): the largest price with price + tax <= £252,500 is
    // £250,000 (2% x 125,000 = £2,500 tax) -> ~£250,000; LTV 225,000 / 250,000 = 90%.
    const props = {
      annualRatePct: 0,
      buyingCostsGbp: null,
      depositGbp: 27_500,
      monthlyPaymentGbp: 750,
      referenceDate: new Date("2026-11-21T00:00:00Z"),
      termYears: 25,
      ...noop,
    };
    const { rerender } = render(<LoanFromPaymentTool {...props} />);
    const text = () => screen.getByTestId("loan-from-payment-result").textContent ?? "";
    expect(text()).toContain("Property price ~£253,000, loan to value 89%");

    rerender(
      <LoanFromPaymentTool
        {...props}
        propertyTax={{ jurisdiction: "ENGLAND_NI", isFirstTimeBuyer: false }}
      />,
    );
    expect(text()).toContain("~£225,000");
    expect(text()).toContain("Property price ~£250,000, loan to value 90%");
  });

  it("shows empty prompt when neither rate nor deposit is provided", () => {
    render(
      <LoanFromPaymentTool
        annualRatePct={null}
        buyingCostsGbp={null}
        depositGbp={null}
        monthlyPaymentGbp={1000}
        referenceDate={new Date("2026-11-21T00:00:00Z")}
        termYears={25}
        {...noop}
      />,
    );

    expect(screen.getByTestId("loan-from-payment-result").textContent).toContain(
      "Enter an interest rate or add a deposit to see an estimated loan.",
    );
  });

  it("toggles deposit and buying costs inputs behind the chevron button", () => {
    render(
      <LoanFromPaymentTool
        annualRatePct={4.5}
        buyingCostsGbp={null}
        depositGbp={null}
        monthlyPaymentGbp={1000}
        referenceDate={new Date("2026-11-21T00:00:00Z")}
        termYears={25}
        {...noop}
      />,
    );

    expect(screen.queryByLabelText("Deposit")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Deposit and buying costs/ }));
    expect(screen.getByLabelText("Deposit")).not.toBeNull();
    expect(screen.getByLabelText("Other buying costs")).not.toBeNull();
  });

  it("keeps the monthly payment slider's top fixed whatever the payment is", () => {
    const tops = [1000, 4000, 9000].map((monthlyPaymentGbp) => {
      const { unmount } = render(
        <LoanFromPaymentTool
          annualRatePct={4.5}
          buyingCostsGbp={null}
          depositGbp={null}
          monthlyPaymentGbp={monthlyPaymentGbp}
          referenceDate={new Date("2026-11-21T00:00:00Z")}
          termYears={25}
          {...noop}
        />,
      );
      const slider = screen.getByRole("slider", { name: "Monthly payment" });
      const top = slider.getAttribute("aria-valuemax");
      expect(slider.getAttribute("aria-valuenow")).toBe(String(monthlyPaymentGbp));
      unmount();
      return top;
    });
    expect(tops).toEqual(["10000", "10000", "10000"]);
  });
});
