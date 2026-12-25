import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { Transaction } from "../../entities/transaction.entity";
import { GIVEN_ONCE, OWNER, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";

export const TRANSACTIONS = table({
  entity: Transaction,
  key: "transactions",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "accountId", "amount", "description", "category", "timestamp"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: { kind: "financial-clear", reason: "account movements are financial data" },
  valueMap: {
    facts: {
      accountId: "transactions",
      amount: "transactions",
      description: "transactions",
      category: "transactions",
      timestamp: "transactions",
    },
    notFacts: { id: ROW_ID, userId: OWNER },
  },
});

export const ACCOUNT_GOALS = table({
  entity: AccountGoal,
  key: "accountGoals",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "accountId", "targetAmount", "targetDate", "label", "createdAt", "updatedAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "financial-clear",
    reason: "account goals belong to accounts that reset removes",
  },
  valueMap: {
    facts: {
      targetAmount: "account-goal",
      targetDate: "account-goal",
      label: "account-goal",
    },
    notFacts: {
      id: ROW_ID,
      accountId: "the account the goal belongs to",
      userId: OWNER,
      createdAt: WRITTEN_AT,
      updatedAt: WRITTEN_AT,
    },
  },
});

export const ACCOUNT_DETAILS = table({
  entity: AccountDetail,
  key: "accountDetails",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "accountId",
      "year",
      "month",
      "value",
      "asOfDate",
      "source",
      "importBatchId",
      "updatedAt",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: { kind: "financial-clear", reason: "monthly balance history is financial data" },
  valueMap: {
    facts: {
      value: "balance-history",
      year: "balance-history",
      month: "balance-history",
      asOfDate: "balance-history",
      source: "balance-history",
    },
    notFacts: {
      id: ROW_ID,
      accountId: "the account the month belongs to",
      userId: OWNER,
      importBatchId: "the import that wrote the row, kept so the import can be undone",
      updatedAt: WRITTEN_AT,
    },
  },
});

export const ACCOUNTS = table({
  entity: Account,
  key: "accounts",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "name",
      "type",
      "balance",
      "interestRate",
      "monthlyContribution",
      "termMonths",
      "fixedRateEndDate",
      "isCurrent",
      "currency",
      "studentLoanPlan",
      "ownership",
      "sharePercent",
      // Added after the existing columns, so earlier columns keep their CSV position.
      "accountSubtype",
      "creditLimit",
      "promoZeroPercentUntil",
      "connectionId",
      "externalAccountId",
      "createdAt",
      "updatedAt",
      // System audit slice 4, after the existing columns as above.
      "linkedAccountId",
      "repaymentType",
      // Mortgage rate periods (AddMortgageRatePeriods1797983000000), after the existing columns.
      "ratePeriods",
      // Children's savings (AddAccountChildMoney1798110000000), after the existing columns.
      "childMoney",
      // Closed accounts (AddAccountClosedOn1798477000000), after the existing columns.
      "closedOn",
      // Held before it was added (AddAccountHeldBefore1798710000000), after the existing columns.
      "heldBefore",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: { kind: "financial-clear", reason: "accounts and balances are financial data" },
  valueMap: {
    facts: {
      name: "account-name",
      type: "account-type",
      accountSubtype: "account-type",
      childMoney: "account-child-money",
      closedOn: "account-closed",
      heldBefore: "account-held-before",
      isCurrent: "account-type",
      balance: "account-balance",
      interestRate: "account-rate",
      monthlyContribution: "account-monthly-amount",
      creditLimit: "card-limit-and-zero-percent-end",
      promoZeroPercentUntil: "card-limit-and-zero-percent-end",
      termMonths: "mortgage-term-and-fix-end",
      fixedRateEndDate: "mortgage-term-and-fix-end",
      currency: "currency-and-country",
      studentLoanPlan: "student-loan-plan",
      ownership: "ownership-share",
      sharePercent: "ownership-share",
      linkedAccountId: "mortgage-property-link",
      repaymentType: "repayment-type",
      ratePeriods: "mortgage-rate-periods",
    },
    notFacts: {
      id: ROW_ID,
      userId: OWNER,
      connectionId: "the bank link for the deferred bank sync; empty today",
      externalAccountId: "the bank's own id for the deferred bank sync; empty today",
      createdAt: WRITTEN_AT,
      updatedAt: WRITTEN_AT,
    },
  },
});
