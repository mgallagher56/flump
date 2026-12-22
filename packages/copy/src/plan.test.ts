import { describe, expect, it } from "vite-plus/test";
import { PLAN, PLAN_ACTION, planStatusLine, receiptPlusNote, storePriceLine } from "./plan.js";

describe("plan words", () => {
  it("names the section and the plans", () => {
    expect(PLAN.title).toBe("Your plan");
    expect(PLAN.description).toBe("The plan your account is on.");
    expect(PLAN.freeName).toBe("Flump");
    expect(PLAN.plusName).toBe("Flump Plus");
  });

  it("pins the words web shows", () => {
    expect(PLAN.unavailableWeb).toBe("We could not load your plan. Reload the page to try again.");
    expect(PLAN_ACTION.manageSubscription).toBe("Manage subscription");
    expect(PLAN_ACTION.stripe).toBe(
      "You pay for Flump Plus on the website. To cancel or change plan, use Manage subscription in Settings there.",
    );
    expect(Object.values(PLAN_ACTION.plans).map((p) => [p.label, p.period])).toEqual([
      ["Monthly", "a month"],
      ["Annual", "a year"],
      ["Lifetime", "once"],
    ]);
    expect(storePriceLine("£4.99", "monthly")).toBe("£4.99 a month");
  });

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

  it("says Paid until for Stripe and Until for any other grant, on the London date", () => {
    // 23:59 UTC on 15 January is 23:59 in London (GMT).
    const winter = "2027-01-15T23:59:00.000Z";
    expect(planStatusLine({ plus: true, until: winter, source: "stripe" })).toBe(
      "Paid until 15 January 2027",
    );
    // 23:30 UTC on 31 July is 00:30 on 1 August in London (BST).
    const summer = "2026-07-31T23:30:00.000Z";
    expect(planStatusLine({ plus: true, until: summer, source: "manual" })).toBe(
      "Until 1 August 2026",
    );
    expect(planStatusLine({ plus: true, until: "2026-07-31T22:59:00.000Z", source: null })).toBe(
      "Until 31 July 2026",
    );
  });

  it("says Until, not Paid until, for a plan bought in the App Store or Google Play", () => {
    const spring = "2027-04-01T09:00:00.000Z";
    expect(planStatusLine({ plus: true, until: spring, source: "app_store" })).toBe(
      "Until 1 April 2027",
    );
    expect(planStatusLine({ plus: true, until: spring, source: "play" })).toBe(
      "Until 1 April 2027",
    );
  });
});

describe("receiptPlusNote", () => {
  it("says how many receipts were attached", () => {
    expect(receiptPlusNote(5)).toBe(
      "We saved the record without the receipt. You have attached 5 receipts this tax year, the most on Flump. Flump Plus has no limit.",
    );
  });
});
