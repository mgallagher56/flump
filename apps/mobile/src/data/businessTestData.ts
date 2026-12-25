import type {
  BusinessCostDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
} from "@flump/api-contract";

/** A business for the tests and the gallery, with sums worked by hand. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const VERSION = "2026-12-20T11:00:00.000Z";
export const TODAY = "2026-12-22";
export const HOSTING = id(1);
export const HOSTING_PAID = id(11);
export const DOMAIN_PAID = id(12);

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

const payment = (
  change: Partial<BusinessPaymentDto> & { id: string; name: string; paidOn: string },
) => ({
  costId: null,
  paidTo: null,
  amount: 10,
  original: null,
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

export const HOSTING_PAYMENT = payment({
  id: HOSTING_PAID,
  name: "December hosting",
  costId: HOSTING,
  paidTo: "Railway",
  paidOn: "2026-12-03",
  amount: 4.6,
  receiptFilename: "railway.pdf",
  receiptMimeType: "application/pdf",
});

/**
 * Active: hosting 4.60 a month, software 60% of 180.00 (108.00) a month, insurance 103.40 a year.
 * (4.60 + 108.00) x 12 + 103.40 = 1,454.60 a year, 121.22 a month.
 * Paid: 4.60 + 50% of 9.60 (4.80) + 103.40 + 60% of 180.00 (108.00) = 220.80, of which 4.80 and
 * 103.40 are owed back: 108.20.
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
  dates: [],
  moneyIn: [],
  payments: [
    payment({
      id: DOMAIN_PAID,
      name: "Domain",
      paidOn: "2026-12-10",
      amount: 9.6,
      original: { amount: 12, currency: "USD", rate: 1.25 },
      paidBy: "owner",
      sharePercent: 50,
    }),
    HOSTING_PAYMENT,
    payment({
      id: id(13),
      name: "Yearly cover",
      costId: id(3),
      paidOn: "2026-11-20",
      amount: 103.4,
      paidBy: "owner",
    }),
    payment({
      id: id(14),
      name: "Design tool",
      costId: id(2),
      paidOn: "2026-11-13",
      amount: 180,
      paidBy: "owner",
      sharePercent: 60,
      repaidOn: "2026-11-30",
    }),
  ],
} satisfies BusinessOverviewResponse;
