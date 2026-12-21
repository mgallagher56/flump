import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import { categorizeAccountType, PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { selectNetWorthSeries } from "./snapshots.js";
import type { SnapshotRow } from "./snapshots.js";

/** The value, or a clear test failure when it is missing. */
function defined<T>(value: T | null | undefined): T {
  if (value === undefined || value === null) {
    throw new Error(`expected a value, got ${String(value)}`);
  }
  return value;
}

describe("PortfolioSnapshot domain module", () => {
  const sampleAccounts: Array<RawAccount> = [
    {
      id: "acc_1",
      name: "Monzo Current Account",
      type: "Current",
      balance: 1500,
    },
    {
      id: "acc_2",
      name: "Marcus High Yield Savings",
      type: "Saving",
      balance: 10_000,
      interestRate: 4.8,
    },
    {
      id: "acc_3",
      name: "Vanguard S&S ISA",
      type: "Investment",
      balance: 25_000,
      interestRate: 7.0,
      monthlyContribution: 400,
    },
    {
      id: "acc_4",
      name: "Workplace Pension",
      type: "Pension",
      balance: 45_000,
      monthlyContribution: 350,
    },
    {
      id: "acc_5",
      name: "Barclaycard Platinum",
      type: "Credit Card",
      balance: -2400,
      interestRate: 23.9,
    },
    {
      id: "acc_6",
      name: "Santander Residential Mortgage",
      type: "Mortgage",
      balance: -210_000,
      interestRate: 4.2,
    },
    {
      id: "acc_7",
      // A saved Overdraft as the migration leaves it: a current account below zero.
      name: "Bank Overdraft",
      type: "Current",
      balance: -500,
      interestRate: 39.9,
    },
    {
      id: "acc_8",
      name: "Car Loan",
      type: "Loan",
      balance: -8000,
      interestRate: 8.9,
    },
  ];

  const sampleDetails: Array<RawAccountDetail> = [
    // Month 1 details
    { accountId: "acc_1", year: 2026, month: 1, value: 1200 },
    { accountId: "acc_2", year: 2026, month: 1, value: 8000 },
    { accountId: "acc_5", year: 2026, month: 1, value: -3000 },
    // Month 2 details (latest)
    { accountId: "acc_1", year: 2026, month: 2, value: 1800 },
    { accountId: "acc_2", year: 2026, month: 2, value: 11_500 },
    { accountId: "acc_5", year: 2026, month: 2, value: -2200 },
  ];

  describe("categorizeAccountType", () => {
    it("maps raw account types to domain categories", () => {
      expect(categorizeAccountType("Current")).toBe("cash");
      expect(categorizeAccountType("checking")).toBe("cash");
      expect(categorizeAccountType("Saving")).toBe("savings");
      expect(categorizeAccountType("Investment")).toBe("investments");
      expect(categorizeAccountType("Pension")).toBe("pensions");
      expect(categorizeAccountType("Credit Card")).toBe("debt");
      expect(categorizeAccountType("Loan")).toBe("debt");
      expect(categorizeAccountType("Mortgage")).toBe("mortgages");
      expect(categorizeAccountType("Unknown")).toBe("other");
    });
  });

  describe("balance resolution", () => {
    it("uses account.balance as the current figure; history only describes past months", () => {
      const snapshot = new PortfolioSnapshot(sampleAccounts, sampleDetails);

      expect(snapshot.getLatestBalance("acc_1")).toBe(1500);
      expect(snapshot.getLatestBalance("acc_2")).toBe(10_000);
      expect(snapshot.getLatestBalance("acc_5")).toBe(2400);
      expect(snapshot.getLatestBalance("acc_3")).toBe(25_000);
    });

    it("correctly enforces signs: liabilities have positive nominalBalance and negative netWorthBalance", () => {
      const snapshot = new PortfolioSnapshot(sampleAccounts, sampleDetails);

      const creditCard = snapshot.getAccount("acc_5");
      expect(creditCard?.isLiability).toBe(true);
      expect(creditCard?.nominalBalance).toBe(2400);
      expect(creditCard?.netWorthBalance).toBe(-2400);

      const mortgage = snapshot.getAccount("acc_6");
      expect(mortgage?.isLiability).toBe(true);
      expect(mortgage?.nominalBalance).toBe(210_000);
      expect(mortgage?.netWorthBalance).toBe(-210_000);
    });
  });

  describe("aggregations", () => {
    it("calculates total liquid cash", () => {
      const snapshot = new PortfolioSnapshot(sampleAccounts, sampleDetails);
      expect(snapshot.getTotalLiquidCash()).toBe(11_500);
    });

    it("calculates specific asset and liability categories", () => {
      const snapshot = new PortfolioSnapshot(sampleAccounts, sampleDetails);
      expect(snapshot.getTotalInvestments()).toBe(25_000);
      expect(snapshot.getTotalPensions()).toBe(45_000);
      expect(snapshot.getTotalConsumerDebt()).toBe(2400 + 500 + 8000);
      expect(snapshot.getTotalMortgageBalance()).toBe(210_000);
    });

    it("calculates total assets and liabilities", () => {
      const snapshot = new PortfolioSnapshot(sampleAccounts, sampleDetails);
      // 81,500 in assets less the 45,000 in pensions, which the default basis leaves out.
      expect(snapshot.getTotalAssets(DEFAULT_NET_WORTH_BASIS)).toBe(36_500);
      expect(snapshot.getTotalAssets({ ...DEFAULT_NET_WORTH_BASIS, countPension: true })).toBe(
        81_500,
      );
      expect(snapshot.getTotalLiabilities(DEFAULT_NET_WORTH_BASIS)).toBe(
        210_000 + 2400 + 500 + 8000,
      );
    });

    it("calculates weighted savings interest rate", () => {
      const snapshot = new PortfolioSnapshot(sampleAccounts, sampleDetails);
      expect(snapshot.getWeightedSavingsRate()).toBeCloseTo(6.37, 2);

      const emptySnapshot = new PortfolioSnapshot([], []);
      expect(emptySnapshot.getWeightedSavingsRate(4.5)).toBe(4.5);
    });
  });

  describe("toDebtItems", () => {
    it("converts debt accounts to DebtItem[] for finance-engine calculations", () => {
      const snapshot = new PortfolioSnapshot(sampleAccounts, sampleDetails);
      const debts = snapshot.toDebtItems();

      // The card and the loan; the overdrawn current account (acc_7) is listed read-only instead.
      expect(debts.map((d) => d.id)).toEqual(["acc_5", "acc_8"]);
      const card = defined(debts.find((d) => d.id === "acc_5"));
      expect(card.type).toBe("credit_card");
      expect(snapshot.getOverdrawnCurrentAccounts().map((a) => a.id)).toEqual(["acc_7"]);

      const loan = defined(debts.find((d) => d.id === "acc_8"));
      expect(loan.type).toBe("loan");
    });

    it("a 0% card keeps 0 APR and is flagged as known", () => {
      const snapshot = new PortfolioSnapshot(
        [{ id: "c0", name: "0% card", type: "Credit Card", balance: -1000, interestRate: 0 }],
        [],
      );
      const [debt] = snapshot.toDebtItems();
      expect(debt?.apr).toBe(0);
      expect(debt?.interestRateApr).toBe(0);
      expect(debt?.aprKnown).toBe(true);
    });

    it("null interestRate gives aprKnown false and apr 0, never 19.9", () => {
      const snapshot = new PortfolioSnapshot(
        [{ id: "c1", name: "Card", type: "Credit Card", balance: -1000, interestRate: null }],
        [],
      );
      const [debt] = snapshot.toDebtItems();
      expect(debt?.aprKnown).toBe(false);
      expect(debt?.apr).toBe(0);
      expect(debt?.interestRateApr).toBe(0);
    });

    it("minimumPaymentEstimated is true only when no monthlyContribution is stored", () => {
      const snapshot = new PortfolioSnapshot(
        [
          { id: "e1", name: "No min", type: "Loan", balance: -2000, interestRate: 5 },
          {
            id: "e2",
            name: "Has min",
            type: "Loan",
            balance: -2000,
            interestRate: 5,
            monthlyContribution: 90,
          },
        ],
        [],
      );
      const debts = snapshot.toDebtItems();
      const estimated = debts.find((d) => d.id === "e1");
      const stored = debts.find((d) => d.id === "e2");
      expect(estimated?.minimumPaymentEstimated).toBe(true);
      expect(estimated?.minimumPayment).toBe(50);
      expect(stored?.minimumPaymentEstimated).toBe(false);
      expect(stored?.minimumPayment).toBe(90);
    });
  });

  describe("selectNetWorthSeries", () => {
    it("generates chronological history points from account details", () => {
      const history = selectNetWorthSeries(
        sampleAccounts,
        sampleDetails as Array<SnapshotRow>,
        DEFAULT_NET_WORTH_BASIS,
      );

      expect(history.length).toBe(2);
      expect(history[0]?.month).toBe("2026-01");
      expect(history[0]?.totalAssets).toBe(1200 + 8000);
      expect(history[0]?.totalLiabilities).toBe(3000);
      expect(history[0]?.netWorth).toBe(6200);

      expect(history[1]?.month).toBe("2026-02");
      expect(history[1]?.totalAssets).toBe(1800 + 11_500);
      expect(history[1]?.totalLiabilities).toBe(2200);
      expect(history[1]?.netWorth).toBe(11_100);
    });
  });
});
