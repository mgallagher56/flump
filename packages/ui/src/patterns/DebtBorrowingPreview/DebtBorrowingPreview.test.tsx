import { SAMPLE_HOUSEHOLDS } from "@flump/finance-engine";
import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { DebtBorrowingPreview, debtFreeDateText } from "./DebtBorrowingPreview";
import { debtBorrowingRoot } from "./DebtBorrowingPreview.styles";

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

const renter = SAMPLE_HOUSEHOLDS.renter;
type Accounts = typeof renter.fixture.accounts;

/** Shows the renter with other accounts; the sample is put back after each test. */
const showRenter = (accounts: Accounts, className?: string) => {
  SAMPLE_HOUSEHOLDS.renter = { ...renter, fixture: { ...renter.fixture, accounts } };
  return render(
    <DebtBorrowingPreview asOf={AS_OF} className={className} household="renter" id="db" />,
  );
};
/** A row's name, rate and figure. */
const row = (section: string, id: string) => {
  const [words, figure] = screen.getByTestId(`db-${section}-${id}`).children;
  return [...(words?.children ?? []), figure].map((el) => el?.textContent);
};
const current: Accounts[number] = { id: "c", name: "Everyday", type: "Current", balance: 900 };

describe("DebtBorrowingPreview, other households", () => {
  afterEach(() => {
    SAMPLE_HOUSEHOLDS.renter = renter;
  });

  it("shows no section for a household that owes nothing", () => {
    showRenter([current]);
    expect(screen.queryAllByRole("heading")).toHaveLength(0);
  });

  it("names a debt with a bank's name by its own type", () => {
    showRenter([
      current,
      {
        id: "d",
        name: "Barclays card",
        type: "Credit Card",
        balance: 500,
        interestRate: 19.996,
        monthlyContribution: 40,
      },
    ]);
    expect(row("cards-and-loans", "d")).toEqual(["Credit card", "20% APR", "£500"]);
  });

  it("says a rate that was never saved is not set, never 0%", () => {
    showRenter([
      { id: "d", name: "Store card", type: "Credit Card", balance: 500, monthlyContribution: 40 },
    ]);
    expect(row("cards-and-loans", "d")).toEqual(["Store card", "APR: Not set", "£500"]);
  });

  it("gives each of two mortgages its own fixed rate end", () => {
    const mortgage = { type: "Mortgage", balance: 100_000, interestRate: 4.5 };
    showRenter([
      { ...mortgage, id: "m1", name: "Home", fixedRateEndDate: "2027-03-31" },
      { ...mortgage, id: "m2", name: "Flat", fixedRateEndDate: "2029-06-30" },
    ]);
    expect(row("mortgage", "m1")[1]).toBe("4.5% interest, fixed until March 2027");
    expect(row("mortgage", "m2")[1]).toBe("4.5% interest, fixed until June 2029");
    expect(screen.queryByTestId("db-cards-and-loans")).toBeNull();
  });

  it("adds a class it is given, and nothing in its place without one", () => {
    const { unmount } = showRenter([current]);
    expect(screen.getByTestId("db").className).toBe(debtBorrowingRoot());
    unmount();
    showRenter([current], "mine");
    expect(screen.getByTestId("db").className).toBe(`${debtBorrowingRoot()} mine`);
  });
});
