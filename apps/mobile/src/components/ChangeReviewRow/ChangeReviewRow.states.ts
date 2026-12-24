import type { ChangeRow } from "@flump/finance-engine/imports";
import type { ChangeReviewRowProps } from "./ChangeReviewRow";

const noop = () => {};

const WORK_LOG_EDIT: ChangeRow = {
  ref: "w1",
  kind: "work_log",
  action: "edit",
  status: "ready",
  possibleDuplicate: false,
  title: "Website changes",
  fields: [
    { name: "hoursWorked", before: 3, after: 4, format: "number" },
    { name: "hourlyRate", before: 45, after: 50, format: "money" },
    { name: "date", before: "2026-12-01", after: "2026-12-02", format: "date" },
  ],
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const changeReviewRowStates = {
  edit: { row: WORK_LOG_EDIT, ticked: true, onToggle: noop },
  editUnticked: { row: WORK_LOG_EDIT, ticked: false, onToggle: noop },
  add: {
    row: {
      ref: "b1",
      kind: "budget_entry",
      action: "add",
      status: "ready",
      possibleDuplicate: false,
      title: "Gym membership",
      fields: [
        { name: "amount", before: null, after: 32, format: "money" },
        { name: "category", before: null, after: "expenses", format: "text" },
        { name: "frequency", before: null, after: "monthly", format: "text" },
      ],
    },
    ticked: true,
    onToggle: noop,
  },
  duplicate: {
    row: {
      ref: "w2",
      kind: "work_log",
      action: "add",
      status: "ready",
      possibleDuplicate: true,
      title: "Website changes",
      fields: [{ name: "hoursWorked", before: null, after: 4, format: "number" }],
    },
    ticked: false,
    onToggle: noop,
  },
  ownNumber: {
    row: {
      ref: "i1",
      kind: "invoice",
      action: "add",
      status: "ready",
      possibleDuplicate: false,
      title: "STUDIO-17: Acme Ltd",
      fields: [
        { name: "invoiceNumber", before: null, after: "STUDIO-17", format: "text" },
        { name: "total", before: null, after: 180, format: "money" },
      ],
    },
    ticked: true,
    onToggle: noop,
  },
  remove: {
    row: {
      ref: "t1",
      kind: "tax_record",
      action: "delete",
      status: "ready",
      possibleDuplicate: false,
      title: "Flat rent",
      fields: [{ name: "amount", before: 900, after: null, format: "money" }],
    },
    ticked: true,
    onToggle: noop,
  },
  businessDetails: {
    row: {
      ref: "s1",
      kind: "invoicing_settings",
      action: "edit",
      status: "ready",
      possibleDuplicate: false,
      confirm: "business_details",
      title: "Invoicing settings",
      fields: [
        { name: "businessName", before: "Marsh Web", after: "Marsh Web Ltd", format: "text" },
        { name: "vatNumber", before: null, after: "GB123456789", format: "text" },
      ],
    },
    ticked: false,
    onToggle: noop,
  },
  conflict: {
    row: { ...WORK_LOG_EDIT, ref: "w3", status: "conflict", code: "stale_target" },
    ticked: false,
    onToggle: noop,
    changed: true,
  },
  blocked: {
    row: {
      ref: "i1",
      kind: "invoice",
      action: "edit",
      status: "blocked",
      code: "locked",
      possibleDuplicate: false,
      title: "Invoice INV-0007",
      fields: [{ name: "total", before: 450, after: 500, format: "money" }],
    },
    ticked: false,
    onToggle: noop,
  },
  usedByAnother: {
    row: WORK_LOG_EDIT,
    ticked: true,
    onToggle: noop,
    usedByKinds: ["invoice"],
  },
  saving: { row: WORK_LOG_EDIT, ticked: true, onToggle: noop, disabled: true },
} satisfies Record<string, ChangeReviewRowProps>;
