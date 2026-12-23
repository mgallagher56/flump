import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { DebtBorrowingPreview, debtFreeDateText } from "./DebtBorrowingPreview";

const AS_OF = new Date("2026-11-01T12:00:00Z");

// Worked by hand from the sample households (packages/finance-engine/src/sample-households/).
// Monthly rates: 22.9% / 12 = 1.9083% on the cards, 6.9% / 12 = 0.575% on the loan.
//
// renter (renter.ts): a credit card of 1,000 at 22.9% APR, 40 a month, and no other debt. No
//   mortgage, so no mortgage section.
//   debt-free date, measured from AS_OF (1 November 2026): the card clears in
//   -ln(1 - 0.019083 x 1,000 / 40) / ln(1.019083) = 0.6483 / 0.018903 = 34.3, so 35 months;
//   month 35 after November 2026 is October 2029.
//
// homeowner (homeowner.ts):
//   credit card 1,200 at 22.9% APR, 40 a month; personal loan 4,800 at 6.9% APR, 150 a month.
//   mortgage 155,000 at 4.19%, fixed rate ending 30 September 2028, which is after AS_OF.
//   debt-free date at 40 + 150 = 190 a month, a cleared debt's payment moved to the next:
//   - the loan clears in -ln(1 - 0.00575 x 4,800 / 150) / ln(1.00575) = 0.2033 / 0.005734 = 35.5,
//     so 36 months; the card alone would take -ln(1 - 0.019083 x 1,200 / 40) / 0.018903 = 45;
//   - the card after 36 months at 40 owes 1,200 x 1.019083^36 - 40 x (1.019083^36 - 1) / 0.019083
//     = 2,370.0 - 2,043.6 = about 326; at 190 a month, 326 x 1.0191 - 190 = 142 after month 37,
//     cleared in month 38 (whether the loan's spare 80 in month 36 moves across or not);
//   - month 38 after November 2026 is January 2030.
describe("DebtBorrowingPreview", () => {
  it("measures from the samples' month when no date is given, whatever the clock says", () => {
    // SAMPLE_AS_OF is 15 November 2026: the renter's card clears in October 2029 (worked above),
    // the date the marketing journey shows, not a month that moves with the clock.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-06-10T12:00:00Z") });
    try {
      render(<DebtBorrowingPreview household="renter" id="db-default" />);
      const date = within(screen.getByTestId("db-default-debt-free-date"));
      expect(date.getByText("October 2029")).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the renter's card and no mortgage section", () => {
    const { container } = render(<DebtBorrowingPreview asOf={AS_OF} household="renter" id="db" />);

    const card = within(screen.getByTestId("db-cards-and-loans-sample-renter-card"));
    expect(card.getByText("Credit card")).toBeDefined();
    expect(card.getByText("22.9% APR")).toBeDefined();
    expect(card.getByText("£1,000")).toBeDefined();
    // The card clears in October 2029.
    const date = within(screen.getByTestId("db-debt-free-date"));
    expect(date.getByText("October 2029")).toBeDefined();
    expect(screen.queryByTestId("db-mortgage")).toBeNull();
    expect(container.textContent).not.toMatch(/mortgage|student loan|Not set/i);
  });

  it("shows the homeowner's card, loan, debt-free date and mortgage", () => {
    render(<DebtBorrowingPreview asOf={AS_OF} household="homeowner" id="db-owner" />);

    const card = within(screen.getByTestId("db-owner-cards-and-loans-sample-homeowner-card"));
    expect(card.getByText("Credit card")).toBeDefined();
    expect(card.getByText("22.9% APR")).toBeDefined();
    expect(card.getByText("£1,200")).toBeDefined();

    const loan = within(screen.getByTestId("db-owner-cards-and-loans-sample-homeowner-loan"));
    expect(loan.getByText("Personal loan")).toBeDefined();
    expect(loan.getByText("6.9% APR")).toBeDefined();
    expect(loan.getByText("£4,800")).toBeDefined();

    const date = within(screen.getByTestId("db-owner-debt-free-date"));
    expect(date.getByText("Estimated debt-free date")).toBeDefined();
    expect(date.getByText("January 2030")).toBeDefined();

    const mortgage = within(screen.getByTestId("db-owner-mortgage-sample-homeowner-mortgage"));
    expect(mortgage.getByText("Residential mortgage")).toBeDefined();
    expect(mortgage.getByText("4.19% interest, fixed until September 2028")).toBeDefined();
    expect(mortgage.getByText("£155,000")).toBeDefined();
  });

  it("leaves out the fixed rate once it has ended", () => {
    render(
      <DebtBorrowingPreview
        asOf={new Date("2028-10-01T12:00:00Z")}
        household="homeowner"
        id="db-later"
      />,
    );
    const mortgage = within(screen.getByTestId("db-later-mortgage-sample-homeowner-mortgage"));
    expect(mortgage.getByText("4.19% interest")).toBeDefined();
  });

  it("carries no judgement of a rate", () => {
    const { container } = render(
      <DebtBorrowingPreview asOf={AS_OF} household="homeowner" id="db-copy" />,
    );
    expect(container.textContent).not.toMatch(/high|expensive|warning|danger|only|just/i);
  });

  it("puts every figure in tabular numbers", () => {
    render(<DebtBorrowingPreview household="homeowner" id="db-nums" />);
    for (const figure of screen.getAllByText(/£/)) {
      expect(figure.className).toMatch(/tabular-nums|fv-num_tabular-nums/);
    }
  });

  it("says 'Not set' only when a rate is missing, and says in words when minimums never clear the debts", () => {
    expect(debtFreeDateText({ debtFreeDate: "March 2029", debts: [{ apr: 20 }] })).toBe(
      "March 2029",
    );
    expect(debtFreeDateText({ debtFreeDate: null, debts: [{ apr: 20 }, { apr: undefined }] })).toBe(
      "Not set",
    );
    // As the engine gives a debt with no saved rate: 0, marked not known.
    expect(debtFreeDateText({ debtFreeDate: null, debts: [{ apr: 0, aprKnown: false }] })).toBe(
      "Not set",
    );
    expect(debtFreeDateText({ debtFreeDate: null, debts: [{ apr: 20 }] })).toBe(
      "Not paid off at minimum payments",
    );
    expect(debtFreeDateText(null)).toBe("Not set");
  });
});
