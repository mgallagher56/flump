import { describe, expect, it } from "vite-plus/test";
import { formatImportDate } from "./review.js";

describe("formatImportDate", () => {
  it("spells every month from a fixed table, September as Sep", () => {
    // Noon UTC on the 15th is the 15th in London in every month (GMT or BST).
    const expected = [
      "15 Jan 2026",
      "15 Feb 2026",
      "15 Mar 2026",
      "15 Apr 2026",
      "15 May 2026",
      "15 Jun 2026",
      "15 Jul 2026",
      "15 Aug 2026",
      "15 Sep 2026",
      "15 Oct 2026",
      "15 Nov 2026",
      "15 Dec 2026",
    ];
    const got = expected.map((_, i) =>
      formatImportDate(`2026-${String(i + 1).padStart(2, "0")}-15T12:00:00.000Z`),
    );
    expect(got).toEqual(expected);
  });

  it("gives the day without a leading zero", () => {
    expect(formatImportDate("2026-09-05T10:00:00.000Z")).toBe("5 Sep 2026");
  });

  it("changes day at midnight GMT (winter: London is UTC)", () => {
    // 23:59:59 UTC on 15 January is 23:59:59 in London; one second later is 16 January.
    expect(formatImportDate("2026-01-15T23:59:59.000Z")).toBe("15 Jan 2026");
    expect(formatImportDate("2026-01-16T00:00:00.000Z")).toBe("16 Jan 2026");
  });

  it("changes day at midnight BST (summer: London is UTC+1)", () => {
    // 22:59:59 UTC on 30 June is 23:59:59 BST; 23:00:00 UTC is 00:00:00 BST on 1 July.
    expect(formatImportDate("2026-06-30T22:59:59.000Z")).toBe("30 Jun 2026");
    expect(formatImportDate("2026-06-30T23:00:00.000Z")).toBe("1 Jul 2026");
  });

  it("changes year at midnight in London", () => {
    expect(formatImportDate("2026-12-31T23:59:59.000Z")).toBe("31 Dec 2026");
    expect(formatImportDate("2027-01-01T00:00:00.000Z")).toBe("1 Jan 2027");
  });

  it("reads an offset timestamp as the same instant", () => {
    // 00:30 on 1 September at +02:00 is 22:30 UTC on 31 August, which is 23:30 BST on 31 August.
    expect(formatImportDate("2026-09-01T00:30:00.000+02:00")).toBe("31 Aug 2026");
  });
});
