/**
 * The words of the "Student loan or pension" calculator, read by web and the phone, and the one
 * switch that keeps it closed in both.
 *
 * Closed until a solicitor answers whether Flump may show the two side by side (E25 calculator
 * extensions design, part B). The words give two sets of figures the same weight: no winner, no
 * difference and nothing to do about either (advice policy R1, R2, R5). The figures come from the
 * engine (`studentLoanPensionTool`).
 */
import type {
  StudentLoanPensionSide,
  StudentLoanPensionState,
  StudentLoanToolPlan,
} from "@flump/finance-engine/calculators";
import { formatCurrency } from "@flump/format";
import { PENSION_ACCESS_LINES } from "./pensionAccess.js";

/** While false the tool is in no list and its address is not found, on web and on the phone. */
export const STUDENT_LOAN_PENSION_SWITCH: { readonly open: boolean } = { open: false };

const money = (n: number) => formatCurrency(n);

export const STUDENT_LOAN_PENSION = {
  plan: "Student loan plan",
  alsoPostgrad: "I also repay a postgraduate loan",
  salary: "Yearly salary before tax",
  balance: "Student loan balance",
  monthly: "Less take-home pay a month",
  region: "Where you pay tax",
  /** The one figure both sides share, above the comparison. */
  lessTakeHome: "Less take-home pay a year",
  lessTakeHomeNote: "This is the same for both over one tax year.",
  controlsLabel: "Your figures",
  contentLabel: "The two side by side",
  loan: "Extra loan payments",
  pension: "Pension by salary sacrifice",
  working: "How this is worked out",
  needsFigures: "Enter a salary, a balance and a monthly amount to see an estimate.",
  rulesChanged:
    "The rules for salary sacrifice change from April 2029 and are not in Flump yet, so there is no estimate.",
  nothingOwed: "There is no balance left to repay, so there is nothing to compare.",
  clearedWithinYear:
    "These payments would clear the loan within the year, so there is no full year to compare.",
  payTooLow: "This pay does not cover that much less take-home pay, so there is no estimate.",
} as const;

/** Under the loan figures, always in view and the same for everyone. */
export const STUDENT_LOAN_PAYMENT_LINES = [
  "Repayments from pay depend on pay, not on the balance.",
  "An extra payment cannot be refunded. It lowers the total repaid only if the loan is cleared before it is written off.",
  "Any balance left when the plan ends is written off. Interest is added and is not shown.",
] as const;

/** Under the pension figures, always in view and the same for everyone. */
export const STUDENT_LOAN_PENSION_LINES = [
  ...PENSION_ACCESS_LINES,
  "Charges and growth are not shown.",
  "Salary sacrifice cannot take pay below the minimum wage.",
] as const;

type Estimate = Extract<StudentLoanPensionState, { kind: "estimate" }>;

/** `lessTakeHome` is the same on both sides, so it stands above the rows, once. */
type SideFigure = Exclude<keyof StudentLoanPensionSide, "lessTakeHome">;

export interface StudentLoanPensionRow {
  id: SideFigure;
  label: string;
  loan: string;
  pension: string;
}

/** The rows, the same for both sides and in one fixed order. */
export function studentLoanPensionRows({
  loan,
  pension,
}: Pick<Estimate, "loan" | "pension">): Array<StudentLoanPensionRow> {
  const row = (id: SideFigure, label: string): StudentLoanPensionRow => ({
    id,
    label,
    loan: money(loan[id] ?? 0),
    pension: money(pension[id] ?? 0),
  });
  return [
    row("extraToLoan", "Extra paid to the loan"),
    row("repaidFromPay", "Loan repaid from pay"),
    ...(loan.postgradRepaidFromPay === null
      ? []
      : [row("postgradRepaidFromPay", "Postgraduate loan repaid from pay")]),
    row("intoPension", "Paid into a pension"),
    row("loanLeft", "Loan left after the year without interest added"),
  ];
}

/** The line in place of the figures, or null when there is an estimate. */
export function studentLoanPensionNotice(state: StudentLoanPensionState): string | null {
  switch (state.kind) {
    case "notice":
      return state.notice;
    case "needsFigures":
      return STUDENT_LOAN_PENSION.needsFigures;
    case "rulesChanged":
      return STUDENT_LOAN_PENSION.rulesChanged;
    case "nothingOwed":
      return STUDENT_LOAN_PENSION.nothingOwed;
    case "clearedWithinYear":
      return STUDENT_LOAN_PENSION.clearedWithinYear;
    case "payTooLow":
      return STUDENT_LOAN_PENSION.payTooLow;
    case "estimate":
      return null;
  }
}

/** The tool's name, line and guide, kept here so web and the phone hold one text. */
export const STUDENT_LOAN_PENSION_ENTRY = {
  title: "Student loan or pension calculator",
  description:
    "Compare a year of extra student loan payments with a pension contribution that lowers take-home pay by the same amount.",
} as const;

/** Read out once the inputs settle: both sides in the same words, or the notice. */
export function studentLoanPensionAnnouncement(state: StudentLoanPensionState): string {
  if (state.kind !== "estimate") {
    return studentLoanPensionNotice(state) ?? "";
  }
  const { loan, pension } = state;
  return `For ${money(loan.lessTakeHome)} less take-home pay a year: ${money(loan.extraToLoan)} extra paid to the loan, or ${money(pension.intoPension)} paid into a pension.`;
}

/** GOV.UK, 22 December 2026: Plan 1 before September 2006 and Plan 4 before August 2007. */
const OLDER_LOANS_END_AT_65: ReadonlySet<StudentLoanToolPlan> = new Set(["plan1", "plan4"]);

export const studentLoanPensionWorking = (state: Estimate): Array<string> => [
  `Repayments on this plan are ${state.ratePercent}% of pay above ${money(state.threshold)} a year.`,
  ...(state.postgrad
    ? [
        `Postgraduate loan repayments are ${state.postgrad.ratePercent}% of pay above ${money(state.postgrad.threshold)} a year.`,
      ]
    : []),
  "Salary sacrifice means giving up pay, and an employer paying that amount into a pension. Income Tax, National Insurance and student loan repayments are then worked out on the lower pay.",
  "The pension figure is the pay given up that lowers take-home pay by the amount you enter. It is worked out on a full year's pay rather than each pay period.",
  "Not every employer offers salary sacrifice. It can change benefits that depend on earnings, such as Maternity Allowance.",
  "What an employer saves in National Insurance is not counted. Employer contributions count towards the annual allowance for pensions.",
  `This plan is written off ${state.writeOffYears} years after the April when repayments were first due${OLDER_LOANS_END_AT_65.has(state.plan) ? ", or at age 65 for some older loans" : ""}.`,
  "A loan is cancelled if the borrower dies. It may also be cancelled if the borrower claims certain disability benefits.",
];
