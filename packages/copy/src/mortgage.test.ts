import { describe, expect, it } from "vite-plus/test";
import {
  FIGURES,
  accountOption,
  btlPropertyCount,
  emptyWords,
  endsWithMortgageLine,
  equityBarShareNote,
  equityShareSubline,
  grossYieldLine,
  higherLabel,
  higherValue,
  interestLegend,
  interestShare,
  lastUpdatedWords,
  loanLegend,
  lowerLabel,
  lowerValue,
  overpayEmptyPrompt,
  overpayNote,
  overpayOutcome,
  overpaySummary,
  overpayTableCaption,
  partialLabel,
  partialPrompt,
  paymentAt,
  rateAssumption,
  rateChangeBasis,
  rateChangeNote,
  savedFieldsLine,
  savedLine,
  savedWithDetail,
  zoneAnnouncement,
  zoneSummaryModified,
  zoneSummarySaved,
} from "./mortgage.js";

describe("the Mortgage page's words", () => {
  it("the account choice and the three empty wordings", () => {
    expect(accountOption("Residential mortgage", 186_000)).toBe("Residential mortgage (£186,000)");
    expect(accountOption(null, 30_000)).toBe("Mortgage (£30,000)");
    expect(emptyWords("btl")).toEqual({
      title: "No buy to let mortgage added",
      description:
        "If a property you let has a mortgage, add it to see its payment and loan to value here.",
      action: "Add a buy to let mortgage",
    });
    expect(emptyWords("none")).toEqual({
      title: "No mortgage added",
      description: "If you have a mortgage, add it to see your payment and when the term ends.",
      action: "Add a mortgage",
    });
    expect(emptyWords("noAccount")).toEqual({
      title: "No mortgage account added",
      description:
        "Your details say you have a mortgage, but no mortgage account has been added. Add one to see your figures here.",
      action: "Add mortgage account",
    });
  });

  it("loan to value says what it is, then one general fact about lenders, home or rental", () => {
    expect(FIGURES.ltvExplain).toBe(
      "Your mortgage balance divided by the home value you saved. Lenders often group mortgage rates into loan to value bands, and each lender sets its own.",
    );
    expect(FIGURES.ltvExplainBtl).toBe(
      "Your buy to let mortgage balance divided by the property value you saved. Lenders often group mortgage rates into loan to value bands, and each lender sets its own.",
    );
  });

  it("the partial state's labels and prompt", () => {
    expect(partialLabel("balance")).toBe("Remaining balance");
    expect(partialLabel("payment")).toBe("Monthly payment");
    expect(partialLabel("rate")).toBe("Interest rate");
    expect(partialLabel("yearsLeft")).toBe("Years left");
    expect(partialPrompt(false, ["years left"])).toBe(
      "Add your years left to see when the term ends and what overpaying would change",
    );
    expect(partialPrompt(true, ["balance", "interest rate"])).toBe(
      "Add your buy to let mortgage balance and interest rate to see your monthly payment and what overpaying would change",
    );
  });

  it("the buy to let count and yield line", () => {
    expect([btlPropertyCount(1), btlPropertyCount(2)]).toEqual(["1 property", "2 properties"]);
    // 6 to one decimal place is 6.0; 4.26 is 4.3.
    expect([grossYieldLine(6), grossYieldLine(4.26)]).toEqual([
      "Gross yield 6.0%",
      "Gross yield 4.3%",
    ]);
  });

  it("the Saved line", () => {
    expect(savedLine({ kind: "month", year: 2026, month: 11 })).toBe(
      "Saved. Last updated November 2026",
    );
    expect(savedLine({ kind: "day", iso: "2026-12-02T10:00:00.000Z" })).toBe(
      "Saved. Last updated 2 December 2026",
    );
    expect(savedLine(null)).toBe("Saved");
    expect(lastUpdatedWords("2 December 2026")).toBe("Last updated 2 December 2026");
    expect(savedWithDetail("Last updated May 2026")).toBe("Saved. Last updated May 2026");
    expect(savedWithDetail(null)).toBe("Saved");
  });

  it("the equity share subline", () => {
    expect(equityShareSubline(50, 50, true)).toBe("At your 50% share");
    expect(equityShareSubline(null, null, true)).toBeNull();
    expect(equityShareSubline(50, null, true)).toBe(
      "At your share of the home and of the mortgage",
    );
    expect(equityShareSubline(60, null, false)).toBe("At your 60% share");
    expect(equityBarShareNote(null, 100)).toBeNull();
    expect(equityBarShareNote(50, 50)).toBe(
      "At your 50% share. The balance on the rest of this page is the whole mortgage.",
    );
    expect(equityBarShareNote(50, null)).toBe("At your share of the home and of the mortgage.");
  });

  it("the what-if zone's announcement and summaries", () => {
    expect(zoneAnnouncement(1450, 200)).toBe(
      "Monthly payment £1,450, including £200 extra a month",
    );
    expect(zoneAnnouncement(1250, 0)).toBe("Monthly payment £1,250");
    expect(zoneSummaryModified("Monthly payment £1,250")).toBe(
      "Your illustration: Monthly payment £1,250.",
    );
    // 218 months is 18 years 2 months.
    expect(zoneSummarySaved(186_000, 4.5, 218 / 12)).toBe(
      "Starting from your mortgage of £186,000 at 4.5% with 18 years 2 months left.",
    );
  });

  it("the overpay prompt names what is missing", () => {
    expect(overpayEmptyPrompt(0, 0, 0)).toBe(
      "Add your balance, interest rate and years left to see what overpaying would change.",
    );
    expect(overpayEmptyPrompt(100, 0, 10)).toBe(
      "Add your interest rate to see what overpaying would change.",
    );
    expect(overpayEmptyPrompt(100, 4, 0)).toBe(
      "Add the years left under Starting figures to see what overpaying would change.",
    );
    expect(overpayEmptyPrompt(100, 4, 10)).toBe(
      "Check your starting figures to see what overpaying would change.",
    );
  });

  it("the overpay result and table", () => {
    expect(overpayOutcome(true, 12_000, 0)).toBe("£12,000 less");
    expect(overpayOutcome(false, 0, 42)).toBe("3 years 6 months");
    expect(overpayOutcome(false, 0, 0)).toBe("The same payoff date");
    expect(rateAssumption(4.5)).toBe("Assumes the rate stays at 4.5% for the whole term.");
    expect(overpayNote(18_500, 4.5)).toBe(
      "Less interest in total (estimate): ~£18,500. Assumes the rate stays at 4.5% for the whole term.",
    );
    expect(overpayTableCaption(true)).toBe(
      "Mortgage balance by year, no overpayment and with overpayment",
    );
    expect(overpayTableCaption(false)).toBe("Mortgage balance by year");
  });

  it("the overpay chart summary", () => {
    const input = {
      overpayment: 200,
      savedEstimate: 18_500,
      interestSaved: 18_539,
      monthsSaved: 42,
      interestOnly: false,
      loanAmount: 186_000,
      totalMonths: 216,
    };
    expect(overpaySummary(input)).toBe(
      "Illustration: overpaying £200 a month means ~£18,500 less interest in total and the mortgage paid off 3 years 6 months sooner.",
    );
    expect(overpaySummary({ ...input, monthsSaved: 0 })).toBe(
      "Illustration: overpaying £200 a month means ~£18,500 less interest in total.",
    );
    expect(overpaySummary({ ...input, overpayment: 0, interestOnly: true })).toBe(
      "Illustration: the balance owed stays at £186,000 for the whole term.",
    );
    expect(overpaySummary({ ...input, interestSaved: 0 })).toBe(
      "Illustration: the mortgage is paid off over 18 years.",
    );
  });

  it("the rate change basis and note", () => {
    const fixEnd = { date: "2028-07-20", ended: false, monthsRemaining: 20 };
    expect(rateChangeBasis(186_000, 4.5, fixEnd)).toBe(
      "Starting from £186,000 at 4.5%, fixed until July 2028.",
    );
    expect(rateChangeBasis(186_000, 4.5, { ...fixEnd, ended: true })).toBe(
      "Starting from £186,000 at 4.5%.",
    );
    expect(rateChangeBasis(186_000, 4.5, null)).toBe("Starting from £186,000 at 4.5%.");
    expect(paymentAt(4.5)).toBe("Payment at 4.5%");
    const note = {
      fixEndDate: "2028-07-20",
      balanceAtFixEnd: 174_547.34,
      termYears: 18,
      interestOnly: false,
    };
    expect(rateChangeNote(note)).toBe(
      "Starting from your estimated balance of £174,547 when your fixed rate ends in July 2028.",
    );
    expect(rateChangeNote({ ...note, fixEndDate: null })).toBe("Over 18 years, repayment.");
    expect(rateChangeNote({ ...note, balanceAtFixEnd: null, interestOnly: true })).toBe(
      "Over 18 years, interest-only.",
    );
    expect(rateChangeNote({ ...note, fixEndDate: null, termYears: 0 })).toBeUndefined();
    expect(rateChangeNote({ ...note, fixEndDate: null, termYears: null })).toBeUndefined();
  });

  it("the higher and lower payments", () => {
    expect(higherLabel(5.5, 1)).toBe("Payment at 5.5%, 1 point higher");
    expect(lowerLabel(2.5, 2)).toBe("Payment at 2.5%, 2 points lower");
    expect(higherValue(1343, 93)).toBe("£1,343 (+£93)");
    expect(lowerValue(1162, 89, false)).toBe("£1,162 (−£89)");
    expect(lowerValue(1251, 0, true)).toBe("£1,251 (£0)");
  });

  it("when the overpaid mortgage ends a comparison", () => {
    expect(endsWithMortgageLine(34)).toBe(
      "Compared over 2 years 10 months, up to when the overpaid mortgage would end.",
    );
  });

  it("the cost details", () => {
    expect(interestShare(31.77)).toBe("31.8% of the total is interest");
    expect(loanLegend(false, 186_000)).toBe("Loan repaid: £186,000");
    expect(loanLegend(true, 186_000)).toBe("Loan to repay at the end: £186,000");
    expect(interestLegend(86_602)).toBe("Interest: £86,602");
  });

  it("what an edit saved, in one order whatever order it was sent in", () => {
    expect(savedFieldsLine(["interestRate", "balance"])).toBe("Saved balance and interest rate");
    expect(savedFieldsLine(["termMonths", "homeValue", "repaymentType"])).toBe(
      "Saved repayment type, term and home value",
    );
    expect(savedFieldsLine(["linkedAccountId"])).toBe("Saved property");
    expect(savedFieldsLine([])).toBe("No changes to save");
  });
});
