import {
  INVOICE_INCOME_ROWS,
  INVOICE_STATUS_ROWS,
  MANY_INVOICE_STATUS_ROWS,
} from "@flump/finance-engine/imports-fixtures";
import type { InvoiceStatusSheetProps } from "./InvoiceStatusSheet";

const noop = () => {};
const base = {
  visible: true,
  selfAssessmentAreaOn: true,
  changes: INVOICE_STATUS_ROWS,
  onConfirm: noop,
  onCancel: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const invoiceStatusSheetStates = {
  issueAndPay: base,
  issueOne: { ...base, changes: INVOICE_STATUS_ROWS.slice(0, 1) },
  saving: { ...base, pending: true },
  failed: { ...base, error: "The changes could not be saved." },
  many: { ...base, changes: MANY_INVOICE_STATUS_ROWS },
  addIncome: { ...base, changes: INVOICE_INCOME_ROWS },
  withTaxRecords: { ...base, taxRecordsToo: true },
} satisfies Record<string, InvoiceStatusSheetProps>;
