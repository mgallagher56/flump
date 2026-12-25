import { describe, expect, it } from "vite-plus/test";
import {
  asAtTaxYear,
  contributionInputError,
  editPot,
  inPots,
  methodNote,
  OWN_PENSION,
  ownInputError,
  ownPercentLeftOut,
  potMonthly,
  pounds,
  reliefSentence,
  salaryYearly,
  signedMonthly,
  TAKE_HOME,
  takeHomeAnnouncement,
  ZONE,
} from "./pension.js";

describe("the Pension page's words", () => {
  it("counts the pots, one and several", () => {
    expect(inPots(1)).toBe("In 1 pension pot");
    expect(inPots(2)).toBe("In 2 pension pots");
  });

  it("names a pot's edit control and the salary", () => {
    expect(editPot("Old pot")).toBe("Edit Old pot");
    expect(pounds(58_000)).toBe("£58,000");
    expect(salaryYearly(58_000)).toBe("£58,000 a year");
  });

  it("says the sentences with a Profile link in full", () => {
    expect(ZONE.noSalary).toBe(
      "Add your salary in Profile to see the effect of a change on your take-home pay and your pot.",
    );
    expect(TAKE_HOME.missing).toBe(
      "Add your employment type, salary and pension details in Profile to see the estimated effect on take-home pay and your pot.",
    );
  });

  it("says what goes into a pot, and never that a salary contribution goes into it", () => {
    expect(potMonthly({ isCurrent: true, monthlyContribution: 250 }, true)).toBe("£250 a month");
    expect(potMonthly({ isCurrent: true, monthlyContribution: 0 }, true)).toBe(
      "Nothing besides what goes in from your salary",
    );
    expect(potMonthly({ isCurrent: true, monthlyContribution: 0 }, false)).toBe(
      "No monthly payment set",
    );
    expect(potMonthly({ isCurrent: false, monthlyContribution: 250 }, true)).toBe(
      "Past pot with nothing going in",
    );
  });

  it("signs a monthly change both ways", () => {
    expect(signedMonthly(-58)).toBe("-£58 a month");
    expect(signedMonthly(97)).toBe("+£97 a month");
    expect(takeHomeAnnouncement(-58)).toBe("Change in take-home pay, -£58 a month");
  });

  it("puts the relief, tax year and input error into words", () => {
    expect(reliefSentence(39)).toBe("Covered by tax and National Insurance relief: £39 a month.");
    // The top-up is the relief when a self-employed person pays from their own bank account.
    expect(reliefSentence(100, "relief-at-source")).toBe(
      "Covered by the provider's top-up and any extra tax relief: £100 a month.",
    );
    expect(asAtTaxYear("2026/27")).toBe("As at tax year 2026/27");
    expect(contributionInputError(60)).toBe("Enter a percentage from 0 to 60 in steps of 0.5.");
    expect(ownInputError(4000)).toBe("Enter an amount from £0 to £4,000.");
  });

  it("says how a change is paid, one note for each way", () => {
    expect(methodNote("assumed")).toBe(TAKE_HOME.methodAssumed);
    expect(methodNote("net-pay")).toBe(TAKE_HOME.methodNetPay);
    expect(methodNote("salary-sacrifice")).toBe(TAKE_HOME.methodSalarySacrifice);
    expect(methodNote("relief-at-source")).toBe(OWN_PENSION.method);
  });

  it("tells a self-employed person what the page leaves out, and never names an employer", () => {
    expect(ownPercentLeftOut(5)).toBe(
      "The 5% contribution in your profile is left out here. It still counts in your take-home pay estimate.",
    );
    expect(OWN_PENSION.noIncome).toMatch(/^Add your income in /);
    expect(Object.values(OWN_PENSION).join(" ")).not.toMatch(/employer|salary/i);
  });
});
