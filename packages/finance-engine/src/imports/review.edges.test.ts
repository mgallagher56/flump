// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  businessDetailFields,
  canUndoChanges,
  commitPlan,
  formatReviewValue,
  groupByMonth,
  ibanCheckDigitsHold,
  keepReadyTicks,
  looksLikePaymentDetails,
  monthRange,
  paymentDetailFields,
  toggleChange,
} from "./review.js";
import type { ChangeRow, PreviewAccount, PreviewRow } from "./review.js";

const change = (ref: string, over: Partial<ChangeRow> = {}): ChangeRow => ({
  ref,
  kind: "work_log",
  action: "edit",
  status: "ready",
  possibleDuplicate: false,
  title: ref,
  fields: [],
  ...over,
});

const balance = (ref: string, month: string, over: Partial<PreviewRow> = {}): PreviewRow => ({
  key: `${ref}:${month}`,
  ref,
  month,
  value: 100,
  status: "new",
  needsTick: false,
  ...over,
});

describe("staged balances", () => {
  it("counts an unchanged row as unchanged even when it is flagged", () => {
    const rows = [balance("a", "2026-08", { status: "unchanged", needsTick: true })];
    expect(commitPlan(rows, new Set())).toEqual({ new: 0, overwrite: 0, unchanged: 1, kept: 0 });
  });

  it("puts months newest first and each month's rows in account order, whatever order they came in", () => {
    const accounts: Array<PreviewAccount> = ["a", "b", "c"].map((ref) => ({
      ref,
      name: ref,
      type: "Saving",
    }));
    const groups = groupByMonth(
      [
        balance("c", "2026-09"),
        balance("b", "2026-08"),
        balance("a", "2026-09"),
        balance("a", "2026-10"),
        balance("b", "2026-09"),
      ],
      accounts,
    );
    expect(groups.map((g) => [g.month, g.rows.map((r) => r.ref)])).toEqual([
      ["2026-10", ["a"]],
      ["2026-09", ["a", "b", "c"]],
      ["2026-08", ["b"]],
    ]);
  });

  it("finds the first and last month in any order", () => {
    const months = ["2026-09", "2026-07", "2026-11", "2026-08"];
    expect(monthRange(months.map((m) => balance("a", m)))).toEqual({
      from: "2026-07",
      to: "2026-11",
    });
  });
});

describe("changes that need one another", () => {
  // c uses b, and b uses a.
  const chain = [
    change("c", { requires: ["b"] }),
    change("b", { requires: ["a"] }),
    change("a"),
    change("other"),
  ];

  it("ticks everything a change uses, one step after another, and nothing else", () => {
    expect(toggleChange(chain, new Set(), "c", true)).toEqual(new Set(["a", "b", "c"]));
  });

  it("unticks everything that used a change, one step after another", () => {
    const all = new Set(["a", "b", "c", "other"]);
    expect([...toggleChange(chain, all, "a", false)]).toEqual(["other"]);
    expect([...keepReadyTicks(chain, new Set(["b", "c", "other"]))]).toEqual(["other"]);
  });

  it("copes with two changes that use each other", () => {
    const pair = [change("a", { requires: ["b"] }), change("b", { requires: ["a"] })];
    expect(toggleChange(pair, new Set(), "a", true)).toEqual(new Set(["a", "b"]));
  });
});

describe("undoing a committed change set", () => {
  // 10 Dec 2026 10:05 UTC + 30 days = 9 Jan 2027 10:05 UTC.
  const committed = "2026-12-10T10:05:00.000Z";

  it("works until the deadline and not from it", () => {
    expect(canUndoChanges(committed, new Date("2027-01-09T10:04:59.999Z"))).toBe(true);
    expect(canUndoChanges(committed, new Date("2027-01-09T10:05:00.000Z"))).toBe(false);
    expect(canUndoChanges(committed, new Date("2027-01-09T10:05:00.001Z"))).toBe(false);
  });

  it("never works for one that was not committed", () => {
    expect(canUndoChanges(null, new Date("2026-12-10T10:05:00.000Z"))).toBe(false);
  });
});

describe("staged values as the review shows them", () => {
  it.each([
    ["01", "January"],
    ["02", "February"],
    ["03", "March"],
    ["04", "April"],
    ["05", "May"],
    ["06", "June"],
    ["07", "July"],
    ["08", "August"],
    ["09", "September"],
    ["10", "October"],
    ["11", "November"],
    ["12", "December"],
  ])("writes month %s as %s", (month, name) => {
    expect(formatReviewValue(`2026-${month}-09`, "date", "Not set")).toBe(`9 ${name} 2026`);
  });

  it("leaves text alone unless all of it is a date that exists in the calendar's months", () => {
    for (const text of ["x2026-04-05", "2026-04-05T10:00", "2026-13-05", "2026-00-05"]) {
      expect(formatReviewValue(text, "date", "Not set")).toBe(text);
    }
  });

  it("says No for false", () => {
    expect(formatReviewValue(false, "text", "Not set")).toBe("No");
  });

  it("shows a value whose type does not match its format as it was staged", () => {
    expect(formatReviewValue("12.5", "money", "Not set")).toBe("12.5");
    expect(formatReviewValue("1234", "number", "Not set")).toBe("1234");
    expect(formatReviewValue(1234, "text", "Not set")).toBe("1234");
    expect(formatReviewValue(2026, "date", "Not set")).toBe("2026");
    expect(formatReviewValue(2026, "entries", "Not set")).toBe("2026");
    expect(formatReviewValue("2026-01-20 Design", "text", "Not set")).toBe("2026-01-20 Design");
  });
});

describe("payment details in staged text", () => {
  // Made-up numbers whose check digits hold (1 mod 97), so only their length decides.
  it.each([
    [14, "NO561234567890", false],
    [15, "NO2812345678901", true],
    [34, "NO64123456789012345678901234567890", true],
    [35, "NO111234567890123456789012345678901", false],
  ])("%s characters with good check digits, %s, is an IBAN: %s", (length, iban, holds) => {
    expect(iban).toHaveLength(length);
    expect(ibanCheckDigitsHold(iban)).toBe(holds);
  });

  it("finds an IBAN with more words after it", () => {
    expect(looksLikePaymentDetails("GB29 NWBK 6016 1331 9268 19 Leeds")).toBe(true);
  });

  it("does not read a/c or s/c inside another word", () => {
    expect(looksLikePaymentDetails("via/c of the studio")).toBe(false);
    expect(looksLikePaymentDetails("a/care of the studio")).toBe(false);
    expect(looksLikePaymentDetails("buses/c 123456")).toBe(false);
  });

  it("reads an email address with payment details in it", () => {
    const row = change("details", {
      kind: "invoicing_settings",
      fields: [
        { name: "businessEmail", before: null, after: "Sort code 123456", format: "text" },
        { name: "logo", before: null, after: "Sort code 123456", format: "text" },
      ],
    });
    expect(paymentDetailFields(row)).toEqual(["businessEmail"]);
    expect(businessDetailFields(row).map((f) => f.name)).toEqual(["businessEmail"]);
  });
});
