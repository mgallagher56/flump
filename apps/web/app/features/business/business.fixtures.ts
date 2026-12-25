import type {
  BusinessCostDto,
  BusinessDateDto,
  BusinessMoneyInDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
  BusinessPersonDto,
} from "@flump/api-contract";
import { DEFAULT_CURRENCY } from "@flump/format";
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
  paidByMemberId: null,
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

const date = (change: Partial<BusinessDateDto> & { id: string; name: string }) => ({
  dueOn: "2027-01-04",
  repeats: "yearly" as const,
  doneOn: null,
  notes: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: VERSION,
  ...change,
});
const moneyIn = (change: Partial<BusinessMoneyInDto> & { id: string; name: string }) => ({
  amount: 200.2,
  receivedOn: "2026-12-10",
  kind: "sales" as const,
  notes: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: VERSION,
  ...change,
});
const STATEMENT = id(41);
export const TAX_RETURN = id(42);
export const SALES = id(51);

/**
 * Active: hosting 4.60 a month, software 60% of 180.00 (108.00) a month, insurance 103.40 a year.
 * (4.60 + 108.00) x 12 + 103.40 = 1,454.60 a year, 121.22 a month.
 * In the bank: 1,000.00 typed for 1 December, then 200.20 and 500.00 came in. No payment since came
 * out of its bank, so 1,700.20. The whole bills are (4.60 + 180.00) x 12 + 103.40 = 2,318.60 a year,
 * so it covers 1,700.20 x 12 / 2,318.60 = 8.79, shown as 8.7 months.
 */
export const ACME = {
  business: {
    id: id(100),
    name: "Acme Ltd",
    balance: { amount: 1000, date: "2026-12-01" },
    ownerName: null,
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
  dates: [
    date({ id: TAX_RETURN, name: "Company Tax Return", dueOn: "2026-12-20" }),
    date({ id: STATEMENT, name: "Confirmation statement", doneOn: "2026-01-02" }),
    date({
      id: id(43),
      name: "Open a bank account",
      dueOn: "2026-11-01",
      repeats: "never",
      doneOn: "2026-10-28",
    }),
  ],
  moneyIn: [
    moneyIn({
      id: id(52),
      name: "Start-up money",
      amount: 500,
      receivedOn: "2026-12-11",
      kind: "owner",
    }),
    moneyIn({ id: SALES, name: "App sales" }),
  ],
  people: [],
  access: { role: "owner", memberId: null },
  currency: DEFAULT_CURRENCY,
} satisfies BusinessOverviewResponse;

export const NO_BUSINESS = {
  business: null,
  costs: [],
  payments: [],
  dates: [],
  moneyIn: [],
  people: [],
  access: null,
  currency: null,
} satisfies BusinessOverviewResponse;

const person = (change: Partial<BusinessPersonDto> & { id: string; name: string }) => ({
  role: "director" as const,
  joinedAt: null,
  left: false,
  invitedUntil: null,
  createdAt: VERSION,
  updatedAt: VERSION,
  ...change,
});
export const PRIYA = id(61);
export const SAM = id(62);
export const PEOPLE = [
  person({ id: PRIYA, name: "Priya", joinedAt: "2026-12-21T09:00:00.000Z" }),
  person({ id: SAM, name: "Sam", role: "bookkeeper" }),
] satisfies Array<BusinessPersonDto>;

export const ACME_SHARED = {
  ...ACME,
  business: { ...ACME.business, ownerName: "Alex" },
  payments: PAYMENTS.map((paid) =>
    paid.id === LAPTOP ? { ...paid, paidByMemberId: PRIYA } : paid,
  ),
  people: PEOPLE,
} satisfies BusinessOverviewResponse;

export const IDLE: SaveState = {
  saving: false,
  error: null,
  conflict: false,
  keyUsed: false,
  count: 0,
  answers: 0,
};
