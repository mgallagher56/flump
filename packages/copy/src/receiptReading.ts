/**
 * The words of "Fill in from receipt" (an expense form filled in by AI for the person to check
 * and save) and its Settings switch, read by web and the phone.
 *
 * Facts only (advice policy R1, R2): the category is what the receipt looks like, for the person to
 * check. Nothing here says that a cost is allowable.
 *
 * How a read receipt goes into the form (`fillFromReceipt`) is here too, beside the line that says
 * what it did, so both apps fill in and keep the same fields.
 */
import { RECEIPT_READING_SOURCES } from "@flump/api-contract";
import type {
  ReceiptReading,
  ReceiptReadingSource,
  ReceiptUnreadReason,
} from "@flump/api-contract";
import { currencyWords, DEFAULT_CURRENCY } from "@flump/format";

const WHAT_IS_SENT =
  "The whole receipt, each time you ask. It can show names, addresses, part of a card number and what was bought, such as medicine.";
const WHO_TO =
  "Anthropic, which runs Claude, in the US. Not used to train AI. Deleted within 30 days, unless the law or Anthropic's safety rules need it kept longer.";

export const RECEIPT_READING = {
  fill: "Fill in from receipt",
  hint: "AI reads this receipt and fills in the form. You check it and save.",
  reading: "Reading your receipt",
  offline: "Needs a connection",
  notReceipt: "This does not look like a receipt. Fill in the form yourself, or try another file.",
  consent: {
    heading: "Turn on receipt reading",
    whatLabel: "What is sent",
    what: WHAT_IS_SENT,
    whoLabel: "Who to",
    who: WHO_TO,
    turnOn: "Turn on and send",
    notNow: "Not now",
    failed: "We could not turn on receipt reading. Nothing was sent. Try again.",
  },
  failed: {
    busy: "We could not read a receipt just now. Try again in a few minutes.",
    limit: "No more receipts can be read today. Try again tomorrow, or fill in the form yourself.",
    tooLong: "This PDF is too long to read. Try one of about 5 pages or fewer.",
    error: "We could not read this receipt. Fill in the form yourself, or try another file.",
    rateLimited: "No more receipts can be read just now. Try again in an hour.",
    noReply: "We could not get an answer. Try again.",
    closed: "Receipt reading is not available just now. Fill in the form yourself.",
    sessionEnded: "Your session has ended. Sign in again to read a receipt.",
  },
} as const;

/** Settings' "Receipt reading" switch: the same opt-in as the expense form's first press. */
export const RECEIPT_READING_SETTING = {
  label: "Receipt reading",
  hintOn: "When you ask, AI reads a receipt and fills in the expense for you to check.",
  hintOff: `Lets AI read a receipt and fill in the expense for you to check. What is sent: ${WHAT_IS_SENT} Who to: ${WHO_TO}`,
  turnedOn: "Receipt reading turned on.",
  turnedOff: "Receipt reading turned off.",
  failed: "We could not save this choice. Nothing has changed. Try again.",
} as const;

/** Why a receipt was not read, by the server's reason. */
export function receiptUnreadLine(reason: ReceiptUnreadReason): string {
  return reason === "too_long" ? RECEIPT_READING.failed.tooLong : RECEIPT_READING.failed[reason];
}

/** The parts of the form a receipt can fill in, in the order the line names them. */
export const RECEIPT_FIELDS = ["name", "amount", "date", "category"] as const;
export type ReceiptField = (typeof RECEIPT_FIELDS)[number];

/** "name, amount and date". Joined by hand: the phone app's Hermes has no `Intl.ListFormat`. */
const listed = (fields: ReadonlyArray<ReceiptField>): string => {
  const names = RECEIPT_FIELDS.filter((field) => fields.includes(field));
  const last = names.at(-1) ?? "";
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${last}` : last;
};

/**
 * What a read did to the form: "Filled in the name, amount and date. Check them before you save. We
 * could not read the category." `foreign` is a total in another currency, which is never filled in.
 */
export function receiptFilledLine({
  filled,
  blank,
  foreign,
}: {
  filled: ReadonlyArray<ReceiptField>;
  blank: ReadonlyArray<ReceiptField>;
  foreign: boolean;
}): string {
  const unread = blank.filter((field) => !(foreign && field === "amount"));
  if (filled.length === 0 && blank.length === 0) {
    return "Nothing left to fill in. What you entered is kept.";
  }
  return [
    filled.length > 0
      ? `Filled in the ${listed(filled)}. Check ${filled.length === 1 ? "it" : "them"} before you save.`
      : null,
    foreign
      ? `This receipt is not in ${currencyWords(DEFAULT_CURRENCY)}, so add the amount in ${currencyWords(DEFAULT_CURRENCY)} yourself.`
      : null,
    unread.length > 0 ? `We could not read the ${listed(unread)}.` : null,
  ]
    .filter((part) => part !== null)
    .join(" ");
}

/** The source a record's receipt can be read for: an expense of a trade or a rental only. */
export const receiptSourceOf = (record: {
  type: "income" | "expense";
  source: string;
}): ReceiptReadingSource | null =>
  record.type === "expense"
    ? (RECEIPT_READING_SOURCES.find((source) => source === record.source) ?? null)
    : null;

/** The fields of an expense form that a read receipt may change. */
export interface ReceiptFillable {
  name: string;
  /** null while the field is empty. */
  amount: number | null;
  /** "YYYY-MM-DD", or "" for none. */
  date: string;
  category: string;
  frequency: string;
  endDate: string;
}

/** A read receipt put into the form, and what `receiptFilledLine` says about it. */
export interface FilledForm<T extends ReceiptFillable> {
  form: T;
  /** `untouched` for the next read: what this one put in can be replaced by another receipt's. */
  untouched: T;
  filled: Array<ReceiptField>;
  blank: Array<ReceiptField>;
  foreign: boolean;
}

/**
 * Puts what was read into the form. `untouched` is the form as Flump last set it, so a field that
 * differs from it is the person's own and stays. A receipt is one payment, so the record becomes
 * one-off. What could not be read goes back to empty (the category to the form's first), so neither
 * the form's starting date nor an earlier receipt's figures are left as if they were this one's. A total in another currency is never put in the amount: the server sends it as no
 * amount and its currency. `categories` are the ids the form offers, in
 * its order.
 */
export function fillFromReceipt<T extends ReceiptFillable>(
  now: T,
  untouched: T,
  reading: ReceiptReading,
  categories: ReadonlyArray<string>,
): FilledForm<T> {
  const foreign = reading.currency !== null && reading.currency !== DEFAULT_CURRENCY;
  const read = {
    name: reading.merchant,
    amount: foreign ? null : reading.amount,
    date: reading.date,
    category:
      reading.category !== null && categories.includes(reading.category) ? reading.category : null,
  };
  const open = RECEIPT_FIELDS.filter((field) => now[field] === untouched[field]);
  const filled = open.filter((field) => read[field] !== null);
  const next = {
    name: read.name ?? "",
    amount: read.amount,
    date: read.date ?? "",
    category: read.category ?? categories[0] ?? now.category,
  };
  const change: Partial<ReceiptFillable> = Object.fromEntries(
    open.map((field) => [field, next[field]]),
  );
  if (now.frequency === untouched.frequency && now.endDate === untouched.endDate) {
    change.frequency = "one-off";
    change.endDate = "";
  }
  return {
    form: { ...now, ...change },
    untouched: { ...untouched, ...change },
    filled,
    blank: open.filter((field) => read[field] === null),
    foreign: foreign && open.includes("amount"),
  };
}
