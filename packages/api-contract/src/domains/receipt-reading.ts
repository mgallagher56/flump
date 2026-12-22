import { z } from "zod";
import { IsoDate, Money } from "../primitives.js";

/**
 * Reading a receipt into an expense draft with AI (owner choice, 22 December 2026: "Read and fill
 * in first"). The person sends one receipt file; the backend has a model read it and answers with
 * what the expense form can be filled in with. Nothing is saved: the person checks the draft and
 * saves the expense themselves. Behind the `receiptReading` rollout flag (default off) and the
 * RECEIPT_READING_ENABLED switch, and only for a person who has turned receipt reading on.
 */

/** The income sources whose expenses can have a receipt read. */
export const RECEIPT_READING_SOURCES = ["self-employed", "rental"] as const;
export const ReceiptReadingSource = z.enum(RECEIPT_READING_SOURCES);
export type ReceiptReadingSource = z.infer<typeof ReceiptReadingSource>;

/** POST /v1/tax-records/read-receipt: whose expense it is for. The file is the raw body. */
export const ReadReceiptQuery = z.strictObject({ source: ReceiptReadingSource });
export type ReadReceiptQuery = z.infer<typeof ReadReceiptQuery>;

/** What was read. Null is a field left blank for the person to fill in. */
export const ReceiptReading = z.strictObject({
  /** The business paid, as printed. */
  merchant: z.string().nullable(),
  date: IsoDate.nullable(),
  /** The total paid, in pounds. Null when the receipt is in another currency (`currency`). */
  amount: Money.nullable(),
  /** The three-letter code of the total, when it could be read. */
  currency: z.string().nullable(),
  /** An expense category of the source asked for (`TAX_RECORD_CATEGORIES`). */
  category: z.string().nullable(),
});
export type ReceiptReading = z.infer<typeof ReceiptReading>;

/**
 * Why a receipt was not read, as a code only:
 * - `busy`: the model is overloaded, or today's spend across Flump reached its cap.
 * - `limit`: the person has had the most receipts read allowed in one day.
 * - `too_long`: a PDF with more pages than Flump reads.
 * - `error`: a timeout, a refusal, a cut-off answer or any other failure.
 */
export const ReceiptUnreadReason = z.enum(["busy", "limit", "too_long", "error"]);
export type ReceiptUnreadReason = z.infer<typeof ReceiptUnreadReason>;

/** POST /v1/tax-records/read-receipt answer, by `status`. */
export const ReadReceiptResponse = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("read"), reading: ReceiptReading }),
  /** The file is not a receipt, invoice or bill. */
  z.strictObject({ status: z.literal("not_receipt") }),
  z.strictObject({ status: z.literal("unread"), reason: ReceiptUnreadReason }),
]);
export type ReadReceiptResponse = z.infer<typeof ReadReceiptResponse>;

/** GET /v1/receipt-reading/status and PUT /v1/me/receipt-reading-consent. */
export const ReceiptReadingStatusResponse = z.strictObject({
  /** Whether receipt reading is open to this person (the flags and the server switch). */
  enabled: z.boolean(),
  /** Whether the person has agreed to their receipts being sent to the AI provider. */
  optedIn: z.boolean(),
});
export type ReceiptReadingStatusResponse = z.infer<typeof ReceiptReadingStatusResponse>;

/** PUT /v1/me/receipt-reading-consent: turn receipt reading on or off. */
export const ReceiptReadingConsentRequest = z.strictObject({ enabled: z.boolean() });
export type ReceiptReadingConsentRequest = z.infer<typeof ReceiptReadingConsentRequest>;
