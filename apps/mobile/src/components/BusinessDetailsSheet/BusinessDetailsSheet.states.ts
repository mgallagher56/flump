import type { ChangeRow } from "@flump/finance-engine/imports";
import type { BusinessDetailsSheetProps } from "./BusinessDetailsSheet";

const noop = () => {};

const SETTINGS: ChangeRow = {
  ref: "s1",
  kind: "invoicing_settings",
  action: "edit",
  status: "ready",
  possibleDuplicate: false,
  confirm: "business_details",
  title: "Invoicing settings",
  fields: [
    { name: "businessName", before: "Marsh Web", after: "Marsh Web Ltd", format: "text" },
    { name: "businessEmail", before: null, after: "hello@example.test", format: "text" },
    { name: "defaultHourlyRate", before: 45, after: 50, format: "money" },
  ],
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const businessDetailsSheetStates = {
  open: { visible: true, changes: [SETTINGS], onConfirm: noop, onCancel: noop },
  looksLikeBankDetails: {
    visible: true,
    changes: [
      {
        ...SETTINGS,
        fields: [
          {
            name: "businessAddress",
            before: "12 Mill Lane",
            after: "Pay to sort code 12-34-56",
            format: "text",
          },
        ],
      },
    ],
    onConfirm: noop,
    onCancel: noop,
  },
  saving: { visible: true, changes: [SETTINGS], onConfirm: noop, onCancel: noop, pending: true },
  failed: {
    visible: true,
    changes: [SETTINGS],
    onConfirm: noop,
    onCancel: noop,
    error:
      "The changes could not be saved, so your records are as they were. Try again in a moment.",
  },
} satisfies Record<string, BusinessDetailsSheetProps>;
