import type { ReceiptFieldProps } from "./ReceiptField";

const base = {
  draft: {
    offered: true,
    change: { kind: "keep" },
    saved: null,
    file: null,
    preparing: false,
    error: null,
    pick: async () => undefined,
    remove: () => undefined,
  },
  title: "Receipt",
  onView: () => undefined,
  testID: "receipt",
} satisfies ReceiptFieldProps;

export const receiptFieldStates = {
  none: base,
  saved: {
    ...base,
    draft: { ...base.draft, saved: { name: "railway.pdf", mimeType: "application/pdf" } },
  },
  preparing: { ...base, draft: { ...base.draft, preparing: true } },
  refused: {
    ...base,
    draft: { ...base.draft, error: "Choose a PNG, JPEG, WebP or PDF file." },
  },
} satisfies Record<string, ReceiptFieldProps>;
