import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "../../ai-context-pack.js";
import { PortfolioSnapshot } from "../../portfolio.js";
import { essentialCommitments } from "./commitments.js";

const row = (over: Partial<BudgetEntryItem>): BudgetEntryItem => ({
  id: "r",
  category: "bills",
  name: "Row",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

const card = (monthlyContribution?: number) =>
  new PortfolioSnapshot([
    {
      id: "card",
      name: "Card",
      type: "Credit Card",
      balance: 2000,
      interestRate: 20,
      monthlyContribution,
    },
  ]);

const debt = (id: string, name: string, type: string, monthlyContribution: number) => ({
  id,
  name,
  type,
  balance: 2000,
  monthlyContribution,
});
const pay = (id: string, name: string, amount: number) => row({ id, name, amount });
const commitment = (
  rows: ReadonlyArray<BudgetEntryItem>,
  ...debts: ReadonlyArray<ReturnType<typeof debt>>
) => essentialCommitments(rows, new PortfolioSnapshot([...debts])).debtCommitment;

describe("essentialCommitments", () => {
  it("counts joint essential and debt rows at the user's share (E34 C1)", () => {
    // Joint council tax £180 at 50% = £90; joint loan row £300 at 50% = £150, above the card's
    // £100 minimum, so the debt commitment is £150. Total 90 + 150 = £240.
    const c = essentialCommitments(
      [
        row({ amount: 180, ownership: "joint" }),
        row({ category: "debt", amount: 300, ownership: "joint" }),
      ],
      card(100),
    );
    expect(c.essentialsExcludingDebt).toBe(90);
    expect(c.budgetDebtPayments).toBe(150);
    expect(c.debtCommitment).toBe(150);
    expect(c.total).toBe(240);
  });

  it("counts a debt payment saved in both places once", () => {
    const c = essentialCommitments(
      [row({ amount: 800 }), row({ category: "debt", amount: 150 })],
      card(150),
    );
    expect(c.essentialsExcludingDebt).toBe(800);
    expect(c.debtCommitment).toBe(150);
    expect(c.total).toBe(950);
  });

  it("counts a debt payment saved under Bills once (page review 4.1)", () => {
    // Bills £800 and "Card payment" £150 saved under bills, for the account "Card" whose own
    // payment is £150. Essentials 800, debts max(150, 150) = 150, total 950 (it was 1,100).
    const c = essentialCommitments(
      [row({ id: "b", amount: 800 }), row({ id: "p", name: "Card payment", amount: 150 })],
      card(150),
    );
    expect(c).toMatchObject({
      essentialsExcludingDebt: 800,
      budgetDebtPayments: 150,
      debtPaymentRowIds: ["p"],
      debtCommitment: 150,
      total: 950,
    });
  });

  it("takes the larger side when the row under Bills differs from the account's payment", () => {
    // Row £200 against the account's £150: max is 200, still counted once.
    const c = essentialCommitments([row({ name: "Card payment", amount: 200 })], card(150));
    expect(c.essentialsExcludingDebt).toBe(0);
    expect(c.total).toBe(200);
  });

  it("knows a payment by the kind of debt when it does not name the account", () => {
    const debts = new PortfolioSnapshot([
      { id: "c", name: "Rewards", type: "Credit Card", balance: 4000, monthlyContribution: 400 },
      { id: "l", name: "Hyundai", type: "Loan", balance: 9000, monthlyContribution: 395 },
    ]);
    const pays = (name: string, amount: number, snapshot = debts) =>
      essentialCommitments([row({ name, amount })], snapshot).debtPaymentRowIds.length === 1;
    expect(pays("Credit card payment", 400)).toBe(true);
    expect(pays("Credit card direct debit", 400)).toBe(true);
    expect(pays("Card payment", 400)).toBe(true);
    expect(pays("Car finance", 395)).toBe(true);
    // Another amount may be a debt with no account, so it stays a cost of its own.
    expect(pays("Car finance", 265)).toBe(false);
    expect(pays("Credit card payment", 395)).toBe(false);
    // Other words make it something else, whatever the amount.
    for (const name of ["Debit card", "Card", "Cards", "Travel card", "Savings card"]) {
      expect(pays(name, 400), name).toBe(false);
    }
    for (const name of ["Loan", "Finance", "Personal finance", "Student loan", "Car insurance"]) {
      expect(pays(name, 395), name).toBe(false);
    }
    expect(pays("Car finance payment", 150, card(150))).toBe(false);
  });

  it("keeps spending that only shares its name with a debt as a cost", () => {
    // Food at Tesco £400 and a card called Tesco at £50: 400 + 50 = 450.
    const tesco = {
      id: "t",
      name: "Tesco",
      type: "Credit Card",
      balance: 900,
      monthlyContribution: 50,
    };
    const loan = {
      id: "l",
      name: "Personal loan",
      type: "Loan",
      balance: 5000,
      monthlyContribution: 150,
    };
    const food = row({ category: "food", name: "Tesco", amount: 400 });
    expect(essentialCommitments([food], new PortfolioSnapshot([tesco])).total).toBe(450);
    // With a loan at £150 too: 400 + 50 + 150 = 600.
    expect(essentialCommitments([food], new PortfolioSnapshot([tesco, loan])).total).toBe(600);
    // Running costs £200 beside a loan called Car at £265: 465.
    const car = { ...loan, id: "car", name: "Car", monthlyContribution: 265 };
    const running = row({ category: "transport", name: "Car", amount: 200 });
    expect(essentialCommitments([running], new PortfolioSnapshot([car])).total).toBe(465);
    // At the card's own £50, or called a payment, it is the card's payment.
    expect(
      essentialCommitments([row({ name: "Tesco", amount: 50 })], new PortfolioSnapshot([tesco]))
        .total,
    ).toBe(50);
  });

  it("sets a payment known by name against that debt alone", () => {
    // Tesco payment £400 against the card's £50 is 400; the loan's £150 is still owed: 550, not
    // max(50 + 150, 400) = 400. A "debt" row of £100 is set against the loan: max(150, 100).
    const debts = new PortfolioSnapshot([
      { id: "t", name: "Tesco", type: "Credit Card", balance: 900, monthlyContribution: 50 },
      { id: "l", name: "Bank", type: "Loan", balance: 5000, monthlyContribution: 150 },
    ]);
    const rows = [
      row({ id: "a", name: "Tesco payment", amount: 400 }),
      row({ id: "b", category: "debt", amount: 100 }),
    ];
    expect(essentialCommitments(rows, debts)).toMatchObject({
      accountMinimums: 200,
      budgetDebtPayments: 500,
      debtCommitment: 550,
      total: 550,
    });
  });

  describe("rows that could pay more than one debt", () => {
    it("two loans with one amount and two payments by kind: 150 + 150 = 300", () => {
      expect(
        commitment(
          [pay("a", "Car loan payment", 150), pay("b", "Personal loan payment", 150)],
          debt("h", "Hyundai", "Loan", 150),
          debt("k", "Bank", "Loan", 150),
        ),
      ).toBe(300);
    });

    it("two cards with one name: 100 + 100 = 200, and with another card's 40 minimum 240", () => {
      const rows = [pay("a", "Credit card payment", 100), pay("b", "Credit card payment", 100)];
      const cards = [
        debt("c1", "Credit card", "Credit Card", 100),
        debt("c2", "Credit card", "Credit Card", 100),
      ];
      expect(commitment(rows, ...cards)).toBe(200);
      expect(commitment(rows, ...cards, debt("v", "Visa", "Credit Card", 40))).toBe(240);
    });

    it("one row for two cards with one name: 100 + 50 = 150", () => {
      expect(
        commitment(
          [pay("a", "Credit card payments", 150)],
          debt("c1", "Credit card", "Credit Card", 100),
          debt("c2", "Credit card", "Credit Card", 50),
        ),
      ).toBe(150);
    });

    it("a named payment and one by kind that could be the same loan: 150 + 150 = 300", () => {
      expect(
        commitment(
          [pay("a", "Hyundai payment", 150), pay("b", "Personal loan payment", 150)],
          debt("h", "Hyundai", "Loan", 150),
          debt("k", "Bank", "Loan", 150),
        ),
      ).toBe(300);
    });

    it("extra paid on a named loan never covers another: 300 + 150 + 150 = 600", () => {
      expect(
        commitment(
          [pay("a", "Hyundai payment", 300), pay("b", "Personal loan payment", 150)],
          debt("h", "Hyundai", "Loan", 150),
          debt("k", "Bank", "Loan", 150),
          debt("t", "Third", "Loan", 150),
        ),
      ).toBe(600);
    });

    it("a second row for a loan already named adds to it: max(150, 150 + 150) = 300", () => {
      expect(
        commitment(
          [pay("a", "Hyundai payment", 150), pay("b", "Car loan payment", 150)],
          debt("h", "Hyundai", "Loan", 150),
        ),
      ).toBe(300);
    });

    it("rows that share one of several debts are taken together, and never with other debts", () => {
      // "Loan repayment" fits Zopa or the Tesco loan, and "Tesco payment" the Tesco loan or card,
      // so the three are one group: max(150 + 150 + 60, 150 + 200) = 360. Santander takes its own
      // max(100, 180) = 180 and Halifax its own max(90, 50) = 90: 360 + 180 + 90 = 630.
      expect(
        commitment(
          [
            pay("s", "Santander payment", 180),
            pay("f", "Halifax payment", 50),
            pay("l", "Loan repayment", 150),
            pay("t", "Tesco payment", 200),
          ],
          debt("z", "Zopa", "Loan", 150),
          debt("t1", "Tesco", "Loan", 150),
          debt("t2", "Tesco", "Credit Card", 60),
          debt("d", "Santander", "Loan", 100),
          debt("e", "Halifax", "Loan", 90),
        ),
      ).toBe(630);
    });

    it("a payment above one named debt's minimum never covers the other's: 200 + 150 = 350", () => {
      expect(
        commitment(
          [pay("a", "Hyundai payment", 200)],
          debt("h", "Hyundai", "Loan", 150),
          debt("k", "Bank", "Loan", 150),
        ),
      ).toBe(350);
    });
  });

  it("keeps a row that only shares a word with the debt as an essential", () => {
    // "Card protection insurance" is not the card's payment: 30 + 150 = 180.
    const c = essentialCommitments(
      [row({ name: "Card protection insurance", amount: 30 })],
      card(150),
    );
    expect(c.essentialsExcludingDebt).toBe(30);
    expect(c.debtPaymentRowIds).toEqual([]);
    expect(c.total).toBe(180);
  });

  it("counts a line linked to a debt as its payment, and a line linked to housing never", () => {
    const c = essentialCommitments(
      [
        row({ id: "d", name: "Plastic", amount: 150, linked: "debt" }),
        row({ id: "h", name: "Card", category: "housing", amount: 900, linked: "housing" }),
      ],
      card(150),
    );
    expect(c.debtPaymentRowIds).toEqual(["d"]);
    expect(c.essentialsExcludingDebt).toBe(900);
    expect(c.total).toBe(1050);
  });

  it("uses the larger of account minimums and budgeted debt payments", () => {
    expect(essentialCommitments([row({ category: "debt", amount: 90 })], card(150)).total).toBe(
      150,
    );
    expect(essentialCommitments([row({ category: "debt", amount: 300 })], card(150)).total).toBe(
      300,
    );
  });

  it("leaves out income, savings and discretionary rows", () => {
    const c = essentialCommitments(
      [
        row({ amount: 500, isIncome: true }),
        row({ category: "savings", amount: 200 }),
        row({ amount: 40, isEssential: false }),
        row({ amount: 600 }),
      ],
      new PortfolioSnapshot([]),
    );
    expect(c.total).toBe(600);
  });

  it("marks estimated account minimums", () => {
    const c = essentialCommitments([], card(undefined));
    expect(c.minimumsEstimated).toBe(true);
    expect(c.accountMinimums).toBeGreaterThan(0);
  });

  it("does not mark a stored minimum as estimated", () => {
    // The card stores a £150 payment, so its minimum is that figure, not an estimate.
    const c = essentialCommitments([], card(150));
    expect(c.minimumsEstimated).toBe(false);
    expect(c.accountMinimums).toBe(150);
  });
});

describe("essentialCommitments: essential savings rows (owner item 28)", () => {
  it("keeps essential savings out of the total and reports them on their own", () => {
    // Essential bills £600, an essential savings row £200, a non-essential savings row £50.
    // essentialsExcludingDebt = 600 (savings are never in it), total = 600 + 0 debt = 600,
    // essentialSavings = 200 (the £50 row is not essential).
    const c = essentialCommitments(
      [
        row({ id: "b", amount: 600 }),
        row({ id: "s1", category: "savings", amount: 200, isEssential: true }),
        row({ id: "s2", category: "savings", amount: 50, isEssential: false }),
      ],
      new PortfolioSnapshot([]),
    );
    expect(c).toMatchObject({ essentialsExcludingDebt: 600, total: 600, essentialSavings: 200 });
  });
});
