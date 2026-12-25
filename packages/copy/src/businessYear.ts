import { BUSINESS_YEAR_MAX_DAYS, daysInPeriod } from "@flump/finance-engine/business-money";
import type { BusinessPeriod, BusinessYear } from "@flump/finance-engine/business-money";

export const BUSINESS_YEAR = {
  title: "For your accountant",
  description: "Download a year of payments, money in and receipts as one file to send to them.",
  open: "Get a year pack",
  formTitle: "Year pack",
  from: "First day",
  fromMissing: "Enter the full date of the first day.",
  to: "Last day",
  toHint: "Often the last day of your business's accounting year.",
  toMissing: "Enter the full date of the last day.",
  toBefore: "Enter a day that is not before the first one.",
  toFar: "Enter a day within 18 months of the first one.",
  holds: "What it will have in it",
  payments: "Payments",
  noReceipt: "Payments with no receipt",
  paid: "The business's part of what was paid",
  sales: "Sales",
  owed: "Owed to you on the last day",
  record:
    "It holds what you typed into Flump. Your accountant will still need your bank statements.",
  download: "Download",
  pending: "Preparing your file",
  done: "Your download has started.",
  close: "Close",
  /** Phone. Said before the file is shared, as for the data export. */
  sharing: "Once you share the file, Flump can no longer protect it.",
  /** Phone. On the form when the connection drops. */
  offline: "Making the file needs a connection. Try again once you reconnect.",
} as const;

export interface BusinessPeriodProblems {
  from?: string;
  to?: string;
}

const isFullDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** What is wrong with the days as typed. Empty when a pack can be made for them. */
export function businessPeriodProblems(period: BusinessPeriod): BusinessPeriodProblems {
  const from = isFullDate(period.from) ? undefined : BUSINESS_YEAR.fromMissing;
  if (!isFullDate(period.to)) {
    return { from, to: BUSINESS_YEAR.toMissing };
  }
  if (from) {
    return { from };
  }
  if (period.to < period.from) {
    return { to: BUSINESS_YEAR.toBefore };
  }
  return daysInPeriod(period) > BUSINESS_YEAR_MAX_DAYS ? { to: BUSINESS_YEAR.toFar } : {};
}

type Figure =
  | { id: string; label: string; count: number }
  | { id: string; label: string; amount: number };

/** What the pack will hold, line by line, so a missing receipt can be added before it is sent. */
export const businessYearFigures = (
  year: BusinessYear<{ receiptFilename?: string | null }, unknown>,
): Array<Figure> => [
  { id: "payments", label: BUSINESS_YEAR.payments, count: year.payments.length },
  {
    id: "no-receipt",
    label: BUSINESS_YEAR.noReceipt,
    count: year.payments.filter((p) => !p.receiptFilename).length,
  },
  { id: "paid", label: BUSINESS_YEAR.paid, amount: year.paid },
  { id: "sales", label: BUSINESS_YEAR.sales, amount: year.sales },
  { id: "owed", label: BUSINESS_YEAR.owed, amount: year.owedAtEnd },
];
