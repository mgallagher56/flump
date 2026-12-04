import { selectMortgageHistory } from "@flump/finance-engine";
import type {
  MortgageHistory,
  MortgageHistoryAccount,
  MortgageHistoryInput,
} from "@flump/finance-engine";

/*
 * Example saved rows for the Mortgage page's recorded balances (E30 v2 V3), for stories and tests.
 * Sample data only: no names. A repayment mortgage at 6% with £1,000 a month, recorded from
 * January to April 2026 (March missed), linked to a property, beside a current and a savings
 * account.
 */

export const EXAMPLE_MORTGAGE: MortgageHistoryAccount = {
  id: "m1",
  type: "Mortgage",
  balance: -98_600,
  repaymentType: "repayment",
  interestRate: 6,
  monthlyContribution: 1000,
  linkedAccountId: "p1",
};
export const EXAMPLE_PROPERTY: MortgageHistoryAccount = {
  id: "p1",
  type: "Property",
  balance: 312_000,
};
export const EXAMPLE_CURRENT: MortgageHistoryAccount = { id: "c1", type: "Current", balance: 2400 };
export const EXAMPLE_SAVER: MortgageHistoryAccount = {
  id: "s1",
  type: "Savings",
  balance: 101_000,
};

/** The example's recorded month-end balances. */
export const EXAMPLE_DETAILS: MortgageHistoryInput["details"] = [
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

const EXAMPLE_MORTGAGE_HISTORY_INPUT: MortgageHistoryInput = {
  accounts: [EXAMPLE_MORTGAGE, EXAMPLE_PROPERTY, EXAMPLE_CURRENT, EXAMPLE_SAVER],
  details: EXAMPLE_DETAILS,
  mortgageId: "m1",
  currentMonth: "2026-04",
};

/** The example's history; throws if the example ever stops making one. */
export const exampleMortgageHistory = (
  over: Partial<MortgageHistoryInput> = {},
): MortgageHistory => {
  const history = selectMortgageHistory({ ...EXAMPLE_MORTGAGE_HISTORY_INPUT, ...over });
  if (!history) {
    throw new Error("The example mortgage history needs two recorded months");
  }
  return history;
};
