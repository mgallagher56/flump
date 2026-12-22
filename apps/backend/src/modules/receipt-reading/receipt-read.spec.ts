import { TAX_RECORD_CATEGORIES } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { receiptCategories, receiptPrompt, receiptReadingOf, receiptSchema } from "./receipt-read";

const TODAY = "2026-12-22";
const answer = {
  is_receipt: true,
  merchant: "Pennywhistle Stationers",
  date: "2026-05-12",
  total: "29.74",
  currency: "GBP",
  category: "office_costs",
};
const read = (over: object) => receiptReadingOf({ ...answer, ...over }, "self-employed", TODAY);

describe("receiptReadingOf", () => {
  it("fills in every field that passes its check", () => {
    expect(read({})).toEqual({
      merchant: "Pennywhistle Stationers",
      date: "2026-05-12",
      amount: 29.74,
      currency: "GBP",
      category: "office_costs",
    });
  });

  it("says so when the file is not a receipt, and gives nothing for another shape", () => {
    expect(read({ is_receipt: false })).toBe("not_receipt");
    expect(read({ total: 29.74 })).toBeNull();
    expect(receiptReadingOf({ ...answer, extra: 1 }, "self-employed", TODAY)).toBeNull();
    expect(receiptReadingOf(null, "self-employed", TODAY)).toBeNull();
  });

  it.each(["0.00", "-32.00", "29.7", "1,195.00", "£29.74", "12345678.00", "about 30"])(
    "leaves the amount blank for %s",
    (total) => {
      expect(read({ total })).toMatchObject({ amount: null, date: "2026-05-12" });
    },
  );

  it("leaves the amount blank in another currency, or none", () => {
    expect(read({ currency: "EUR" })).toMatchObject({ amount: null, currency: "EUR" });
    expect(read({ currency: null })).toMatchObject({ amount: null, currency: null });
    expect(read({ currency: "pounds" })).toMatchObject({ amount: null, currency: null });
  });

  it.each(["2026-12-23", "2019-12-21", "2026-02-30", "12/05/2026"])(
    "leaves the date blank for %s",
    (date) => {
      expect(read({ date })).toMatchObject({ date: null, amount: 29.74 });
    },
  );

  it("keeps a date of today and one of seven years ago", () => {
    expect(read({ date: TODAY })).toMatchObject({ date: TODAY });
    expect(read({ date: "2019-12-22" })).toMatchObject({ date: "2019-12-22" });
  });

  it("tidies the shop's name and drops an empty one", () => {
    expect(read({ merchant: "  Bell\u202Eweather\n Hardware " })).toMatchObject({
      merchant: "Bell weather Hardware",
    });
    expect(read({ merchant: "x".repeat(200) })).toMatchObject({ merchant: "x".repeat(120) });
    expect(read({ merchant: " " })).toMatchObject({ merchant: null });
  });

  it("leaves out a category that belongs to the other source", () => {
    expect(read({ category: "repairs_maintenance" })).toMatchObject({ category: null });
  });
});

describe("the prompt and schema", () => {
  it("names the pound and its sign", () => {
    expect(receiptPrompt("rental")).toContain("GBP for a £ sign, or for a UK business");
  });

  it.each(["self-employed", "rental"] as const)(
    "offer only expense categories a %s record can be saved with",
    (source) => {
      const ids = receiptCategories(source).map(({ id }) => id);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        expect(TAX_RECORD_CATEGORIES[source]).toContain(id);
        expect(receiptPrompt(source)).toContain(`- ${id}: `);
      }
      expect(ids).not.toContain("mortgage_interest");
      expect(ids).not.toContain("finance_costs_brought_forward");
      expect(ids.filter((id) => id.endsWith("_income"))).toEqual([]);
      expect(receiptSchema(source).properties.category).toEqual({
        anyOf: [{ type: "string", enum: ids }, { type: "null" }],
      });
    },
  );
});
