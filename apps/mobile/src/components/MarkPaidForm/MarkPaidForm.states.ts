import type { MarkPaidFormProps } from "./MarkPaidForm";

const noop = () => undefined;

export const markPaidFormStates = {
  today: {
    invoiceNumber: "INV-0001",
    issueDate: "2026-11-06",
    todayIso: "2026-11-21",
    otherIncomeTaxYears: [],
    onConfirm: noop,
    onCancel: noop,
  },
  outsideUk: {
    invoiceNumber: "INV-0001",
    issueDate: "2026-11-06",
    todayIso: "2026-11-21",
    otherIncomeTaxYears: [],
    ukRules: false,
    selfAssessmentOn: false,
    onConfirm: noop,
    onCancel: noop,
  },
  issuedToday: {
    invoiceNumber: "INV-0006",
    issueDate: "2026-04-05",
    todayIso: "2026-04-05",
    otherIncomeTaxYears: [],
    onConfirm: noop,
    onCancel: noop,
  },
  otherIncomeThatYear: {
    invoiceNumber: "INV-0001",
    issueDate: "2026-11-06",
    todayIso: "2026-11-21",
    otherIncomeTaxYears: ["2026/27"],
    onConfirm: noop,
    onCancel: noop,
  },
  changeDate: {
    invoiceNumber: "INV-0001",
    issueDate: "2026-03-20",
    payment: { paidDate: "2026-04-10", recordDate: "2026-04-10" },
    todayIso: "2026-11-21",
    otherIncomeTaxYears: ["2025/26"],
    onConfirm: noop,
    onCancel: noop,
  },
} satisfies Record<string, MarkPaidFormProps>;
