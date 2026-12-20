import { selectMortgageHistory } from "@flump/finance-engine/mortgage";
import type { MortgageHistory, MortgageHistoryAccount } from "@flump/finance-engine/mortgage";
import type { MortgageRecordedHistoryProps } from "./MortgageRecordedHistory";

/*
 * Web's example (`mortgageHistoryFixtures.ts`): a repayment mortgage at 6% with £1,000 a month,
 * recorded January to April 2026 (March missed), linked to a property, beside a current and a
 * savings account. Sample data only.
 */
const MORTGAGE: MortgageHistoryAccount = {
  id: "m1",
  type: "Mortgage",
  balance: -98_600,
  repaymentType: "repayment",
  interestRate: 6,
  monthlyContribution: 1000,
  linkedAccountId: "p1",
};
const PROPERTY = { id: "p1", type: "Property", balance: 312_000 };
const CURRENT = { id: "c1", type: "Current", balance: 2400 };
const SAVER = { id: "s1", type: "Savings", balance: 101_000 };

const DETAILS = [
  { accountId: "m1", year: 2026, month: 1, value: -100_000 },
  { accountId: "m1", year: 2026, month: 2, value: -99_400 },
  { accountId: "m1", year: 2026, month: 4, value: -98_600 },
  { accountId: "p1", year: 2025, month: 12, value: 300_000 },
  { accountId: "p1", year: 2026, month: 3, value: 310_000 },
  { accountId: "c1", year: 2026, month: 1, value: 2000 },
  { accountId: "c1", year: 2026, month: 4, value: 2400 },
  { accountId: "s1", year: 2026, month: 1, value: 50_000 },
  { accountId: "s1", year: 2026, month: 3, value: 101_000 },
];

function example(accounts: ReadonlyArray<MortgageHistoryAccount>): MortgageHistory {
  const history = selectMortgageHistory({
    accounts,
    details: DETAILS,
    mortgageId: "m1",
    currentMonth: "2026-04",
  });
  if (!history) {
    throw new Error("The example mortgage history needs two recorded months");
  }
  return history;
}

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mortgageRecordedHistoryStates = {
  repayment: { history: example([MORTGAGE, PROPERTY, CURRENT, SAVER]) },
  noRate: { history: example([{ ...MORTGAGE, interestRate: null }, PROPERTY, CURRENT, SAVER]) },
  interestOnly: {
    history: example([{ ...MORTGAGE, repaymentType: "interest-only" }, PROPERTY, CURRENT, SAVER]),
  },
  joint: {
    history: example([
      { ...MORTGAGE, ownership: "joint", sharePercent: 50 },
      PROPERTY,
      CURRENT,
      SAVER,
    ]),
  },
  mortgageOnly: { history: example([{ ...MORTGAGE, linkedAccountId: null }]) },
} satisfies Record<string, MortgageRecordedHistoryProps>;
