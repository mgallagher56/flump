import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { DashboardPreview } from "./DashboardPreview";

// Worked by hand from the sample households (packages/finance-engine/src/sample-households/).
// Both use DEFAULT_NET_WORTH_BASIS: property and mortgages count, student loans do not.
//
// renter (renter.ts):
//   net worth: 1,500 current + 8,500 cash ISA + 31,000 pension - 1,000 card = 40,000.
//   what you owe outside a mortgage: the 1,000 card (no student loan). Pension pots: 31,000.
//     No mortgage, so no mortgage card.
//   budget: income 2,277 (take-home for 2026/27, the same in 2027/28); essentials 850 rent
//     + 260 bills + 280 groceries + 40 card payment = 1,430; savings 200 (ISA saving); discretionary 300 (going out).
//     spending each month = essentials + discretionary = 1,430 + 300 = 1,730.
//     left over = 2,277 - 1,430 - 300 - 200 = 347.
//   breathing room: liquid cash 1,500 + 8,500 = 10,000 / (1,390 non-debt essentials + the 40
//     card minimum, which the 40 budget row matches, counted once = 1,430) = 6.99, stored 7,
//     shown as about 7 months.
//   accounts tracked: 4 (current account, cash ISA, pension, credit card).
//
// homeowner (homeowner.ts):
//   net worth: 5,000 cash + 21,000 pension + 175,000 home - 155,000 mortgage - 1,200 card
//     - 4,800 loan = 40,000.
//   the home is the "Home (your estimate)" account, so the hero says it includes the estimate.
//   what you owe outside a mortgage: 1,200 card + 4,800 loan = 6,000. Pension pots: 21,000.
//   budget: income 2,277; essentials 800 mortgage + 280 council tax and energy + 300 groceries
//     + 190 card and loan payments (40 + 150) = 1,570; savings 150; discretionary 250.
//     spending each month = 1,570 + 250 = 1,820. left over = 2,277 - 1,570 - 250 - 150 = 307.
//   breathing room: liquid cash 5,000 / (1,380 non-debt essentials + the larger of the 190
//     minimums and the 190 debt row, counted once = 1,570) = 3.18, stored 3.2, shown as about
//     3 months.
//   mortgage card: 155,000 balance; loan to value 155,000 / 175,000 = 88.57%, shown 88.6%.
//   accounts tracked: 6.
const EXPECTED = {
  renter: {
    netWorth: "£40,000",
    leftOver: "£347",
    owed: "£1,000",
    pensions: "£31,000",
    spending: "£1,730",
    breathingRoom: "Breathing room: about 7 months",
    accounts: "4",
  },
  homeowner: {
    netWorth: "£40,000",
    leftOver: "£307",
    owed: "£6,000",
    pensions: "£21,000",
    spending: "£1,820",
    breathingRoom: "Breathing room: about 3 months",
    accounts: "6",
    mortgage: "£155,000",
    ltv: "88.6% loan to value",
  },
} as const;

/** The section cards' ids, in the order shown. */
const order = (id: string) =>
  Array.from(screen.getByTestId(`${id}-sections`).querySelectorAll("[data-section-card]")).map(
    (card) => card.getAttribute("data-section-card"),
  );

describe("DashboardPreview", () => {
  it("renders the renter's figures, each once", () => {
    const expected = EXPECTED.renter;
    const { container } = render(<DashboardPreview household="renter" id="dash" />);

    expect(screen.getByText("Net worth")).toBeDefined();
    expect(screen.getAllByText(expected.netWorth)).toHaveLength(1);
    expect(
      within(screen.getByTestId("dash-section-accounts")).getByText(expected.accounts),
    ).toBeDefined();

    const kpis = within(screen.getByTestId("dash-kpis"));
    expect(kpis.getByText("Left over each month")).toBeDefined();
    expect(kpis.getByText(expected.leftOver)).toBeDefined();
    expect(kpis.getByText("What you owe")).toBeDefined();
    expect(kpis.getByText(expected.owed)).toBeDefined();
    expect(kpis.getByText("Pension pots")).toBeDefined();
    expect(kpis.getByText(expected.pensions)).toBeDefined();

    const budgetCard = within(screen.getByTestId("dash-section-budget"));
    expect(budgetCard.getByText("Spending each month")).toBeDefined();
    expect(budgetCard.getByText(expected.spending)).toBeDefined();
    expect(budgetCard.getByText(expected.breathingRoom)).toBeDefined();

    // "Left over each month" appears once: the Budget card no longer repeats it.
    expect(screen.getAllByText("Left over each month")).toHaveLength(1);
    expect(screen.getAllByText(expected.leftOver)).toHaveLength(1);
    expect(screen.queryByTestId("dash-section-mortgage")).toBeNull();
    expect(container.querySelector('[data-kpi-strip="empty"]')).toBeNull();
  });

  it("puts housing first: the renter's rent where the homeowner's mortgage goes", () => {
    // Owner feedback, 20 Dec 2026. Rent 850 a month (renter.ts); 850 / 2,277 take-home
    // = 37.33%, shown to one decimal place as 37.3%.
    render(<DashboardPreview household="renter" id="dash-rent" />);
    expect(order("dash-rent")).toEqual(["rent", "budget", "accounts"]);
    const rent = within(screen.getByTestId("dash-rent-section-rent"));
    expect(rent.getByText("£850")).toBeDefined();
    expect(rent.getByText("37.3% of your take-home pay")).toBeDefined();

    render(<DashboardPreview household="homeowner" id="dash-own" />);
    expect(order("dash-own")).toEqual(["mortgage", "budget", "accounts"]);
    expect(screen.queryByTestId("dash-own-section-rent")).toBeNull();
  });

  it("renders the homeowner's figures, with the mortgage as its own card", () => {
    const expected = EXPECTED.homeowner;
    render(<DashboardPreview household="homeowner" id="dash-owner" />);

    expect(screen.getByText("Net worth, including your home estimate")).toBeDefined();
    expect(screen.getAllByText(expected.netWorth)).toHaveLength(1);

    const kpis = within(screen.getByTestId("dash-owner-kpis"));
    expect(kpis.getByText(expected.leftOver)).toBeDefined();
    expect(kpis.getByText("Pension pots")).toBeDefined();
    expect(kpis.getByText(expected.pensions)).toBeDefined();
    expect(kpis.getByText("What you owe")).toBeDefined();
    expect(kpis.getByText(expected.owed)).toBeDefined();

    const mortgage = within(screen.getByTestId("dash-owner-section-mortgage"));
    expect(mortgage.getByText(expected.mortgage)).toBeDefined();
    expect(mortgage.getByText(expected.ltv)).toBeDefined();

    const budgetCard = within(screen.getByTestId("dash-owner-section-budget"));
    expect(budgetCard.getByText(expected.spending)).toBeDefined();
    expect(budgetCard.getByText(expected.breathingRoom)).toBeDefined();
    expect(
      within(screen.getByTestId("dash-owner-section-accounts")).getByText(expected.accounts),
    ).toBeDefined();
    expect(screen.getAllByText(expected.pensions)).toHaveLength(1);
  });
});
