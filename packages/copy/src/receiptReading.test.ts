import type { ReceiptReading } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  fillFromReceipt,
  RECEIPT_READING,
  receiptFilledLine,
  receiptSourceOf,
  receiptUnreadLine,
} from "./receiptReading.js";

const BLANK = {
  name: "",
  category: "cost_of_goods",
  amount: null as number | null,
  date: "2026-04-06",
  frequency: "monthly",
  endDate: "2027-04-05",
  notes: "for the van",
};
/** The categories the form offers. */
const OFFERED = ["cost_of_goods", "office_costs"];
const READING: ReceiptReading = {
  merchant: "Bell Hardware",
  date: "2026-07-14",
  amount: 29.74,
  currency: "GBP",
  category: "office_costs",
};
const fill = (reading: Partial<ReceiptReading>, now: Partial<typeof BLANK> = {}) =>
  fillFromReceipt({ ...BLANK, ...now }, BLANK, { ...READING, ...reading }, OFFERED);

describe("receiptFilledLine", () => {
  it("names what was filled in, in the form's order", () => {
    expect(
      receiptFilledLine({
        filled: ["category", "date", "amount", "name"],
        blank: [],
        foreign: false,
      }),
    ).toBe("Filled in the name, amount, date and category. Check them before you save.");
  });

  it("names what could not be read", () => {
    expect(receiptFilledLine({ filled: ["name"], blank: ["date", "amount"], foreign: false })).toBe(
      "Filled in the name. Check it before you save. We could not read the amount and date.",
    );
    expect(receiptFilledLine({ filled: [], blank: ["name"], foreign: false })).toBe(
      "We could not read the name.",
    );
  });

  it("says so when everything was already entered by the person", () => {
    expect(receiptFilledLine({ filled: [], blank: [], foreign: false })).toBe(
      "Nothing left to fill in. What you entered is kept.",
    );
  });

  it("asks for pounds when the total is in another currency, and does not call it unread", () => {
    expect(receiptFilledLine({ filled: ["name", "date"], blank: ["amount"], foreign: true })).toBe(
      "Filled in the name and date. Check them before you save. This receipt is not in pounds, so add the amount in pounds yourself.",
    );
  });
});

it("has its own line for each reason a receipt was not read", () => {
  const { busy, limit, tooLong, error } = RECEIPT_READING.failed;
  expect(
    (["busy", "limit", "too_long", "error"] as const).map((reason) => receiptUnreadLine(reason)),
  ).toEqual([busy, limit, tooLong, error]);
});

describe("fillFromReceipt", () => {
  it("fills in the form as one payment on the receipt's date, and leaves the rest", () => {
    expect(fill({})).toMatchObject({
      form: {
        ...BLANK,
        name: "Bell Hardware",
        amount: 29.74,
        date: "2026-07-14",
        category: "office_costs",
        frequency: "one-off",
        endDate: "",
      },
      filled: ["name", "amount", "date", "category"],
      blank: [],
      foreign: false,
    });
  });

  it("clears the starting date when the receipt's could not be read, and keeps other fields", () => {
    const { form, filled, blank } = fill({ merchant: null, date: null, category: null });
    expect(form).toMatchObject({ name: "", date: "", category: "cost_of_goods", amount: 29.74 });
    expect(filled).toEqual(["amount"]);
    expect(blank).toEqual(["name", "date", "category"]);
  });

  it("never puts another currency's total in the pounds field; an unnamed currency is pounds", () => {
    // As the server sends it: no amount, and the currency it is in.
    const foreign = fill({ currency: "EUR", amount: null });
    expect(foreign.form.amount).toBeNull();
    expect(foreign.foreign).toBe(true);
    expect(foreign.blank).toEqual(["amount"]);
    expect(fill({ currency: null })).toMatchObject({ foreign: false, form: { amount: 29.74 } });
    expect(fill({ currency: "EUR" }).form.amount).toBeNull();
  });

  it("keeps what the person entered, before or while it was read, and says nothing about it", () => {
    const { form, filled, blank, foreign } = fill(
      { currency: "EUR" },
      { amount: 25, date: "2026-07-01", frequency: "annual" },
    );
    expect(form).toMatchObject({
      name: "Bell Hardware",
      amount: 25,
      date: "2026-07-01",
      frequency: "annual",
      endDate: "2027-04-05",
    });
    expect(filled).toEqual(["name", "category"]);
    expect(blank).toEqual([]);
    expect(foreign).toBe(false);
  });

  it("lets a second receipt replace what the first filled in, but not a correction to it", () => {
    const first = fill({});
    const corrected = { ...first.form, amount: 30 };
    const { form, filled } = fillFromReceipt(
      corrected,
      first.untouched,
      { ...READING, merchant: "Ridge Paints", amount: 12, date: null },
      OFFERED,
    );
    expect(form).toMatchObject({ name: "Ridge Paints", amount: 30, date: "" });
    expect(filled).toEqual(["name", "category"]);
  });

  it.each<[string, Partial<ReceiptReading>]>([
    ["could not be read", {}],
    ["is in another currency", { currency: "EUR" }],
  ])("leaves none of the first receipt's details when a second one %s", (_why, over) => {
    const first = fill({});
    const { form } = fillFromReceipt(
      first.form,
      first.untouched,
      { merchant: null, date: null, amount: null, currency: null, category: null, ...over },
      OFFERED,
    );
    expect(form).toMatchObject({ name: "", amount: null, date: "", category: "cost_of_goods" });
  });

  it("ignores a category the form does not offer", () => {
    expect(fill({ category: "not_a_category" })).toMatchObject({
      form: { category: "cost_of_goods" },
      blank: ["category"],
    });
  });
});

it("reads receipts for trade and rental expenses only", () => {
  expect(receiptSourceOf({ type: "expense", source: "rental" })).toBe("rental");
  expect(receiptSourceOf({ type: "expense", source: "self-employed" })).toBe("self-employed");
  expect(receiptSourceOf({ type: "income", source: "rental" })).toBeNull();
  expect(receiptSourceOf({ type: "expense", source: "savings" })).toBeNull();
});
