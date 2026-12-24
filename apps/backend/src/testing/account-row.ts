import type { Account } from "../entities/account.entity";

/**
 * A whole account row for a typed repository double: a sole, unconnected current account in
 * pounds with no balance, with the given fields over it.
 */
export const accountRow = (fields: Partial<Account> & Pick<Account, "id" | "userId">): Account => ({
  name: "Account",
  type: "Current",
  accountSubtype: null,
  childMoney: false,
  heldBefore: false,
  closedOn: null,
  balance: 0,
  interestRate: null,
  monthlyContribution: null,
  creditLimit: null,
  promoZeroPercentUntil: null,
  termMonths: null,
  fixedRateEndDate: null,
  ratePeriods: null,
  isCurrent: true,
  currency: "GBP",
  studentLoanPlan: null,
  ownership: "sole",
  sharePercent: null,
  linkedAccountId: null,
  repaymentType: null,
  connectionId: null,
  externalAccountId: null,
  createdAt: new Date("2026-11-01T10:00:00.000Z"),
  updatedAt: new Date("2026-11-01T10:00:00.000Z"),
  ...fields,
});
