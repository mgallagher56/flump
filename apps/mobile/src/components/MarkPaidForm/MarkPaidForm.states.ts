import type { MarkPaidFormProps } from "./MarkPaidForm";

const noop = () => undefined;

export const markPaidFormStates = {
  today: {
    invoiceNumber: "INV-0001",
    issueDate: "2026-11-06",
    todayIso: "2026-11-21",
    onConfirm: noop,
    onCancel: noop,
  },
  issuedToday: {
    invoiceNumber: "INV-0006",
    issueDate: "2026-04-05",
    todayIso: "2026-04-05",
    onConfirm: noop,
    onCancel: noop,
  },
  saving: {
    invoiceNumber: "INV-0001",
    issueDate: "2026-11-06",
    todayIso: "2026-11-21",
    saving: true,
    onConfirm: noop,
    onCancel: noop,
  },
} satisfies Record<string, MarkPaidFormProps>;
