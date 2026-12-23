import type { ReadReceiptResponse } from "@flump/api-contract";
import type { ReceiptReadingClient } from "../../data/receiptReading";
import type { ReceiptReaderProps } from "./ReceiptReader";

const READ: ReadReceiptResponse = {
  status: "read",
  reading: {
    merchant: "Bell Hardware",
    date: "2026-07-14",
    amount: 29.74,
    currency: "GBP",
    category: "office_costs",
  },
};

/** A client that answers every read with one made-up receipt. */
export const receiptReaderClient = (optedIn: boolean): ReceiptReadingClient => ({
  status: async () => ({ enabled: true, optedIn }),
  setConsent: async (enabled) => ({ enabled: true, optedIn: enabled }),
  read: async () => READ,
});

const base = {
  file: { uri: "file:///cache/till.jpg", name: "till.jpg", mimeType: "image/jpeg" },
  source: "self-employed",
  onReadingChange: () => undefined,
  onRead: () => "Filled in the name, amount, date and category. Check them before you save.",
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const receiptReaderStates = {
  /** Not turned on yet: a press opens the consent step in place. */
  firstTime: { ...base, client: receiptReaderClient(false) },
  /** Turned on: a press reads the receipt. */
  turnedOn: { ...base, client: receiptReaderClient(true) },
  /** A PDF is not read. */
  pdf: {
    ...base,
    file: { uri: "file:///cache/bill.pdf", name: "bill.pdf", mimeType: "application/pdf" },
    client: receiptReaderClient(true),
  },
} satisfies Record<string, ReceiptReaderProps>;
