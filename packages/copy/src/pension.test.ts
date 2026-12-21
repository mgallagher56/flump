import { describe, expect, it } from "vite-plus/test";
import {
  asAtTaxYear,
  contributionInputError,
  editPot,
  inPots,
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
      "Add your salary in Profile to see the effect of a change on your take-home pay.",
    );
    expect(TAKE_HOME.missing).toBe(
      "Add your employment type, salary and pension details in Profile to see the estimated effect on take-home pay.",
    );
  });

  it("signs a monthly change both ways", () => {
    expect(signedMonthly(-58)).toBe("-£58 a month");
    expect(signedMonthly(97)).toBe("+£97 a month");
    expect(takeHomeAnnouncement(-58)).toBe("Change in take-home pay, -£58 a month");
  });

  it("puts the relief, tax year and input error into words", () => {
    expect(reliefSentence(39)).toBe("Covered by tax and National Insurance relief: £39 a month.");
    expect(asAtTaxYear("2026/27")).toBe("As at tax year 2026/27");
    expect(contributionInputError(60)).toBe("Enter a percentage from 0 to 60, in steps of 0.5.");
  });
});
