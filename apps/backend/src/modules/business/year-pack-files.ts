import type { BusinessYearPackQuery, ReceiptMimeType } from "@flump/api-contract";
import { businessShare, owedByPerson } from "@flump/finance-engine/business-costs";
import { isOwedAtEnd } from "@flump/finance-engine/business-money";
import type { BusinessYear } from "@flump/finance-engine/business-money";
import { formatCsvRow } from "../../common/csv-export";
import type { BusinessMoneyIn } from "../../entities/business-money-in.entity";
import type { BusinessPayment } from "../../entities/business-payment.entity";
import { RECEIPT_EXTENSION } from "../../receipts/receipt-files";

export interface YearPackRecords {
  business: string;
  currency: string;
  period: BusinessYearPackQuery;
  year: BusinessYear<BusinessPayment, BusinessMoneyIn>;
  costs: ReadonlyMap<string, string>;
  ownerName: string | null;
  people: ReadonlyMap<string, string>;
}

export type PackedReceipts = ReadonlyMap<string, string | null>;

const BYTE_ORDER_MARK = "\uFEFF";
const NAME_MAX = 60;

const KIND = { sales: "Sales", owner: "Put in by an owner or director", other: "Other" } as const;

const ownerLabel = ({ ownerName }: YearPackRecords): string =>
  ownerName === null ? "The owner" : `${ownerName} (owner)`;

const personLabel = (records: YearPackRecords, memberId: string | null): string =>
  (memberId === null ? undefined : records.people.get(memberId)) ?? ownerLabel(records);

const sheet = (rows: ReadonlyArray<ReadonlyArray<unknown>>): string =>
  `${BYTE_ORDER_MARK}${rows.map(formatCsvRow).join("")}`;

export const yearPackFileName = ({ to }: BusinessYearPackQuery): string =>
  `business-year-pack-${to}.zip`;

export function packedReceiptName(
  number: number,
  payment: Pick<BusinessPayment, "name" | "paidOn">,
  type: ReceiptMimeType,
): string {
  const words = payment.name
    .normalize("NFC")
    .replaceAll(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
  const name = Array.from(words).slice(0, NAME_MAX).join("").trim();
  const parts = [String(number).padStart(4, "0"), payment.paidOn, name].filter(Boolean);
  return `Receipts/${parts.join(" ")}.${RECEIPT_EXTENSION[type]}`;
}

function receiptCell(payment: BusinessPayment, receipts: PackedReceipts): string {
  if (payment.receiptKey === null) {
    return "No receipt";
  }
  return receipts.get(payment.id) ?? "The receipt could not be read";
}

const paymentsSheet = (records: YearPackRecords, receipts: PackedReceipts): string =>
  sheet([
    [
      "Number",
      "Date paid",
      "What it was for",
      "Paid to",
      `Amount (${records.currency})`,
      "Part for the business (%)",
      `Part for the business (${records.currency})`,
      "Paid by",
      "Paid back on",
      "Price in another currency",
      "Other currency",
      "Exchange rate",
      "Regular cost",
      "Notes",
      "Receipt",
    ],
    ...records.year.payments.map((p, i) => [
      i + 1,
      p.paidOn,
      p.name,
      p.paidTo,
      p.amount,
      p.sharePercent ?? 100,
      businessShare(p.amount, p.sharePercent),
      p.paidBy === "business" ? "The business" : personLabel(records, p.paidByMemberId),
      p.repaidOn,
      p.originalAmount,
      p.originalCurrency,
      p.rate,
      p.costId === null ? null : records.costs.get(p.costId),
      p.notes,
      receiptCell(p, receipts),
    ]),
  ]);

const moneyInSheet = ({ currency, year }: YearPackRecords): string =>
  sheet([
    ["Date received", "What it was", "Kind", `Amount (${currency})`, "Notes"],
    ...year.moneyIn.map((m) => [m.receivedOn, m.name, KIND[m.kind], m.amount, m.notes]),
  ]);

function ownMoneySheet(records: YearPackRecords): string {
  const { currency, period, year } = records;
  return sheet([
    [
      "Date paid",
      "Paid by",
      "What it was for",
      "Paid to",
      `Part for the business (${currency})`,
      "Paid back on",
      `Still owed on ${period.to} (${currency})`,
    ],
    ...year.ownerPaid.map((p) => {
      const part = businessShare(p.amount, p.sharePercent);
      const owed = isOwedAtEnd(p, period);
      const who = personLabel(records, p.paidByMemberId);
      return [p.paidOn, who, p.name, p.paidTo, part, p.repaidOn, owed ? part : 0];
    }),
  ]);
}

function owedLines(records: YearPackRecords): Array<[string, number]> {
  if (records.people.size === 0) {
    return [];
  }
  const { period, year } = records;
  const open = year.ownerPaid.flatMap((p) =>
    isOwedAtEnd(p, period)
      ? [
          {
            amount: p.amount,
            sharePercent: p.sharePercent,
            paidBy: p.paidBy,
            paidByMemberId: p.paidByMemberId,
            repaidOn: null,
          },
        ]
      : [],
  );
  return owedByPerson(open).map(({ memberId, owedBack }) => [
    `Still owed to ${personLabel(records, memberId)} on ${period.to}`,
    owedBack,
  ]);
}

function summarySheet(records: YearPackRecords, receipts: PackedReceipts): string {
  const { business, currency, period, year } = records;
  const missing = year.payments.filter((p) => p.receiptKey === null).length;
  const unreadable = [...receipts.values()].filter((name) => name === null).length;
  return sheet([
    ["Business", business],
    ["First day", period.from],
    ["Last day", period.to],
    ["Currency", currency],
    [],
    ["Money in", "Amount"],
    ["Sales", year.sales],
    ["Other money in", year.other],
    ["Put in by an owner or director", year.putIn],
    [],
    ["Payments, only the part for the business", "Amount"],
    ["Paid by the business", year.paidByBusiness],
    ["Paid by people with their own money", year.paidByOwner],
    ["All payments", year.paid],
    [],
    ["What the business owes people for payments", "Amount"],
    ["Paid back between these days", year.repaid],
    [`Still owed on ${period.to}`, year.owedAtEnd],
    ...owedLines(records),
    [],
    ["Receipts", "Number"],
    ["Payments", year.payments.length],
    ["Payments with no receipt", missing],
    ["Receipts that could not be read", unreadable],
    [],
    ["This is what was typed in by hand. Check it against the bank statements."],
    ["No tax is worked out here, and it does not say which costs can be claimed."],
  ]);
}

export const yearPackSheets = (
  records: YearPackRecords,
  receipts: PackedReceipts,
): Array<{ name: string; text: string }> => [
  { name: "Payments.csv", text: paymentsSheet(records, receipts) },
  { name: "Money in.csv", text: moneyInSheet(records) },
  { name: "Paid with own money.csv", text: ownMoneySheet(records) },
  { name: "Summary.csv", text: summarySheet(records, receipts) },
];
