import { ACME, ACME_SHARED, ALONE, TODAY } from "../../data/businessTestData";
import type { BusinessPaymentFormProps } from "./BusinessPaymentForm";

const noop = () => undefined;

const base = {
  payment: null,
  costs: ACME.costs,
  faces: ALONE,
  currency: "GBP",
  today: TODAY,
  pickReceipt: async () => ({ kind: "cancelled" }),
  onSave: noop,
  onDelete: noop,
  onViewReceipt: noop,
  onCancel: noop,
} satisfies BusinessPaymentFormProps;

const [domain = null, hosting = null] = ACME.payments;

export const businessPaymentFormStates = {
  add: base,
  /** With its receipt. */
  edit: { ...base, payment: hosting },
  /** Bought abroad with the person's own money, half of it for the business. */
  editOwed: { ...base, payment: domain },
  shared: {
    ...base,
    faces: { ownerName: "Alex", people: ACME_SHARED.people, memberId: null },
    payment: ACME_SHARED.payments[0] ?? null,
  },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, BusinessPaymentFormProps>;
