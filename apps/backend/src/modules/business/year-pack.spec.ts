import { BUSINESS_YEAR_MAX_DAYS } from "@flump/api-contract";
import {
  BUSINESS_YEAR_MAX_DAYS as FORM_MAX_DAYS,
  businessYear,
} from "@flump/finance-engine/business-money";
import { Logger } from "@nestjs/common";
import { unzipSync } from "fflate";
import { DataSource } from "typeorm";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { DownloadDeadlineError } from "../../common/stream-download";
import { BusinessMoneyIn } from "../../entities/business-money-in.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { InMemoryReceiptObjectStore, newReceiptKey } from "../../receipts/receipt-object-store";
import { putReceiptObject } from "../../receipts/receipt-objects";
import { must } from "../../testing/must";
import { packedReceiptName } from "./year-pack-files";
import type { YearPackRecords } from "./year-pack-files";
import { YearPackService } from "./year-pack.service";

const PERIOD = { from: "2026-01-01", to: "2026-12-31" };
const PDF = Buffer.from("%PDF-1.7\nreceipt body");
const NO_DATABASE = new DataSource({ type: "postgres" });
const HOSTING = "7d1f1f5e-0000-4000-8000-000000000001";

let made = 0;
const payment = (over: Partial<BusinessPayment> = {}): BusinessPayment => {
  made += 1;
  return Object.assign(new BusinessPayment(), {
    id: `7d1f1f5e-0000-4000-8000-${String(made).padStart(12, "0")}`,
    costId: null,
    name: "Hosting",
    paidTo: "Railway",
    amount: 4.6,
    originalAmount: null,
    originalCurrency: null,
    rate: null,
    paidOn: "2026-03-04",
    paidBy: "business",
    paidByMemberId: null,
    sharePercent: null,
    repaidOn: null,
    notes: null,
    receiptKey: null,
    ...over,
  });
};
const received = (over: Partial<BusinessMoneyIn> = {}): BusinessMoneyIn =>
  Object.assign(new BusinessMoneyIn(), {
    name: "App sales",
    amount: 250,
    receivedOn: "2026-04-01",
    kind: "sales",
    notes: null,
    ...over,
  });
const records = (
  payments: Array<BusinessPayment>,
  moneyIn: Array<BusinessMoneyIn> = [],
): YearPackRecords => ({
  business: "Acme Ltd",
  currency: "GBP",
  period: PERIOD,
  year: businessYear({ payments, moneyIn }, PERIOD),
  costs: new Map([[HOSTING, "Hosting plan"]]),
  ownerName: null,
  people: new Map(),
});

async function packed(store: InMemoryReceiptObjectStore, of: YearPackRecords) {
  const chunks: Array<Uint8Array> = [];
  await new YearPackService(NO_DATABASE, store).write(of, async (chunk) => {
    chunks.push(chunk);
  });
  const files = Object.entries(unzipSync(Buffer.concat(chunks)));
  return new Map(files.map(([name, bytes]) => [name, Buffer.from(bytes).toString("utf8")]));
}
const linesOf = (files: Map<string, string>, name: string) =>
  must(files.get(name), name)
    .replace(/^\uFEFF/, "")
    .split("\r\n");

afterEach(() => {
  vi.restoreAllMocks();
});

const own = (over: Partial<BusinessPayment>) => payment({ paidBy: "owner", ...over });

describe("the year pack", () => {
  it("holds four spreadsheets and each receipt, which Payments.csv names", async () => {
    const store = new InMemoryReceiptObjectStore();
    const receiptKey = newReceiptKey();
    const withReceipt = payment({ paidOn: "2026-03-05", name: "Café / Zoë", receiptKey });
    await putReceiptObject(store, receiptKey, withReceipt.id, PDF);
    const files = await packed(
      store,
      records([payment({ costId: HOSTING }), withReceipt], [received()]),
    );
    const receipt = "Receipts/0002 2026-03-05 Café Zoë.pdf";
    expect([...files.keys()]).toEqual([
      receipt,
      "Payments.csv",
      "Money in.csv",
      "Paid with own money.csv",
      "Summary.csv",
    ]);
    expect(files.get(receipt)).toBe(PDF.toString());
    expect(must(files.get("Payments.csv"), "payments").startsWith("\uFEFF")).toBe(true);
    const [, first, second] = linesOf(files, "Payments.csv");
    expect(first).toBe(
      "1,2026-03-04,Hosting,Railway,4.6,100,4.6,The business,,,,,Hosting plan,,No receipt",
    );
    expect(second).toBe(
      `2,2026-03-05,Café / Zoë,Railway,4.6,100,4.6,The business,,,,,,,${receipt}`,
    );
    expect(linesOf(files, "Money in.csv")[1]).toBe("2026-04-01,App sales,Sales,250,");
  });

  it("says what the business owes its owner, and in full only its part", async () => {
    const files = await packed(
      new InMemoryReceiptObjectStore(),
      records([
        payment({ paidBy: "owner", paidOn: "2025-11-01", amount: 20, repaidOn: "2026-02-01" }),
        payment({ paidBy: "owner", paidOn: "2026-05-01", amount: 180, sharePercent: 60 }),
        payment({ paidBy: "owner", paidOn: "2026-06-01", amount: 5, repaidOn: "2027-01-10" }),
      ]),
    );
    expect(linesOf(files, "Paid with own money.csv").slice(1, 4)).toEqual([
      "2025-11-01,The owner,Hosting,Railway,20,2026-02-01,0",
      "2026-05-01,The owner,Hosting,Railway,108,,108",
      "2026-06-01,The owner,Hosting,Railway,5,2027-01-10,5",
    ]);
    const summary = linesOf(files, "Summary.csv");
    expect(summary).toContain("Business,Acme Ltd");
    expect(summary).toContain("Paid by people with their own money,113");
    expect(summary).toContain("Paid back between these days,20");
    expect(summary).toContain("Still owed on 2026-12-31,113");
    expect(summary).toContain("Payments with no receipt,2");
  });

  it("says who paid, and what each person is still owed", async () => {
    const files = await packed(new InMemoryReceiptObjectStore(), {
      ...records([
        own({ paidOn: "2026-05-01", amount: 7 }),
        own({ paidOn: "2026-05-02", amount: 20, paidByMemberId: HOSTING, repaidOn: "2027-01-05" }),
        own({ paidOn: "2026-05-03", amount: 3, paidByMemberId: HOSTING, repaidOn: "2026-06-01" }),
      ]),
      ownerName: "Sam",
      people: new Map([[HOSTING, "Priya"]]),
    });
    expect(linesOf(files, "Paid with own money.csv").slice(1, 4)).toEqual([
      "2026-05-01,Sam (owner),Hosting,Railway,7,,7",
      "2026-05-02,Priya,Hosting,Railway,20,2027-01-05,20",
      "2026-05-03,Priya,Hosting,Railway,3,2026-06-01,0",
    ]);
    expect(linesOf(files, "Payments.csv")[2]).toContain(",Priya,");
    const summary = linesOf(files, "Summary.csv");
    expect(summary).toContain("Still owed on 2026-12-31,27");
    expect(summary).toContain("Still owed to Sam (owner) on 2026-12-31,7");
    expect(summary).toContain("Still owed to Priya on 2026-12-31,20");
  });

  it("names a receipt it cannot read, and still sends the rest", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    vi.spyOn(NO_DATABASE.getRepository(BusinessPayment), "exists").mockResolvedValue(true);
    const files = await packed(
      new InMemoryReceiptObjectStore(),
      records([payment({ receiptKey: newReceiptKey() })]),
    );
    expect(linesOf(files, "Payments.csv")[1]).toMatch(/,The receipt could not be read$/);
    expect(linesOf(files, "Summary.csv")).toContain("Receipts that could not be read,1");
    expect(linesOf(files, "Summary.csv")).toContain("Payments with no receipt,0");
  });

  it("fails, rather than send a short pack, when the receipt storage or the reader does", async () => {
    const store = new InMemoryReceiptObjectStore();
    vi.spyOn(store, "get").mockRejectedValue(new Error("bucket down"));
    const of = records([payment({ receiptKey: newReceiptKey() })]);
    await expect(packed(store, of)).rejects.toThrow("bucket down");

    const service = new YearPackService(NO_DATABASE, new InMemoryReceiptObjectStore());
    const stalled = service.write(records([]), () => new Promise(() => {}), new Date(), 20);
    await expect(stalled).rejects.toBeInstanceOf(DownloadDeadlineError);
  });

  it("fails when a receipt it has not reached is deleted meanwhile", async () => {
    vi.spyOn(NO_DATABASE.getRepository(BusinessPayment), "exists").mockResolvedValue(false);
    const of = records([payment({ receiptKey: newReceiptKey() })]);
    await expect(packed(new InMemoryReceiptObjectStore(), of)).rejects.toThrow("receipt changed");
  });

  it("no typed text starts a formula", async () => {
    const files = await packed(
      new InMemoryReceiptObjectStore(),
      records([payment({ name: "=1+1", notes: "@SUM(A1)" })]),
    );
    expect(linesOf(files, "Payments.csv")[1]).toMatch(/^1,2026-03-04,'=1\+1,.*,'@SUM\(A1\),/);
  });
});

const named = (name: string) => packedReceiptName(7, { name, paidOn: "2026-03-04" }, "image/jpeg");

it("the forms allow as many days as the server does", () => {
  expect(FORM_MAX_DAYS).toBe(BUSINESS_YEAR_MAX_DAYS);
});

describe("packedReceiptName", () => {
  it("names no other folder or file, whatever was typed", () => {
    expect(named("../../etc/passwd")).toBe("Receipts/0007 2026-03-04 etc passwd.jpg");
    expect(named("C:\\x\u0000\u202Egnp.exe")).toBe("Receipts/0007 2026-03-04 C x gnp exe.jpg");
    expect(named("🚀")).toBe("Receipts/0007 2026-03-04.jpg");
  });

  it("cuts a long one short", () => {
    expect(named("a".repeat(200))).toBe(`Receipts/0007 2026-03-04 ${"a".repeat(60)}.jpg`);
  });
});
