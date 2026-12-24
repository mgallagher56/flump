import { ALL_TAX_CATEGORIES } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  broughtForwardRuleError,
  CreateTaxRecordRequest,
  FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY,
  RECEIPT_ALLOWANCE_BYTES,
  RECEIPT_MAX_IMAGE_BYTES,
  RECEIPT_MAX_PDF_BYTES,
  RECEIPT_JPEG_QUALITIES,
  RECEIPT_MAX_NAME_LENGTH,
  receiptJpegName,
  receiptMaxBytes,
  receiptShrunkSize,
  TAX_RECORD_CATEGORIES,
  TAX_RECORD_SOURCES,
  TaxRecordDto,
  taxCategoryError,
  UpdateTaxRecordRequest,
} from "./domains/tax.js";

const record = {
  type: "expense",
  source: "rental",
  category: FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY,
  name: "Finance costs brought forward",
  amount: 1570,
  frequency: "annual",
  date: "2026-06-06",
};

describe("finance costs brought forward record", () => {
  it("is the category the engine reads", () => {
    expect(FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY).toBe("finance_costs_brought_forward");
  });

  it("is accepted as a rental expense", () => {
    expect(CreateTaxRecordRequest.safeParse(record).success).toBe(true);
  });

  it("is refused with any other source or type", () => {
    expect(CreateTaxRecordRequest.safeParse({ ...record, source: "self-employed" }).success).toBe(
      false,
    );
    expect(CreateTaxRecordRequest.safeParse({ ...record, type: "income" }).success).toBe(false);
    expect(UpdateTaxRecordRequest.safeParse({ ...record, source: "savings" }).success).toBe(false);
  });

  it("still accepts other known categories, and still refuses the legacy salary", () => {
    expect(
      CreateTaxRecordRequest.safeParse({ ...record, category: "repairs_maintenance" }).success,
    ).toBe(true);
    expect(
      CreateTaxRecordRequest.safeParse({ ...record, source: "paye", category: "paye_salary" })
        .success,
    ).toBe(false);
    expect(UpdateTaxRecordRequest.safeParse({ amount: 10 }).success).toBe(true);
  });
});

describe("finance costs brought forward frequency", () => {
  it("is refused as a monthly record: it is one figure for one year", () => {
    expect(CreateTaxRecordRequest.safeParse({ ...record, frequency: "monthly" }).success).toBe(
      false,
    );
    expect(CreateTaxRecordRequest.safeParse({ ...record, frequency: "one-off" }).success).toBe(
      true,
    );
  });

  it("names the rule for a whole record, so an update can be checked after merging", () => {
    expect(broughtForwardRuleError({ ...record })).toBeNull();
    expect(broughtForwardRuleError({ ...record, type: "income" })).not.toBeNull();
    expect(broughtForwardRuleError({ ...record, frequency: "monthly" })).not.toBeNull();
    expect(
      broughtForwardRuleError({ ...record, category: "repairs_maintenance", type: "income" }),
    ).toBeNull();
  });

  it("names the field that breaks the rule: source, then type, then frequency", () => {
    expect(broughtForwardRuleError({ ...record, source: "paye" })?.path).toBe("source");
    expect(broughtForwardRuleError({ ...record, type: "income" })?.path).toBe("type");
    expect(broughtForwardRuleError({ ...record, frequency: "monthly" })?.path).toBe("frequency");
  });

  it("leaves fields an update does not send unchecked, for the merged record check", () => {
    // Only the category is sent: source and type are absent, so nothing here breaks the rule.
    const categoryOnly = { category: FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY };
    expect(broughtForwardRuleError(categoryOnly)).toBeNull();
    expect(UpdateTaxRecordRequest.safeParse(categoryOnly).success).toBe(true);
  });

  it("puts the issue on that field in a request", () => {
    const result = CreateTaxRecordRequest.safeParse({ ...record, source: "paye" });
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([["source"]]);
  });

  it("knows the category with spaces around it, as an unmerged update may carry it", () => {
    expect(
      broughtForwardRuleError({
        ...record,
        category: ` ${FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY} `,
        type: "income",
      })?.path,
    ).toBe("type");
  });
});

describe("tax record text fields", () => {
  it("hands the handler the category and name without surrounding spaces", () => {
    // Handlers read the parsed output (validate.ts parseAgainst), so the stored text is trimmed.
    const parsed = CreateTaxRecordRequest.parse({
      ...record,
      category: "  repairs_maintenance  ",
      name: "  Boiler repair  ",
    });
    expect(parsed.category).toBe("repairs_maintenance");
    expect(parsed.name).toBe("Boiler repair");
  });
});

describe("known tax record categories", () => {
  const rent = {
    type: "income",
    source: "rental",
    category: "rental_income",
    name: "Rent from the flat",
    amount: 1150,
    frequency: "monthly",
    date: "2026-04-06",
  };

  it("are exactly the engine's lists, one per source, without the legacy salary", () => {
    // The contract holds its own copy of the ids (scripts load the contract before anything is
    // built); this is what keeps the two equal.
    for (const source of TAX_RECORD_SOURCES) {
      expect(TAX_RECORD_CATEGORIES[source]).toEqual(
        ALL_TAX_CATEGORIES.filter((c) => c.source === source && c.id !== "paye_salary").map(
          (c) => c.id,
        ),
      );
    }
  });

  it("list the rental ids by name", () => {
    expect(TAX_RECORD_CATEGORIES.rental).toEqual([
      "rental_income",
      "rent_rates_insurance",
      "legal_management_fees",
      "repairs_maintenance",
      "replace_domestic_items",
      "services_costs",
      "mortgage_interest",
      "finance_costs_brought_forward",
    ]);
    expect(TAX_RECORD_CATEGORIES["self-employed"]).toContain("self_employed_income");
    expect(TAX_RECORD_CATEGORIES.savings).toContain("savings_interest");
    expect(TAX_RECORD_CATEGORIES.paye).not.toContain("paye_salary");
    expect(Object.keys(TAX_RECORD_CATEGORIES).sort()).toEqual([...TAX_RECORD_SOURCES].sort());
  });

  it("accept a known category for its source on create", () => {
    expect(CreateTaxRecordRequest.safeParse(rent).success).toBe(true);
  });

  it("refuse an unknown category on create, on the category field", () => {
    const result = CreateTaxRecordRequest.safeParse({ ...rent, category: "Rent" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join("."))).toEqual(["category"]);
  });

  it("refuse a known category under the wrong source", () => {
    const result = CreateTaxRecordRequest.safeParse({ ...rent, source: "savings" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join("."))).toEqual(["category"]);
  });

  it("are checked on an update that sends source and category together", () => {
    expect(
      UpdateTaxRecordRequest.safeParse({ source: "rental", category: "repairs_maintenance" })
        .success,
    ).toBe(true);
    expect(
      UpdateTaxRecordRequest.safeParse({ source: "rental", category: "Repairs" }).success,
    ).toBe(false);
  });

  it("refuse a category no source lists, even without the source", () => {
    expect(UpdateTaxRecordRequest.safeParse({ category: "Repairs" }).success).toBe(false);
    expect(UpdateTaxRecordRequest.safeParse({ category: "repairs_maintenance" }).success).toBe(
      true,
    );
  });

  it("leave an update that does not touch the category alone", () => {
    expect(UpdateTaxRecordRequest.safeParse({ name: "Renamed" }).success).toBe(true);
  });

  it("name the problem for a whole record, so the backend can check after merging", () => {
    expect(taxCategoryError({ source: "rental", category: "rental_income" })).toBeNull();
    expect(taxCategoryError({ source: "rental", category: "Rent" })).toEqual({
      path: "category",
      message: expect.any(String),
    });
  });

  it("leave the legacy salary category to its own message, even with spaces around it", () => {
    // Salary is refused by the category field's own rule ("saved on your profile"), so the
    // unknown-category check gives no second error for it. The field trims first, so the check
    // must trim too: " paye_salary " is the legacy salary category, not an unknown one.
    expect(taxCategoryError({ source: "paye", category: " paye_salary " })).toBeNull();
  });

  it("still accept a stored record with any category in a response", () => {
    expect(TaxRecordDto.shape.category.safeParse("Rent").success).toBe(true);
  });
});

describe("accountId on a tax record (slice 7)", () => {
  const rent = {
    type: "income",
    source: "rental",
    category: "rental_income",
    name: "Flat rent",
    amount: 1200,
    date: "2026-04-06",
  };
  const ACCOUNT = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";

  it("is optional on create, and takes a uuid or null", () => {
    expect(CreateTaxRecordRequest.safeParse(rent).success).toBe(true);
    expect(CreateTaxRecordRequest.safeParse({ ...rent, accountId: ACCOUNT }).success).toBe(true);
    expect(CreateTaxRecordRequest.safeParse({ ...rent, accountId: null }).success).toBe(true);
  });

  it("refuses anything that is not a uuid", () => {
    expect(CreateTaxRecordRequest.safeParse({ ...rent, accountId: "acc-1" }).success).toBe(false);
    expect(UpdateTaxRecordRequest.safeParse({ accountId: 7 }).success).toBe(false);
  });

  it("is accepted alone on update, as a uuid or null to clear the link", () => {
    expect(UpdateTaxRecordRequest.safeParse({ accountId: ACCOUNT }).success).toBe(true);
    expect(UpdateTaxRecordRequest.safeParse({ accountId: null }).success).toBe(true);
  });
});

describe("receipt caps", () => {
  it("caps an image at 2 MiB, a PDF at 4 MiB and a person at 250 MiB", () => {
    // 2 x 1,024 x 1,024 = 2,097,152; 4 x 1,048,576 = 4,194,304; 250 x 1,048,576 = 262,144,000.
    expect(RECEIPT_MAX_IMAGE_BYTES).toBe(2_097_152);
    expect(RECEIPT_MAX_PDF_BYTES).toBe(4_194_304);
    expect(RECEIPT_ALLOWANCE_BYTES).toBe(262_144_000);
  });

  it("gives each type its own cap", () => {
    expect(receiptMaxBytes("application/pdf")).toBe(4_194_304);
    expect(receiptMaxBytes("image/jpeg")).toBe(2_097_152);
    expect(receiptMaxBytes("image/png")).toBe(2_097_152);
    expect(receiptMaxBytes("image/webp")).toBe(2_097_152);
  });
});

describe("receiptShrunkSize", () => {
  it("brings the long edge down to 2,000 px and keeps the shape", () => {
    // 4032 x 3024 (a 12 MP phone photo): scale 2000 / 4032 = 0.49603...; 3024 x 0.49603 = 1500.
    expect(receiptShrunkSize(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    // Portrait: 3024 x 4032 the other way round.
    expect(receiptShrunkSize(3024, 4032)).toEqual({ width: 1500, height: 2000 });
  });

  it("leaves an image at or under 2,000 px as it is, never enlarged", () => {
    expect(receiptShrunkSize(2000, 1000)).toEqual({ width: 2000, height: 1000 });
    expect(receiptShrunkSize(640, 480)).toEqual({ width: 640, height: 480 });
  });

  it("brings 2,001 px down to 2,000 and never makes a side 0", () => {
    // 2001 x 1: scale 2000 / 2001; the short side rounds to 1, not 0.
    expect(receiptShrunkSize(2001, 1)).toEqual({ width: 2000, height: 1 });
  });
});

describe("receiptJpegName", () => {
  it("swaps the ending for .jpg", () => {
    expect(receiptJpegName("IMG_0042.HEIC.png")).toBe("IMG_0042.HEIC.jpg");
    expect(receiptJpegName("till receipt.webp")).toBe("till receipt.jpg");
    expect(receiptJpegName("scan")).toBe("scan.jpg");
    expect(receiptJpegName(".png")).toBe("receipt.jpg");
  });
});

describe("receipt shrinking rules", () => {
  it("keeps names up to 255 characters and tries qualities from sharpest down", () => {
    expect(RECEIPT_MAX_NAME_LENGTH).toBe(255);
    expect(RECEIPT_JPEG_QUALITIES).toEqual([0.82, 0.7, 0.6]);
  });
});

describe("pension payments", () => {
  const payment = {
    type: "expense",
    source: "savings",
    category: "personal_pension",
    name: "SIPP",
    amount: 800,
    date: "2026-06-01",
  };

  it("are a savings expense, never income or another source", () => {
    expect(CreateTaxRecordRequest.safeParse(payment).success).toBe(true);
    expect(CreateTaxRecordRequest.safeParse({ ...payment, type: "income" }).success).toBe(false);
    expect(CreateTaxRecordRequest.safeParse({ ...payment, source: "paye" }).success).toBe(false);
  });
});
