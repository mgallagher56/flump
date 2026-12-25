import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { GIVEN_ONCE, OWNER, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";

export const BUSINESS_PAYMENTS = table({
  entity: BusinessPayment,
  key: "businessPayments",
  businessColumn: "businessId",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "businessId",
      "costId",
      "name",
      "paidTo",
      "amount",
      "originalAmount",
      "originalCurrency",
      "rate",
      "paidOn",
      "paidBy",
      "sharePercent",
      "repaidOn",
      "notes",
      "receiptFilename",
      "receiptMimeType",
      "receiptData",
      "createdAt",
      "updatedAt",
    ],
    derived: {
      receiptData: {
        from: "receiptFilename",
        compute: () => null,
        reason:
          "the receipt file is not in the table: the export reads it from object storage by its key, and a payment with no receipt has null",
      },
    },
    excluded: {
      receiptKey:
        "the receipt's opaque key in object storage, meaningless outside the app; the file itself is exported as receiptData",
      receiptSize:
        "the receipt file's size, kept for the receipt allowance; the file itself is exported as receiptData",
      receiptAttachedAt:
        "internal timestamp of when the receipt was attached, for the per-tax-year plan limit",
    },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
    receiptFiles: true,
  },
  reset: { kind: "financial-clear", reason: "what a company paid is financial data" },
  valueMap: {
    facts: {
      costId: "business-payments",
      name: "business-payments",
      paidTo: "business-payments",
      amount: "business-payments",
      originalAmount: "business-payments",
      originalCurrency: "business-payments",
      rate: "business-payments",
      paidOn: "business-payments",
      paidBy: "business-payments",
      sharePercent: "business-payments",
      repaidOn: "business-payments",
      notes: "business-payments",
      receiptFilename: "business-payments",
      receiptMimeType: "business-payments",
    },
    notFacts: {
      id: ROW_ID,
      businessId: "the business the payment belongs to",
      receiptKey:
        "where the receipt file is kept in object storage, an opaque key; the file is the business-payments fact",
      receiptSize: "the receipt file's size, for the receipt allowance; not a fact about money",
      receiptAttachedAt: "when the receipt was attached, for the per-tax-year plan limit",
      createdAt: WRITTEN_AT,
      updatedAt: WRITTEN_AT,
    },
  },
});

export const BUSINESS_COSTS = table({
  entity: BusinessCost,
  key: "businessCosts",
  businessColumn: "businessId",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "businessId",
      "name",
      "paidTo",
      "amount",
      "originalAmount",
      "originalCurrency",
      "rate",
      "frequency",
      "status",
      "dueDate",
      "sharePercent",
      "notes",
      "createdAt",
      "updatedAt",
    ],
    excluded: {},
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: { kind: "financial-clear", reason: "what a company pays for is financial data" },
  valueMap: {
    facts: {
      name: "business-costs",
      paidTo: "business-costs",
      amount: "business-costs",
      originalAmount: "business-costs",
      originalCurrency: "business-costs",
      rate: "business-costs",
      frequency: "business-costs",
      status: "business-costs",
      dueDate: "business-costs",
      sharePercent: "business-costs",
      notes: "business-costs",
    },
    notFacts: {
      id: ROW_ID,
      businessId: "the business the cost belongs to",
      createdAt: WRITTEN_AT,
      updatedAt: WRITTEN_AT,
    },
  },
});

export const BUSINESSES = table({
  entity: Business,
  key: "businesses",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "name", "createdAt", "updatedAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "financial-clear",
    reason: "the business goes with its costs, so a reset starts the area again",
  },
  valueMap: {
    facts: { name: "business" },
    notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
  },
});
