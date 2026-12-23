import { describe, expect, it } from "vite-plus/test";
import { feedbackPageName } from "./feedbackPageName";

describe("feedbackPageName", () => {
  it.each([
    ["app", "Home"],
    ["app.pension", "Pension"],
    ["app.debt", "Cards and loans"],
    ["app.accounts.id", "Account details"],
    ["app.self-assessment", "Self Assessment"],
    ["app.self-assessment.rental", "Rental property"],
    ["app.take-home", "Income"],
    ["mobile", "Phone app"],
    ["mobile.more", "More menu"],
    ["mobile.sidebar", "Side menu"],
  ])("names %s as people know it", (source, name) => {
    expect(feedbackPageName(source)).toBe(name);
  });

  it.each([
    ["app.tax.receipts.id", "Tax receipts id"],
    ["mobile.net-worth", "Net worth"],
    ["learn.payslip_guide", "Learn payslip guide"],
    ["toString", "ToString"],
    ["app.constructor", "Constructor"],
  ])("reads %s as words when it has no name", (source, name) => {
    expect(feedbackPageName(source)).toBe(name);
  });
});
