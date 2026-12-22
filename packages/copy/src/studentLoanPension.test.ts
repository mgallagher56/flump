import { ADVICE_PATTERNS } from "@flump/finance-engine";
import {
  STUDENT_LOAN_PENSION_EXAMPLE,
  studentLoanPensionTool,
} from "@flump/finance-engine/calculators";
import type { StudentLoanPensionInput } from "@flump/finance-engine/calculators";
import { describe, expect, it } from "vite-plus/test";
import {
  STUDENT_LOAN_PAYMENT_LINES,
  STUDENT_LOAN_PENSION,
  STUDENT_LOAN_PENSION_ENTRY,
  STUDENT_LOAN_PENSION_LINES,
  STUDENT_LOAN_PENSION_SWITCH,
  studentLoanPensionAnnouncement,
  studentLoanPensionNotice,
  studentLoanPensionRows,
  studentLoanPensionWorking,
} from "./studentLoanPension.js";

const estimate = (change: Partial<StudentLoanPensionInput> = {}) => {
  const { state } = studentLoanPensionTool(
    { ...STUDENT_LOAN_PENSION_EXAMPLE, ...change },
    new Date("2026-12-22T12:00:00Z"),
  );
  if (state.kind !== "estimate") {
    throw new Error("expected an estimate");
  }
  return state;
};

const writeOff = (change: Partial<StudentLoanPensionInput>) =>
  studentLoanPensionWorking(estimate(change)).find((line) => line.includes("written off"));

describe("the student loan or pension words", () => {
  it("keeps the tool closed until the solicitor has answered", () => {
    expect(STUDENT_LOAN_PENSION_SWITCH.open).toBe(false);
  });

  it("never ranks the two or says what to do", () => {
    const state = estimate({ alsoPostgrad: true });
    const words = [
      ...Object.values(STUDENT_LOAN_PENSION),
      ...Object.values(STUDENT_LOAN_PENSION_ENTRY),
      ...STUDENT_LOAN_PAYMENT_LINES,
      ...STUDENT_LOAN_PENSION_LINES,
      ...studentLoanPensionRows(state).map((row) => row.label),
      ...studentLoanPensionWorking(state),
      studentLoanPensionAnnouncement(state),
    ];
    for (const line of words) {
      expect(line).not.toMatch(/\b(should|best|better|worse|more than|instead|recommend|save)\b/i);
      expect(line).not.toMatch(/[—–]/);
      for (const { id, pattern } of ADVICE_PATTERNS) {
        expect(line, id).not.toMatch(pattern);
      }
    }
  });

  it("lists the postgraduate loan only when it is repaid as well", () => {
    expect(studentLoanPensionRows(estimate()).map((row) => row.id)).toEqual([
      "extraToLoan",
      "repaidFromPay",
      "intoPension",
      "loanLeft",
    ]);
    expect(studentLoanPensionRows(estimate({ alsoPostgrad: true }))[2]?.id).toBe(
      "postgradRepaidFromPay",
    );
  });

  it("gives age 65 only for the plans that have it", () => {
    expect(writeOff({ plan: "plan1" })).toBe(
      "This plan is written off 25 years after the April when repayments were first due, or at age 65 for some older loans.",
    );
    expect(writeOff({ plan: "plan5" })).toBe(
      "This plan is written off 40 years after the April when repayments were first due.",
    );
  });

  it("gives the postgraduate loan's rate when it is repaid as well", () => {
    const line = "Postgraduate loan repayments are 6% of pay above £21,000 a year.";
    expect(studentLoanPensionWorking(estimate({ alsoPostgrad: true }))).toContain(line);
    expect(studentLoanPensionWorking(estimate())).not.toContain(line);
  });

  it("says why there is no estimate, and says nothing when there is one", () => {
    expect(studentLoanPensionNotice({ kind: "notice", notice: "Not published." })).toBe(
      "Not published.",
    );
    expect(studentLoanPensionNotice(estimate())).toBeNull();
    expect(studentLoanPensionAnnouncement({ kind: "nothingOwed" })).toBe(
      STUDENT_LOAN_PENSION.nothingOwed,
    );
  });
});
