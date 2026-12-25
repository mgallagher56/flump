import type {
  BusinessCostDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
} from "@flump/api-contract";
import type { SaveState } from "~/hooks/useIntentSave";

/** A business for the tests and stories, with sums worked by hand. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const VERSION = "2026-12-20T11:00:00.000Z";
export const TODAY = "2026-12-22";
export const HOSTING = id(1);

const cost = (change: Partial<BusinessCostDto> & { id: string; name: string }) => ({
  paidTo: null,
  amount: 10,
  original: null,
  frequency: "monthly" as const,
  status: "active" as const,
  dueDate: null,
  sharePercent: null,
  notes: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: VERSION,
  ...change,
});

const payment = (change: Partial<BusinessPaymentDto> & { id: string; name: string }) => ({
  costId: null,
  paidTo: null,
  amount: 10,
  original: null,
  paidOn: "2026-12-03",
  paidBy: "business" as const,
  sharePercent: null,
  repaidOn: null,
  notes: null,
  receiptFilename: null,
  receiptMimeType: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: VERSION,
  ...change,
});
export const HOSTING_BILL = id(21);
export const LAPTOP = id(22);

/**
 * Owed: hosting 4.60 and 60% of a 1,000.00 laptop (600.00), so 604.60 for 2 payments. With the
 * insurance and the fee already paid back, 604.60 + 103.40 + 50.00 = 758.00 paid.
 */
const PAYMENTS = [
  payment({
    id: HOSTING_BILL,
    costId: HOSTING,
    name: "December hosting",
    paidTo: "Railway",
    amount: 4.6,
    paidBy: "owner",
    receiptFilename: "hosting december.pdf",
    receiptMimeType: "application/pdf",
  }),
  payment({ id: LAPTOP, name: "Laptop", amount: 1000, sharePercent: 60, paidBy: "owner" }),
  payment({ id: id(23), costId: id(3), name: "Insurance", amount: 103.4, paidOn: "2026-11-20" }),
  payment({
    id: id(24),
    name: "Company formation",
    amount: 50,
    paidOn: "2026-10-01",
    paidBy: "owner",
    repaidOn: "2026-11-01",
  }),
];

/**
 * Active: hosting 4.60 a month, software 60% of 180.00 (108.00) a month, insurance 103.40 a year.
 * (4.60 + 108.00) x 12 + 103.40 = 1,454.60 a year, 121.22 a month.
 */
export const ACME = {
  business: {
    id: id(100),
    name: "Acme Ltd",
    balance: null,
    createdAt: VERSION,
    updatedAt: VERSION,
  },
  costs: [
    cost({ id: HOSTING, name: "Hosting", paidTo: "Railway", amount: 4.6, dueDate: "2026-12-03" }),
    cost({ id: id(2), name: "Software", amount: 180, dueDate: "2026-12-13", sharePercent: 60 }),
    cost({ id: id(3), name: "Insurance", amount: 103.4, frequency: "yearly" }),
    cost({ id: id(4), name: "Usage", amount: null, frequency: "as-you-go" }),
    cost({
      id: id(5),
      name: "App store",
      paidTo: "Apple",
      amount: 75,
      original: { amount: 99, currency: "USD", rate: 1.32 },
      frequency: "yearly",
      status: "planned",
    }),
    cost({ id: id(6), name: "Old host", amount: 5, status: "ended", dueDate: "2026-06-01" }),
  ],
  payments: PAYMENTS,
  dates: [],
  moneyIn: [],
} satisfies BusinessOverviewResponse;

export const IDLE: SaveState = {
  saving: false,
  error: null,
  conflict: false,
  keyUsed: false,
  count: 0,
  answers: 0,
};
