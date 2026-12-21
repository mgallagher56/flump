import type { TaxReceiptViewerProps } from "./TaxReceiptViewer";

const noop = () => undefined;

const base = {
  recordName: "Printer ink",
  filename: "ink-receipt.jpg",
  mimeType: "image/jpeg",
  onOpen: noop,
  onClose: noop,
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const taxReceiptViewerStates = {
  /** The file is being fetched. */
  loading: { ...base, state: { status: "loading" } },
  /** An image, fetched to the cache folder and shown. */
  image: { ...base, state: { status: "ready", uri: "file:///cache/receipts/receipt-1.jpeg" } },
  /** A PDF: the file tile and Open. */
  pdf: {
    ...base,
    filename: "boiler-invoice.pdf",
    mimeType: "application/pdf",
    state: { status: "ready", uri: "file:///cache/receipts/receipt-2.pdf" },
  },
  /** The file could not be fetched. */
  failed: { ...base, state: { status: "failed" } },
} satisfies Record<string, TaxReceiptViewerProps>;
