import { describe, expect, it } from "vite-plus/test";
import { UK_ONLY_FEATURES } from "./countries.js";
import { ReadReceiptQuery, ReadReceiptResponse } from "./receipt-reading.js";

const reading = {
  merchant: "Bell Hardware",
  date: "2026-05-12",
  amount: 29.74,
  currency: "GBP",
  category: null,
};

describe("reading a receipt", () => {
  it("is asked for a source that has expenses, and nothing else", () => {
    expect(ReadReceiptQuery.safeParse({ source: "rental" }).success).toBe(true);
    expect(ReadReceiptQuery.safeParse({ source: "paye" }).success).toBe(false);
    expect(ReadReceiptQuery.safeParse({ source: "rental", save: "1" }).success).toBe(false);
  });

  it("answers what was read, that it is no receipt, or why it was not read", () => {
    for (const answer of [
      { status: "read", reading },
      { status: "not_receipt" },
      { status: "unread", reason: "too_long" },
    ]) {
      expect(ReadReceiptResponse.parse(answer)).toEqual(answer);
    }
    expect(
      ReadReceiptResponse.safeParse({ status: "read", reading: { ...reading, amount: 29.745 } })
        .success,
    ).toBe(false);
  });

  it("is closed outside the UK, as the expenses it fills in are", () => {
    expect(UK_ONLY_FEATURES).toContain("receiptReading");
  });
});
