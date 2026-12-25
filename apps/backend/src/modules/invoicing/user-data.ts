import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { WorkTimer } from "../../entities/work-timer.entity";
import { GIVEN_ONCE, OWNER, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";

export const WORK_TIMERS = table({
  entity: WorkTimer,
  key: "workTimers",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "startedAt",
      "description",
      "clientName",
      "hourlyRate",
      "workLogEntryId",
      "createdAt",
      "updatedAt",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "financial-clear",
    reason: "a running timer becomes a billable work log entry, which is financial data",
  },
  valueMap: {
    facts: {
      startedAt: "work-timer",
      description: "work-timer",
      clientName: "work-timer",
      hourlyRate: "work-timer",
      workLogEntryId: "work-timer",
    },
    notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
  },
});

export const WORK_LOG_ENTRIES = table({
  entity: WorkLogEntry,
  key: "workLogEntries",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "date",
      "description",
      "hoursWorked",
      "hourlyRate",
      "amount",
      "clientName",
      "incomeSource",
      "invoiceId",
      "notes",
      "createdAt",
      "updatedAt",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: { kind: "financial-clear", reason: "billable work log entries are financial data" },
  valueMap: {
    facts: {
      date: "work-log-entries",
      description: "work-log-entries",
      hoursWorked: "work-log-entries",
      hourlyRate: "work-log-entries",
      amount: "work-log-entries",
      clientName: "work-log-entries",
      incomeSource: "work-log-entries",
      invoiceId: "work-log-entries",
      notes: "work-log-entries",
    },
    notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
  },
});

export const INVOICES = table({
  entity: Invoice,
  key: "invoices",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "invoiceNumber",
      "status",
      "clientName",
      "clientEmail",
      "clientAddress",
      "issueDate",
      "dueDate",
      "paidDate",
      "subtotal",
      "vatRatePct",
      "vatAmount",
      "total",
      "notes",
      "taxRecordId",
      "voidedEntryIds",
      "voidedLines",
      "createdAt",
      "updatedAt",
    ],
    excluded: {
      userId: GIVEN_ONCE,
      issuedAt:
        "internal timestamp of when the invoice moved from draft to issued; issueDate is exported",
    },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: { kind: "financial-clear", reason: "invoices and billed amounts are financial data" },
  valueMap: {
    facts: {
      invoiceNumber: "invoices",
      status: "invoices",
      clientName: "invoices",
      clientEmail: "invoices",
      clientAddress: "invoices",
      issueDate: "invoices",
      dueDate: "invoices",
      paidDate: "invoices",
      subtotal: "invoices",
      vatRatePct: "invoices",
      vatAmount: "invoices",
      total: "invoices",
      notes: "invoices",
      taxRecordId: "invoices",
      voidedEntryIds: "invoices",
      voidedLines: "invoices",
    },
    notFacts: {
      id: ROW_ID,
      userId: OWNER,
      issuedAt: "when the invoice was issued, for the monthly plan limit",
      createdAt: WRITTEN_AT,
      updatedAt: WRITTEN_AT,
    },
  },
});

export const INVOICING_SETTINGS = table({
  entity: InvoicingSettings,
  key: "invoicingSettings",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "defaultHourlyRate",
      "businessName",
      "businessAddress",
      "businessEmail",
      "vatNumber",
      "invoicePrefix",
      "nextInvoiceSequence",
      "defaultPaymentTermsDays",
      "createdAt",
      "updatedAt",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "financial-clear",
    reason: "invoicing rates, VAT number and sequence settings are financial data",
  },
  valueMap: {
    facts: {
      defaultHourlyRate: "invoicing-settings",
      businessName: "invoicing-settings",
      businessAddress: "invoicing-settings",
      businessEmail: "invoicing-settings",
      vatNumber: "invoicing-settings",
      invoicePrefix: "invoicing-settings",
      nextInvoiceSequence: "invoicing-settings",
      defaultPaymentTermsDays: "invoicing-settings",
    },
    notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
  },
});
