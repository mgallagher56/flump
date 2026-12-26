// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  BUSINESS_DETAILS_ROW,
  CHANGE_PREVIEW_AFTER_CONFLICT,
  CHANGE_ROWS,
  INVOICE_NOTES_WITH_IBAN,
  INVOICE_INCOME_ROWS,
  INVOICE_STATUS_ROWS,
  TAX_RECORD_ROW,
} from "./fixtures.js";
import {
  businessDetailFields,
  changedSince,
  changePlan,
  changeSections,
  firstOf,
  formatReviewValue,
  initialChangeSelection,
  keepReadyTicks,
  ibanCheckDigitsHold,
  looksLikePaymentDetails,
  vatNumberLooksLikePaymentDetails,
  paymentDetailFields,
  tickedBusinessDetails,
  tickedDeletes,
  savesTaxRecords,
  tickedInvoiceStatus,
  tickedRefs,
  ticksAfterArrival,
  toggleChange,
  undoDeadline,
  untickedForRequired,
  usedBy,
} from "./review.js";
import type { ChangeRow } from "./review.js";

const AFTER = CHANGE_PREVIEW_AFTER_CONFLICT.changes ?? [];

const saves = (over: Partial<ChangeRow>, ticked = ["t1"]) =>
  savesTaxRecords([...INVOICE_STATUS_ROWS, { ...TAX_RECORD_ROW, ...over }], new Set(ticked));

/** A ready work log edit, changed by `over`. */
const row = (ref: string, over: Partial<ChangeRow> = {}): ChangeRow => ({
  ref,
  kind: "work_log",
  action: "edit",
  status: "ready",
  possibleDuplicate: false,
  title: ref,
  fields: [],
  ...over,
});

describe("change set selection", () => {
  it("ticks every ready change except a possible duplicate", () => {
    // c2 is a possible duplicate; c4 is a conflict and c7 is blocked.
    expect([...initialChangeSelection(CHANGE_ROWS)]).toEqual(["c1", "c3", "c5", "c6"]);
  });

  it("sends only ticked ready refs, in staged order", () => {
    expect(tickedRefs(CHANGE_ROWS, new Set(["c6", "c4", "c1", "c7", "nope"]))).toEqual([
      "c1",
      "c6",
    ]);
    expect(tickedRefs(CHANGE_ROWS, new Set())).toEqual([]);
  });

  it("lists ticked ready deletes only", () => {
    const refs = tickedDeletes(CHANGE_ROWS, new Set(["c1", "c5", "c7"])).map((c) => c.ref);
    // c7 is a blocked delete, c1 an add.
    expect(refs).toEqual(["c5"]);
  });

  it("counts what the commit does with the ticks", () => {
    // Ticked: c1 add, c3 edit, c5 delete. Unticked ready: c2, c6. Unavailable: c4, c7.
    expect(changePlan(CHANGE_ROWS, new Set(["c1", "c3", "c5", "c4"]))).toEqual({
      add: 1,
      edit: 1,
      delete: 1,
      skipped: 2,
      unavailable: 2,
    });
  });

  it("groups by kind, then Add, Edit, Delete, leaving out empty groups", () => {
    const reordered = [CHANGE_ROWS[4], CHANGE_ROWS[0], CHANGE_ROWS[2]].filter(
      (c) => c !== undefined,
    );
    const sections = changeSections(reordered);
    expect(sections.map((s) => s.kind)).toEqual(["work_log"]);
    expect(sections[0]?.groups.map((g) => [g.action, g.rows.map((r) => r.ref)])).toEqual([
      ["add", ["c1"]],
      ["edit", ["c3"]],
      ["delete", ["c5"]],
    ]);
    const onlyDeletes = changeSections([CHANGE_ROWS[5]].filter((c) => c !== undefined));
    expect(onlyDeletes[0]?.groups.map((g) => g.action)).toEqual(["delete"]);
  });

  it("marks only the changes that stopped being ready after a fresh preview", () => {
    // c3 and c5 became conflicts; c4 was already a conflict, so it is not news.
    expect([...changedSince(CHANGE_ROWS, AFTER)].sort()).toEqual(["c3", "c5"]);
    expect(changedSince(CHANGE_ROWS, CHANGE_ROWS).size).toBe(0);
  });

  it("keeps ticks on changes that are still ready", () => {
    expect([...keepReadyTicks(AFTER, new Set(["c1", "c3", "c5", "c6"]))]).toEqual(["c1", "c6"]);
  });

  it("gives changes that arrive the usual starting tick and leaves the person's own choices", () => {
    const before = [row("kept"), row("unticked"), row("gone")];
    const after = [
      row("kept"),
      row("unticked"),
      row("gone", { status: "conflict" }),
      row("late"),
      row("late-copy", { possibleDuplicate: true }),
      row("late-details", { confirm: "business_details" }),
    ];
    expect([...ticksAfterArrival(before, after, new Set(["kept", "gone"]))]).toEqual([
      "kept",
      "late",
    ]);
  });

  describe("a draft saved only with the work log change its totals use", () => {
    const rows = [
      row("inv", { kind: "invoice", action: "add", requires: ["wl"] }),
      row("wl"),
      row("other"),
    ];

    it("ticks the work log change with the draft", () => {
      expect([...toggleChange(rows, new Set(), "inv", true)].sort()).toEqual(["inv", "wl"]);
      expect([...toggleChange(rows, new Set(["other"]), "wl", true)].sort()).toEqual([
        "other",
        "wl",
      ]);
    });

    it("unticks the draft with the work log change, and leaves the change ticked without the draft", () => {
      expect([...toggleChange(rows, new Set(["inv", "wl", "other"]), "wl", false)]).toEqual([
        "other",
      ]);
      expect([...toggleChange(rows, new Set(["inv", "wl"]), "inv", false)]).toEqual(["wl"]);
    });

    it("never ticks a change that is not ready", () => {
      const stale = [rows[0], row("wl", { status: "conflict" })].filter(
        (c): c is ChangeRow => c !== undefined,
      );
      expect([...toggleChange(stale, new Set(), "inv", true)]).toEqual(["inv"]);
      expect([...toggleChange(rows, new Set(), "nope", true)]).toEqual([]);
    });

    it("starts and keeps ticks only where the draft's change is ticked too", () => {
      const duplicateEdit = [rows[0], row("wl", { possibleDuplicate: true })].filter(
        (c): c is ChangeRow => c !== undefined,
      );
      expect([...initialChangeSelection(rows)].sort()).toEqual(["inv", "other", "wl"]);
      expect([...initialChangeSelection(duplicateEdit)]).toEqual([]);
      expect([...keepReadyTicks(rows, new Set(["inv", "other"]))]).toEqual(["other"]);
    });

    it("finds the sent drafts a fresh preview unticked for a change they use", () => {
      const plain = row("plain", { kind: "invoice", action: "add" });
      const conflict = row("gone", { kind: "invoice", status: "conflict", requires: ["wl"] });
      const all = [...rows, plain, conflict];
      const sent = new Set(["inv", "other", "plain", "gone"]);
      // inv is still ready but its work log change was not sent, so keepReadyTicks drops it.
      const kept = keepReadyTicks(all, sent);
      expect(untickedForRequired(all, sent, kept).map((c) => c.ref)).toEqual(["inv"]);
      // Not sent: nothing to say. Still ticked: nothing to say.
      expect(untickedForRequired(all, new Set(["other"]), kept)).toEqual([]);
      expect(untickedForRequired(all, sent, new Set(["inv"]))).toEqual([]);
    });

    it("maps each change used by a ready change to the kinds that use it", () => {
      const blocked = row("b", { kind: "budget_entry", status: "conflict", requires: ["other"] });
      expect([...usedBy([...rows, blocked])]).toEqual([["wl", ["invoice"]]]);
    });
  });

  it("allows undo for 30 days from the commit", () => {
    // 10 Dec 2026 10:05 UTC + 30 days = 9 Jan 2027 10:05 UTC.
    expect(undoDeadline("2026-12-10T10:05:00.000Z")?.toISOString()).toBe(
      "2027-01-09T10:05:00.000Z",
    );
    expect(undoDeadline(null)).toBeNull();
    expect(undoDeadline("not a date")).toBeNull();
  });

  it("splits a long list at the limit", () => {
    expect(firstOf([1, 2, 3], 10)).toEqual({ shown: [1, 2, 3], more: 0 });
    expect(firstOf([1, 2, 3, 4], 3)).toEqual({ shown: [1, 2, 3], more: 1 });
    expect(firstOf([1, 2, 3], 3)).toEqual({ shown: [1, 2, 3], more: 0 });
  });
});

describe("formatReviewValue", () => {
  it("formats money with pence, en-GB", () => {
    expect(formatReviewValue(1292.5, "money", "Not set")).toBe("£1,292.50");
    expect(formatReviewValue(45, "money", "Not set")).toBe("£45.00");
  });

  it("formats numbers en-GB up to 4 places, so a rate reads as saved", () => {
    // A rate of 3.2206% saved over 3.22% must not read "3.22 to 3.22".
    expect(formatReviewValue(3.2206, "number", "Not set")).toBe("3.2206");
    expect(formatReviewValue(3.22, "number", "Not set")).toBe("3.22");
    expect(formatReviewValue(1234.567, "number", "Not set")).toBe("1,234.567");
    expect(formatReviewValue(6.5, "number", "Not set")).toBe("6.5");
    // The backend sends rates to 4 places; a fifth is rounded (0.12345 to 0.1235).
    expect(formatReviewValue(0.123456, "number", "Not set")).toBe("0.1235");
  });

  it("keeps money at 2 places", () => {
    expect(formatReviewValue(3.2206, "money", "Not set")).toBe("£3.22");
  });

  it("reads a calendar date in full, without a time zone shift", () => {
    expect(formatReviewValue("2027-04-05", "date", "Not set")).toBe("5 April 2027");
    expect(formatReviewValue("2026-12-31", "date", "Not set")).toBe("31 December 2026");
    expect(formatReviewValue("05/04/2027", "date", "Not set")).toBe("05/04/2027");
  });

  it("lists a draft's entries one per line, each with its date in full", () => {
    expect(
      formatReviewValue("2026-01-20 Design work\n2026-02-03 Build the API", "entries", "Not set"),
    ).toBe("20 January 2026: Design work\n3 February 2026: Build the API");
    // A line that does not start with a calendar date is shown as it is.
    expect(formatReviewValue("Design work", "entries", "Not set")).toBe("Design work");
    expect(formatReviewValue("", "entries", "Not set")).toBe("Not set");
  });

  it("returns text as staged and an empty value as not set", () => {
    expect(formatReviewValue("<b>Build</b>", "text", "Not set")).toBe("<b>Build</b>");
    expect(formatReviewValue(null, "text", "Not set")).toBe("Not set");
    expect(formatReviewValue(undefined, "money", "Not set")).toBe("Not set");
    expect(formatReviewValue("", "text", "Not set")).toBe("Not set");
    expect(formatReviewValue(0, "money", "Not set")).toBe("£0.00");
    expect(formatReviewValue(true, "text", "Not set")).toBe("Yes");
  });
});

describe("business details changes (owner decision, 11 December 2026)", () => {
  const rows = [...CHANGE_ROWS, BUSINESS_DETAILS_ROW];

  it("leaves a change to the business details unticked at the start", () => {
    expect(initialChangeSelection(rows).has("s1")).toBe(false);
    // The same row with no confirmation is ticked like any other ready change.
    const plain = { ...BUSINESS_DETAILS_ROW, confirm: undefined };
    expect(initialChangeSelection([plain]).has("s1")).toBe(true);
  });

  it("leaves a change unticked whose confirmation this page does not know", () => {
    // A newer backend's confirmation: the page cannot confirm it, so it never ticks it, and it
    // is not shown as a business details change either.
    const unknown = { ...BUSINESS_DETAILS_ROW, confirm: "something_newer" };
    expect(initialChangeSelection([unknown]).has("s1")).toBe(false);
    expect(tickedBusinessDetails([unknown], new Set(["s1"]))).toEqual([]);
  });

  it("lists the ticked, ready business details changes only", () => {
    expect(tickedBusinessDetails(rows, new Set(["c1"]))).toEqual([]);
    expect(tickedBusinessDetails(rows, new Set(["c1", "s1"]))).toEqual([BUSINESS_DETAILS_ROW]);
    const conflict = { ...BUSINESS_DETAILS_ROW, status: "conflict" as const };
    expect(tickedBusinessDetails([conflict], new Set(["s1"]))).toEqual([]);
  });

  it("lists the ticked, ready invoices to issue or mark as paid, which start unticked", () => {
    const [first, second] = INVOICE_STATUS_ROWS;
    expect(initialChangeSelection(INVOICE_STATUS_ROWS).size).toBe(0);
    expect(tickedInvoiceStatus(INVOICE_STATUS_ROWS, new Set(["p2"]))).toEqual([second]);
    expect(tickedInvoiceStatus(INVOICE_INCOME_ROWS, new Set(["s2"]))).toEqual([
      INVOICE_INCOME_ROWS[1],
    ]);
    expect(
      tickedInvoiceStatus(
        [first, BUSINESS_DETAILS_ROW].flatMap((row) =>
          row ? [{ ...row, status: "conflict" as const }] : [],
        ),
        new Set(["p1", "s1"]),
      ),
    ).toEqual([]);
    expect(tickedBusinessDetails(INVOICE_STATUS_ROWS, new Set(["p1", "p2", "p3"]))).toEqual([]);
  });

  it("says whether the save adds or edits a Self Assessment record", () => {
    expect([saves({}), saves({ action: "edit" })]).toEqual([true, true]);
    expect([
      saves({ action: "delete" }),
      saves({ status: "conflict" }),
      saves({ kind: "work_log" }),
      saves({}, ["p2"]),
    ]).toEqual([false, false, false, false]);
  });

  it("shows only the business detail fields in the warning", () => {
    const mixed = {
      ...BUSINESS_DETAILS_ROW,
      fields: [
        ...BUSINESS_DETAILS_ROW.fields,
        { name: "invoicePrefix", before: "INV-", after: "NS-", format: "text" as const },
      ],
    };
    expect(businessDetailFields(mixed).map((f) => f.name)).toEqual([
      "businessName",
      "businessAddress",
      "vatNumber",
    ]);
  });
});

describe("payment details in staged text", () => {
  it.each([
    ["a sort code with dashes", "Sort 12-34-56 please"],
    ["a sort code with spaces", "12 34 56"],
    ["a sort code with dots", "Pay to 12.34.56"],
    ["six digits after sort", "Sort: 123456"],
    ["six digits after s/c", "s/c 123456"],
    ["an 8 digit account number", "acc 12345678."],
    ["an 8 digit account number in fours", "Acct 1234 5678"],
    ["the words a/c", "a/c to follow"],
    ["an IBAN in groups", "GB29 NWBK 6016 1331 9268 19"],
    ["an IBAN run together, in lower case", "gb29nwbk60161331926819"],
    ["another valid IBAN", "GB82 WEST 1234 5698 7654 32"],
    ["the words sort code", "Our sortcode is below"],
    ["the words account number", "Account number to follow"],
    ["the words swift code", "SWIFT code on request"],
    ["the word BIC", "BIC NWBKGB2L"],
    // Full-width digits fold to plain ones (NFKC).
    ["a sort code in full-width digits", "\uFF11\uFF12-\uFF13\uFF14-\uFF15\uFF16"],
    // A zero-width space (\p{Cf}) hidden inside the number is taken out first.
    ["an account number split by a zero-width space", "1234\u200B5678"],
    ["a sort code split by a soft hyphen", "12-3\u00AD4-56"],
  ])("flags %s", (_label, text) => {
    expect(looksLikePaymentDetails(text)).toBe(true);
  });

  it.each([
    ["an address", "2 Canal Street\nLeeds LS1 4DL"],
    ["an address with a postcode district and street", "LS12 Mill Lane"],
    ["a longer address of IBAN shape", "LS12 Mill Lane Leeds"],
    ["a phone number", "Call 0113 496 0000"],
    ["7 digits", "1234567"],
    ["9 digits", "123456789"],
    ["a date", "Due 2026-12-11"],
    ["a longer dashed run", "12-34-56-78"],
    ["mixed separators", "12-34.56"],
    ["six digits with no sort code words", "Order 123456"],
    ["a VAT number", "GB123456789"],
    ["an IBAN shape whose check digits fail", "GB28 NWBK 6016 1331 9268 19"],
    ["the bare word swift", "A swift reply"],
    ["sorted followed by digits", "Sorted 123456"],
  ])("does not flag %s", (_label, text) => {
    expect(looksLikePaymentDetails(text)).toBe(false);
  });

  it("reads a bare 8 digits as an account number except in a VAT number or beside company words", () => {
    // A company registration number is 8 digits, like an account number.
    expect(looksLikePaymentDetails("Studio Ltd (company no. 09876543)")).toBe(false);
    expect(looksLikePaymentDetails("Studio Ltd, Company 09876543")).toBe(false);
    expect(looksLikePaymentDetails("Reg 0987 6543")).toBe(false);
    // A Danish VAT number is DK and 8 digits: not read as an account number in vatNumber only.
    expect(vatNumberLooksLikePaymentDetails("DK12345678")).toBe(false);
    expect(looksLikePaymentDetails("DK12345678")).toBe(true);
    // An account number with no company words is still flagged outside a VAT number.
    expect(looksLikePaymentDetails("acc 12345678")).toBe(true);
    // "reg" and "company" only as words: "regular" and "companyx" do not count.
    expect(looksLikePaymentDetails("regular acc 12345678")).toBe(true);
    // Sort codes and account words still count in a VAT number and beside company words.
    expect(vatNumberLooksLikePaymentDetails("Sort code 123456")).toBe(true);
    expect(looksLikePaymentDetails("Company 09876543, sort 12-34-56")).toBe(true);
  });

  it("does not let a Hangul filler or other blank character split a number past the check", () => {
    expect(looksLikePaymentDetails("1234\u31645678")).toBe(true);
    expect(looksLikePaymentDetails("1234\uFFA05678")).toBe(true);
    expect(looksLikePaymentDetails("1234\u115F5678")).toBe(true);
    expect(looksLikePaymentDetails("1234\u28005678")).toBe(true);
    expect(looksLikePaymentDetails("1234\u20285678")).toBe(true);
    expect(looksLikePaymentDetails("1234\uE0005678")).toBe(true);
    // A line break is a real separator: two short numbers on two lines are not an account number.
    expect(looksLikePaymentDetails("1234\n5678")).toBe(false);
  });

  it("checks IBAN check digits by mod 97", () => {
    // GB29 NWBK 6016 1331 9268 19: NWBK60161331926819GB29 as digits is 1 mod 97 (ISO 13616).
    expect(ibanCheckDigitsHold("GB29NWBK60161331926819")).toBe(true);
    // One check digit off: 0 mod 97, not 1.
    expect(ibanCheckDigitsHold("GB30NWBK60161331926819")).toBe(false);
    // Under 15 characters is never an IBAN.
    expect(ibanCheckDigitsHold("GB29NWBK601613")).toBe(false);
  });

  it("reads all four business details and an invoice note, never other kinds or a delete", () => {
    expect(paymentDetailFields(BUSINESS_DETAILS_ROW)).toEqual(["businessAddress"]);
    expect(paymentDetailFields(INVOICE_NOTES_WITH_IBAN)).toEqual(["notes"]);
    const everyField = {
      ...BUSINESS_DETAILS_ROW,
      fields: [
        { name: "businessName", before: null, after: "Studio 12-34-56", format: "text" as const },
        {
          name: "businessEmail",
          before: null,
          after: "pay@studio.example",
          format: "text" as const,
        },
        { name: "businessAddress", before: null, after: "Leeds", format: "text" as const },
        { name: "vatNumber", before: null, after: "Sort code 123456", format: "text" as const },
      ],
    };
    expect(paymentDetailFields(everyField)).toEqual(["businessName", "vatNumber"]);
    // Only the after value counts: payment details already saved are not the agent's text.
    const before = {
      ...BUSINESS_DETAILS_ROW,
      fields: [
        {
          name: "businessAddress",
          before: "sort code 12-34-56",
          after: "Leeds",
          format: "text" as const,
        },
      ],
    };
    expect(paymentDetailFields(before)).toEqual([]);
    expect(paymentDetailFields({ ...INVOICE_NOTES_WITH_IBAN, action: "delete" })).toEqual([]);
    const otherKind = { ...INVOICE_NOTES_WITH_IBAN, kind: "tax_record" };
    expect(paymentDetailFields(otherKind)).toEqual([]);
    // The invoice's client name is not read, whatever it holds.
    const clientName = {
      ...INVOICE_NOTES_WITH_IBAN,
      fields: [{ name: "clientName", before: null, after: "12345678", format: "text" as const }],
    };
    expect(paymentDetailFields(clientName)).toEqual([]);
    // A VAT number of 8 digits is not read as an account number; the same text elsewhere is.
    const vat = {
      ...BUSINESS_DETAILS_ROW,
      fields: [
        { name: "vatNumber", before: null, after: "DK12345678", format: "text" as const },
        { name: "businessName", before: null, after: "DK12345678", format: "text" as const },
      ],
    };
    expect(paymentDetailFields(vat)).toEqual(["businessName"]);
  });
});
