// @vitest-environment node
import { RECEIPT } from "@flump/copy/selfAssessment";
import { describe, expect, it } from "vite-plus/test";
import { PLUS_KEY_TERMS, PLUS_PROMPT_MESSAGE, PLUS_TICK_LABEL, planStatusLine } from "./plusCopy";

describe("planStatusLine", () => {
  it("is null on Flump, whatever else the answer holds", () => {
    expect(planStatusLine({ plus: false, until: null, source: null })).toBeNull();
    expect(
      planStatusLine({ plus: false, until: "2027-01-16T12:00:00.000Z", source: "stripe" }),
    ).toBeNull();
  });

  it("says Lifetime for Plus with no end date", () => {
    expect(planStatusLine({ plus: true, until: null, source: "stripe" })).toBe("Lifetime");
    expect(planStatusLine({ plus: true, until: null, source: "manual" })).toBe("Lifetime");
  });

  it.each([
    // 23:59 UTC on 15 January is 23:59 in London (GMT): still 15 January.
    ["2027-01-15T23:59:00.000Z", "15 January 2027"],
    // 23:30 UTC on 31 July is 00:30 on 1 August in London (BST, UTC+1).
    ["2026-07-31T23:30:00.000Z", "1 August 2026"],
    // 22:59 UTC on 31 July is 23:59 on 31 July in London.
    ["2026-07-31T22:59:00.000Z", "31 July 2026"],
  ])("gives the London date of %s in full (%s)", (until, date) => {
    expect(planStatusLine({ plus: true, until, source: "stripe" })).toBe(`Paid until ${date}`);
    expect(planStatusLine({ plus: true, until, source: "manual" })).toBe(`Until ${date}`);
    expect(planStatusLine({ plus: true, until, source: null })).toBe(`Until ${date}`);
  });
});

describe("signed Plus wording", () => {
  it("holds the signed key terms and tick label word for word", () => {
    expect(PLUS_KEY_TERMS.monthly).toBe(
      "Flump Plus monthly. £4.99 a month, paid today and then every month. It renews until you cancel. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the month you have paid for. You can change your mind within 14 days of your first payment and get a full refund. To ask, use Send feedback in the menu.",
    );
    expect(PLUS_TICK_LABEL).toBe(
      "I have read the key terms. I want Flump Plus to start today and to pay now.",
    );
  });
});

describe("the receipts prompt", () => {
  it("reads as the phone's note, so the phone's allowance is web's", () => {
    expect(PLUS_PROMPT_MESSAGE.receipts).toBe(RECEIPT.plusNote);
  });
});
