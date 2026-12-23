import { describe, expect, it } from "vite-plus/test";
import * as words from "./calculators.js";
import {
  CALCULATORS,
  dateAvalancheSooner,
  dateSnowballSooner,
  debtLegend,
  debtMethodsAnnouncement,
  editDebtLabel,
  mortgageIsaAnnouncement,
  mortgageIsaSooner,
  overdraftAnnouncement,
  overdraftMonthLine,
  PAY_RISE_FROM_PAY,
  payRiseAnnouncement,
  payRisePensionSentence,
  removeDebtLabel,
  section24Announcement,
  section24CarriedForward,
  studentLoanAnnouncement,
  studentLoanAssumptions,
  studentLoanRate,
  studentLoanWrittenOff,
  taxTrapAnnouncement,
  taxTrapAnnualAllowance,
  taxTrapChildcareNote,
  taxTrapChildcareStatus,
  taxTrapFactLine,
  taxTrapGiftAidWorking,
  taxTrapReachNotAbove,
  taxTrapReachOverLimit,
  taxTrapReachTitle,
  taxTrapTaperNote,
  toolLimitError,
  toolPercentError,
  zeroPercentAnnouncement,
} from "./calculators.js";

describe("Calculators words only the phone shows", () => {
  it("the website link to each tool's guide (ruling 3)", () => {
    expect(CALCULATORS.guideOnWebsite).toBe("Guide and common questions on the website");
  });

  it("the line over the pay rise tool when opened from Pay (ruling 6)", () => {
    expect(PAY_RISE_FROM_PAY).toBe(
      "This starts from your saved pay details. They stay as they are, whatever you change here.",
    );
  });

  it("has no line sending people to the website for a pay rise chart: neither app has one", () => {
    expect(words).not.toHaveProperty("PAY_RISE_CHART_ON_WEBSITE");
  });
});

describe("Calculators: a field that cannot be read or is outside its limit", () => {
  it("asks for a percentage with the decimal places the field takes", () => {
    expect([0, 1, 2].map(toolPercentError)).toEqual([
      "Enter a whole percentage, such as 50.",
      "Enter a percentage with up to 1 decimal place, such as 24.9.",
      "Enter a percentage with up to 2 decimal places, such as 4.25.",
    ]);
  });

  it("names both limits and the figure held, in the field's own kind", () => {
    expect(toolLimitError("money", { min: 0, max: 50_000 }, 50_000)).toBe(
      "Enter an amount from £0 to £50,000. Until then, £50,000 is used.",
    );
    expect(toolLimitError("percent", { min: 0, max: 39.9 }, 39.9)).toBe(
      "Enter a percentage from 0% to 39.9%. Until then, 39.9% is used.",
    );
    expect(toolLimitError("number", { min: 1, max: 6 }, 4.5)).toBe(
      "Enter a number from 1 to 6. Until then, 4.5 is used.",
    );
  });

  it("writes one of a unit without its plural, and leaves a unit that is not a plural", () => {
    expect(toolLimitError("whole", { min: 1, max: 40 }, 40, "years")).toBe(
      "Enter a number from 1 year to 40 years. Until then, 40 years is used.",
    );
    expect(toolLimitError("whole", { min: 1, max: 9 }, 1, "a month")).toBe(
      "Enter a number from 1 a month to 9 a month. Until then, 1 a month is used.",
    );
  });
});

describe("Calculators: debts, cards, overdrafts and mortgages", () => {
  it("names each debt, with its kind when it has one", () => {
    expect([debtLegend(1, "credit card"), debtLegend(3)]).toEqual([
      "Debt 1: credit card",
      "Debt 3",
    ]);
    expect(editDebtLabel(2)).toBe("Edit debt 2 rate and minimum payment");
    expect(removeDebtLabel(2)).toBe("Remove debt 2");
  });

  it("gives the other method's date whichever method is sooner", () => {
    expect(dateAvalancheSooner("October 2029")).toBe(
      "With the highest rate first. Smallest balance first: October 2029.",
    );
    expect(dateSnowballSooner("October 2029")).toBe(
      "With the smallest balance first. Highest rate first: October 2029.",
    );
  });

  it("reads out both methods, or why there is no date", () => {
    const avalanche = { debtFreeDate: "May 2029", totalInterest: 1200 };
    const snowball = { debtFreeDate: "June 2029", totalInterest: 1350 };
    expect(debtMethodsAnnouncement("both", avalanche, snowball)).toBe(
      "Illustration: highest rate first, estimated debt-free date May 2029, total interest £1,200. Smallest balance first, estimated debt-free date June 2029, total interest £1,350",
    );
    expect(debtMethodsAnnouncement("nothingOwed", avalanche, snowball)).toBe(
      "Illustration: there is no debt balance to pay off",
    );
    expect(debtMethodsAnnouncement("notPaidOff", avalanche, snowball)).toBe(
      "Illustration: the debts are not paid off at these payments",
    );
  });

  it("reads out the 0% card, overdraft and mortgage or ISA results", () => {
    expect(zeroPercentAnnouncement(125)).toBe(
      "Illustration: £125 a month pays off the balance before the 0% deal ends",
    );
    expect(overdraftMonthLine(40)).toBe("£40 a month, charged to your current account.");
    expect(overdraftAnnouncement(480)).toBe(
      "Illustration: estimated overdraft interest £480 a year",
    );
    expect(mortgageIsaSooner("5 years 4 months")).toBe(
      "Overpaying pays the mortgage off 5 years 4 months sooner, if the rate stays the same.",
    );
    expect(mortgageIsaAnnouncement(21_000, 24_500)).toBe(
      "Illustration: overpaying, estimated interest saved £21,000. ISA, estimated growth £24,500.",
    );
  });
});

describe("Calculators: student loans, rent and income over the taper", () => {
  it("words the student loan's rate, outcome and what the estimate assumes", () => {
    expect(studentLoanWrittenOff(30)).toBe("Written off after 30 years");
    expect(studentLoanRate(9, 29_385)).toBe(
      "Repayments on this plan are 9% of pay above £29,385 a year.",
    );
    expect(studentLoanAssumptions(4.3, 30)).toContain("interest stays at 4.3% a year");
    expect(studentLoanAssumptions(4.3, 30)).toContain("the loan has its full 30 years left.");
    expect(studentLoanAnnouncement(80, 960)).toBe(
      "Illustration: estimated repayment £80 a month, £960 a year",
    );
  });

  it("keeps the minus sign on a cash loss from rent", () => {
    expect(section24Announcement(2400, -300)).toBe(
      "Illustration: estimated tax on rental income £2,400 a year. Estimated cash left -£300 a year.",
    );
    expect(section24CarriedForward(750)).toBe(
      "£750 of mortgage interest could not be used this year. It carries forward to next year.",
    );
  });

  it("writes the taper's lines from the figures it is given", () => {
    expect(taxTrapReachTitle(100_000)).toBe("Where adjusted net income is £100,000");
    expect(taxTrapReachNotAbove(98_000, 100_000)).toBe(
      "With no pension contribution, adjusted net income is an estimated £98,000. That is not above £100,000.",
    );
    expect(taxTrapReachOverLimit(60_000, 100_000)).toBe(
      "A contribution of £60,000, the most this calculator takes at this pay, leaves adjusted net income over £100,000.",
    );
    expect(taxTrapAnnualAllowance(60_000)).toContain("pension contributions is £60,000.");
    expect(taxTrapFactLine(100_000)).toContain("Above £100,000 of adjusted net income");
    expect(taxTrapTaperNote(100_000, 125_140)).toContain(
      "Taper: adjusted net income from £100,000 to £125,140.",
    );
  });

  it("writes what each pound of Gift Aid takes off, in pence", () => {
    expect(taxTrapGiftAidWorking(1.25)).toContain(
      "Each £1 you give with Gift Aid takes £1.25 off adjusted net income.",
    );
  });

  it("says which side of the childcare line the estimate falls", () => {
    expect(taxTrapChildcareStatus(104_000, true, 100_000)).toBe(
      "With this contribution, adjusted net income is an estimated £104,000: over £100,000.",
    );
    expect(taxTrapChildcareStatus(100_000, false, 100_000)).toBe(
      "With this contribution, adjusted net income is an estimated £100,000: £100,000 or less.",
    );
    expect(taxTrapChildcareNote(100_000)).toContain("adjusted net income is over £100,000.");
  });

  it("puts the drop in take-home pay beside what reaches the pension", () => {
    expect(taxTrapAnnouncement(5000, 2000, 5000)).toBe(
      "An extra £5,000 a year into your pension would lower take-home by an estimated £2,000, and £5,000 would reach your pension.",
    );
    expect(payRisePensionSentence(1000, 580.5, 1000, 2)).toBe(
      "An extra £1,000.00 a year into your pension would lower take-home by an estimated £580.50, and £1,000.00 would reach your pension.",
    );
    expect(payRiseAnnouncement(580, 0)).toBe("Take-home from the next £1,000: an estimated £580");
  });
});
