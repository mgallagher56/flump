/** The example figures in the pictures of what Flump Plus adds, on the website and the phone. */
import { formatCurrency } from "@flump/format";

export const plusExamplePlans = () =>
  [
    ["New job", "Pay goes up in January"],
    ["Higher energy bills", `Energy costs ${formatCurrency(40)} more a month`],
    ["Moving home", `The move costs ${formatCurrency(2400)} in June`],
  ] as const;

/** Left over in 12 months, by the example household's figures and with the first plan. */
export const EXAMPLE_LEFT_OVER = { yours: 3684, withPlan: 6555 } as const;

export const EXAMPLE_NEXT_DATES = [
  { when: "June 2027", what: "Phone contract ends.", area: "budget", isEstimate: false },
  {
    when: "April 2028",
    what: "House deposit could be reached.",
    area: "savings",
    isEstimate: true,
  },
  {
    when: "June 2028",
    what: "The fixed rate on Mortgage ends.",
    area: "mortgage",
    isEstimate: false,
  },
  { when: "August 2029", what: "Car loan could be paid off.", area: "debt", isEstimate: true },
] as const;

/**
 * A question about the example household's own pay and housing, and one with a made-up date. The
 * middle part of each answer is the figure it gives.
 */
export const plusExampleChat = () =>
  [
    {
      question: "How much of my pay goes on housing?",
      answer: [
        "Your housing costs are ",
        `${formatCurrency(812)} a month`,
        `. That is 33% of the ${formatCurrency(2469)} you take home.`,
      ],
    },
    {
      question: "When could I pay off the car loan?",
      answer: ["Flump’s estimate is ", "August 2029", ", if you keep paying what you pay now."],
    },
  ] as const;

export const EXAMPLE_INVOICES = [
  ["Hartley Studio", 640],
  ["Oak and Ash", 180],
  ["Elm Bakery", 95],
  ["Fern Cafe", 310],
  ["Hartley Studio", 720],
  ["Oak and Ash", 260],
] as const;

/** More receipts than the free plan holds. */
export const EXAMPLE_RECEIPTS = 31;

export const PLUS_PICTURES = {
  leftOver: "New job, left over in the next 12 months",
  aiApp: "Your AI app",
  freeInvoices: (free: number) => `${free} a month on the free plan`,
  plusInvoices: "No limit with Plus",
  receipts: `${EXAMPLE_RECEIPTS} receipts this tax year`,
  freeReceipts: (free: number) => `The free plan holds ${free}.`,
  plusReceipts: "Plus has no limit.",
  toCheck: "2 work log entries to check",
  toCheckHint: "Your AI assistant sent these. Nothing is saved until you check it.",
} as const;
