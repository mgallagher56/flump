import {
  selectViewAccessFigures,
  VIEW_ACCESS_PARTS,
  VIEW_ACCESS_RECORD_KINDS,
  viewAccessTaxYears,
} from "@flump/finance-engine/view-access";
import { describe, expect, it } from "vite-plus/test";
import {
  GiveViewAccessRequest,
  UpdateViewAccessRequest,
  VIEW_ACCESS_PART_KEYS,
  VIEW_ACCESS_RECORD_KIND_KEYS,
  ViewAccessFiguresDto,
} from "./view-access.js";

const GIVE = {
  email: "  Priya@Example.CO.UK ",
  kind: "accountant",
  parts: ["pay"],
  taxYears: ["2026/27"],
  months: 3,
};

const accepts = (body: object) => UpdateViewAccessRequest.safeParse(body).success;

describe("view-only access requests", () => {
  it("offers exactly the parts the engine knows how to leave out", () => {
    expect(VIEW_ACCESS_PART_KEYS).toEqual(VIEW_ACCESS_PARTS);
    expect(VIEW_ACCESS_RECORD_KIND_KEYS).toEqual(VIEW_ACCESS_RECORD_KINDS);
  });

  it("keeps the address trimmed and in lower case, as it is compared", () => {
    expect(GiveViewAccessRequest.parse(GIVE).email).toBe("priya@example.co.uk");
  });

  it.each([
    ["nothing chosen", { parts: [], taxYears: [] }],
    ["a part twice", { parts: ["pay", "pay"] }],
    ["a tax year twice", { taxYears: ["2026/27", "2026/27"] }],
    ["a part that does not exist", { parts: ["business"] }],
    ["a tax year written another way", { taxYears: ["2026-27"] }],
    ["an end that is not offered", { months: 2 }],
    ["no address", { email: "priya" }],
  ])("refuses %s", (_name, change) => {
    expect(GiveViewAccessRequest.safeParse({ ...GIVE, ...change }).success).toBe(false);
  });

  it("refuses a change that leaves nothing to see", () => {
    const pay = { parts: ["pay"], taxYears: [] };
    const year = { parts: [], taxYears: ["2026/27"] };
    expect(accepts({ add: pay, remove: year, months: 1 })).toBe(true);
    expect(accepts({ remove: year })).toBe(true);
    expect(accepts({ add: pay, remove: pay })).toBe(false);
    expect(accepts({ add: year, remove: year })).toBe(false);
    // The whole list is never sent: an old page would put back what was removed.
    expect(accepts(pay)).toBe(false);
  });
});

describe("ViewAccessFiguresDto", () => {
  const rows = {
    today: new Date("2026-12-25T12:00:00Z"),
    profile: { annualSalary: 30_000, country: "GB" },
    accounts: [{ id: "a", name: "Current account", type: "Current", balance: 1200 }],
    budgetEntries: [],
    taxRecords: [
      {
        id: "t",
        notes: null,
        type: "income" as const,
        source: "self-employed" as const,
        category: "Sales",
        name: "Client",
        amount: 500,
        frequency: "one-off" as const,
        date: "2026-06-01",
        endDate: null,
      },
    ],
  };

  it("takes the engine's answer as it is, with every part ticked and with none", () => {
    const everything = { parts: VIEW_ACCESS_PARTS, taxYears: viewAccessTaxYears(rows) };
    for (const today of [rows.today, new Date("2031-12-25T12:00:00Z")]) {
      const figures = selectViewAccessFigures({ ...rows, today }, everything);
      expect(ViewAccessFiguresDto.parse(figures)).toEqual(figures);
    }
    const nothing = selectViewAccessFigures(rows, { parts: [], taxYears: [] });
    expect(ViewAccessFiguresDto.parse(nothing)).toEqual({
      accounts: null,
      budget: null,
      pay: null,
      taxYears: [],
      ratesNotice: null,
    });
  });

  it("refuses a field the engine did not choose to send", () => {
    const figures = selectViewAccessFigures(rows, { parts: [], taxYears: [] });
    expect(ViewAccessFiguresDto.safeParse({ ...figures, notes: "private" }).success).toBe(false);
  });
});
