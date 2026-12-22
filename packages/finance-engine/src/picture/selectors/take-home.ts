import { formatWorkingPounds } from "../../figure-working.js";
import type { FigureWorking, FigureWorkingLine, FigureWorkingPart } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import { normalizeStudentLoanPlan, pickEnginePlan } from "../../profile.js";
import type { UkStudentLoanPlan, UkTaxRegion, UkTaxYear } from "../../types.js";
import type { UkTaxCalculationInput } from "../../types.js";
import {
  getUkTaxYearRules,
  resolveUkTaxYear,
  scottishRatesRefusal,
  studentLoanThresholdNotPublishedNotice,
  studentLoanThresholdRefusal,
  UnsupportedUkTaxYearError,
} from "../../uk-tax-year.js";
import type { UkRefusal, UkTaxYearRules } from "../../uk-tax-year.js";
import { calculateUkTax, toStudentLoanPlanKey } from "../../uk-tax.js";
import { figureKnown, figureRefused, figureUnknown } from "../figure.js";
import type { Figure } from "../figure.js";
import type { FactKey, ProfileFacts } from "../input.js";

export type PayPartKey = "incomeTax" | "nationalInsurance" | "pension" | "studentLoan" | "takeHome";

export interface PayFigures {
  /** Saved salary before tax, a year. */
  salary: number;
  /** Yearly deductions from the saved figures. */
  incomeTax: number;
  nationalInsurance: number;
  pension: number;
  studentLoan: number;
  /**
   * The take-home selector's monthly figure (`TakeHome.monthly`), the one every other surface
   * shows. When given it is shown as it is, never worked out again from a rounded yearly figure,
   * and the rounding difference goes to the largest deduction so the parts still add up to the
   * monthly pay before tax.
   */
  takeHomeMonthly?: number;
}

export type MonthlyPayParts = Record<PayPartKey, number>;

/**
 * Each pay part a month, in whole pounds. The strip and the table both read these, so the figures
 * agree wherever they appear and the parts add up to the monthly pay before tax.
 */
export function monthlyPayParts(f: PayFigures): MonthlyPayParts {
  const incomeTax = Math.round(f.incomeTax / 12);
  const nationalInsurance = Math.round(f.nationalInsurance / 12);
  const pension = Math.round(f.pension / 12);
  const studentLoan = Math.round(f.studentLoan / 12);
  const monthlyPay = Math.round(f.salary / 12);
  const derived = Math.max(0, monthlyPay - incomeTax - nationalInsurance - pension - studentLoan);
  const parts = { incomeTax, nationalInsurance, pension, studentLoan, takeHome: derived };
  if (f.takeHomeMonthly === undefined || !Number.isFinite(f.takeHomeMonthly)) {
    return parts;
  }
  const takeHome = Math.max(0, f.takeHomeMonthly);
  const difference = derived - takeHome;
  const deductions = ["incomeTax", "nationalInsurance", "pension", "studentLoan"] as const;
  const largest = deductions.reduce((a, b) => (parts[b] > parts[a] ? b : a));
  // Only a rounding difference (a pound or two) is moved; anything larger is left as it is.
  if (Math.abs(difference) > 3 || parts[largest] + difference < 0) {
    return { ...parts, takeHome };
  }
  return { ...parts, [largest]: parts[largest] + difference, takeHome };
}

export interface TakeHomeWorkings {
  takeHome: FigureWorking;
  payBeforeTax: FigureWorking;
  secondCard: FigureWorking;
  thirdCard: FigureWorking;
}

const OMITTED_TAKE_HOME_WORKINGS: TakeHomeWorkings = {
  takeHome: OMITTED_FIGURE_WORKING,
  payBeforeTax: OMITTED_FIGURE_WORKING,
  secondCard: OMITTED_FIGURE_WORKING,
  thirdCard: OMITTED_FIGURE_WORKING,
};

/**
 * Take-home pay. `basis` says where it comes from:
 * - "worked-out": from the saved salary, less tax, National Insurance, pension and student loan;
 *   every part is a number;
 * - "typed": the monthly take-home the person typed (onboarding's take-home option, owner
 *   decision 2 option A), used when no salary is saved. It is net pay as given, so the parts that
 *   need pay before tax are null ("Not set"), never worked out backwards.
 */
export type TakeHome =
  | {
      basis: "worked-out";
      monthly: number;
      annual: number;
      incomeTax: number;
      nationalInsurance: number;
      studentLoan: number;
      pension: number;
      taxYear: UkTaxYear;
      region: UkTaxRegion;
      monthlyParts: MonthlyPayParts;
      workings: TakeHomeWorkings;
    }
  | {
      basis: "typed";
      monthly: number;
      annual: number;
      incomeTax: null;
      nationalInsurance: null;
      studentLoan: null;
      pension: null;
      taxYear: null;
      region: null;
    };

/**
 * Saved student loan plans less those with no published threshold for the year (Plan 1 and
 * Plan 4 in 2027/28), and the refusal that says so (null when none is left out). Refused, never
 * carried forward; a published plan beside a refused one is kept.
 */
export function withoutRefusedPlans(
  plans: ReadonlyArray<string>,
  rules: UkTaxYearRules,
): { kept: Array<string>; refusal: UkRefusal | null } {
  let refusal: UkRefusal | null = null;
  const kept = plans.filter((plan) => {
    const key = toStudentLoanPlanKey(normalizeStudentLoanPlan(plan));
    const refused = key ? studentLoanThresholdRefusal(rules, key) : null;
    if (refused) {
      refusal = refused;
    }
    return refused === null;
  });
  return { kept, refusal };
}

/**
 * What a worked-out take-home leaves out because its threshold is not published (a refused
 * student loan plan): the notices to carry into any total the take-home is counted in.
 */
export function takeHomeLeavesOut(takeHome: Figure<TakeHome>): Array<string> {
  if (takeHome.status !== "known" || takeHome.value.taxYear === null) {
    return [];
  }
  const notice = studentLoanThresholdNotPublishedNotice(takeHome.value.taxYear);
  return (takeHome.assumptions ?? []).filter((a) => a === notice);
}

export interface SelectTakeHomeOptions {
  taxYear?: UkTaxYear;
  overrides?: Partial<ProfileFacts>;
}

export const ASSUMED_REGION_NOTE = "Assuming England, Wales and Northern Ireland rates.";
export const ASSUMED_NO_STUDENT_LOAN_NOTE = "Assuming no student loan.";

interface AnnualToMonthly {
  sentence: string;
  roundingNote: string | null;
  /** The same working laid out: the yearly amount, divided by 12, any rounding pound. */
  lines: Array<FigureWorkingLine>;
  result: FigureWorkingLine;
}

function formatAnnualToMonthly(
  label: string,
  annualRaw: number,
  monthlyPart: number,
  opts: { wrapAnnualInParens?: boolean; lineLabel?: string } = {},
): AnnualToMonthly {
  const annualShown = Math.round(annualRaw);
  const directMonthly = Math.round(annualShown / 12);
  const annualPart = opts.wrapAnnualInParens
    ? `(${formatWorkingPounds(annualShown)} a year)`
    : `of ${formatWorkingPounds(annualShown)} a year`;
  const lineLabel = opts.lineLabel ?? label;
  const lines: Array<FigureWorkingLine> = [
    { label: `${lineLabel} a year`, amount: formatWorkingPounds(annualShown) },
    { op: "\u00f7", label: "Months", amount: "12" },
  ];
  const result: FigureWorkingLine = {
    label: `${lineLabel} a month`,
    amount: formatWorkingPounds(monthlyPart),
  };
  if (directMonthly === monthlyPart) {
    return {
      sentence: `${label} ${annualPart} divided by 12 = ${formatWorkingPounds(monthlyPart)} a month.`,
      roundingNote: null,
      lines,
      result,
    };
  }
  const delta = monthlyPart - directMonthly;
  const op = delta > 0 ? "+" : "\u2212";
  lines.push({
    op: delta > 0 ? "+" : "-",
    label: "Rounding",
    amount: formatWorkingPounds(Math.abs(delta)),
  });
  return {
    sentence: `${label} ${annualPart} is ${formatWorkingPounds(directMonthly)} a month ${op} ${formatWorkingPounds(Math.abs(delta))} rounding = ${formatWorkingPounds(monthlyPart)} a month.`,
    roundingNote: "Rounded so the monthly parts add up to pay before tax.",
    lines,
    result,
  };
}

/** A person's saved facts as the tax calculation takes them, before any pay is given. */
export type TakeHomeTaxInputs =
  | { refusal: UkRefusal }
  | {
      refusal: null;
      /** Everything but the pay, which the caller gives as `grossSalary`. */
      input: Omit<UkTaxCalculationInput, "grossSalary"> & { region: UkTaxRegion };
      /** What was assumed or left out, in the engine's words. */
      assumptions: Array<string>;
    };

/**
 * How the saved facts become a tax calculation for a year: the one reading of region, pension
 * method, student loan and employment type, shared by take-home pay and the parental leave plan.
 */
export function takeHomeTaxInputs(
  f: ProfileFacts,
  pensionPercent: number,
  taxYear: UkTaxYear,
): TakeHomeTaxInputs {
  const assumptions: Array<string> = [];
  const region: UkTaxRegion = f.taxRegion === "SCOTLAND" ? "SCOTLAND" : "ENGLAND_NI_WALES";
  if (f.taxRegion === null) {
    assumptions.push(ASSUMED_REGION_NOTE);
  }

  // Refused, never carried forward: no Scottish rates for the year means no take-home figure.
  const rules = getUkTaxYearRules(taxYear);
  const scottish = scottishRatesRefusal(rules, region);
  if (scottish) {
    return { refusal: scottish };
  }

  let studentLoanPlan: UkStudentLoanPlan = "NONE";
  if (f.studentLoanPlans === null) {
    assumptions.push(ASSUMED_NO_STUDENT_LOAN_NOTE);
  } else if (f.studentLoanPlans.length > 0) {
    // A plan with no published threshold for the year is left out before the engine's one plan
    // is picked, so a published plan saved beside it (Plan 2 with Plan 1) is still charged.
    const { kept, refusal } = withoutRefusedPlans(f.studentLoanPlans, rules);
    if (refusal) {
      assumptions.push(refusal.notice);
    }
    if (kept.length > 0) {
      studentLoanPlan = normalizeStudentLoanPlan(pickEnginePlan(kept));
    }
  }

  const selfEmployed = f.employmentType === "self-employed";
  return {
    refusal: null,
    input: {
      pensionContributionPct: pensionPercent,
      isSalarySacrifice: selfEmployed ? false : f.isSalarySacrifice === true,
      // A saved "relief at source" answer wins; salary sacrifice is a payroll arrangement only.
      pensionMethod: selfEmployed
        ? f.pensionMethod === "relief-at-source"
          ? "relief-at-source"
          : undefined
        : (f.pensionMethod ?? undefined),
      // Self-employed: the saved income is profit, so Class 4 National Insurance applies.
      selfEmployed,
      studentLoanPlan,
      region,
      taxYear,
    },
    assumptions,
  };
}

/** Take-home pay: the one selector every signed-in take-home figure uses. */
export function selectTakeHome(
  facts: ProfileFacts,
  opts: SelectTakeHomeOptions = {},
): Figure<TakeHome> {
  const f: ProfileFacts = { ...facts, ...opts.overrides };

  // No salary saved, but a take-home typed as net pay: that is the take-home (decision 2). A
  // saved salary always wins, since tax, pension and student loan are worked out from it. Outside
  // the UK nothing can be worked out from a salary, so the typed figure is the only take-home and
  // a salary saved before a move is left alone.
  const ukRules = f.ukRules !== false;
  const salarySaved = ukRules && f.annualSalary !== null && f.annualSalary > 0;
  const typed = f.monthlyTakeHome;
  if (!salarySaved && typed !== null && typed !== undefined && typed > 0) {
    return figureKnown<TakeHome>(
      {
        basis: "typed",
        monthly: Math.round(typed),
        annual: Math.round(typed * 12),
        incomeTax: null,
        nationalInsurance: null,
        studentLoan: null,
        pension: null,
        taxYear: null,
        region: null,
      },
      "user",
    );
  }

  if (!ukRules) {
    return figureUnknown(["monthlyTakeHome"], "not-set");
  }

  const missing: Array<FactKey> = [];
  if (f.annualSalary === null || !(f.annualSalary > 0)) {
    missing.push("annualSalary");
  }
  if (f.employmentType !== "employed" && f.employmentType !== "self-employed") {
    missing.push("employmentType");
  }
  if (f.pensionPercent === null) {
    missing.push("pensionPercent");
  }
  // Salary sacrifice is a payroll arrangement: only employees are asked about it.
  if (f.employmentType !== "self-employed" && f.isSalarySacrifice === null) {
    missing.push("isSalarySacrifice");
  }
  // A null salary or pension percent is already in `missing`, so the extra tests never differ.
  if (missing.length > 0 || f.annualSalary === null || f.pensionPercent === null) {
    return figureUnknown(missing, "not-set");
  }

  const salary = f.annualSalary;
  const pensionPercent = f.pensionPercent;

  let taxYear: UkTaxYear;
  try {
    taxYear = resolveUkTaxYear(opts.taxYear);
  } catch (error) {
    if (error instanceof UnsupportedUkTaxYearError) {
      return figureUnknown([], "unsupported-year");
    }
    throw error;
  }

  const inputs = takeHomeTaxInputs(f, pensionPercent, taxYear);
  if (inputs.refusal) {
    return figureRefused(inputs.refusal);
  }
  const { assumptions } = inputs;
  const { region } = inputs.input;
  const result = calculateUkTax({ ...inputs.input, grossSalary: salary });

  const nationalInsurance = result.nationalInsuranceGbp;
  const pension = result.employeePensionDeductionGbp;
  const studentLoan = result.studentLoanDeductionGbp;
  const annualRaw = result.netTakeHomePayAnnualGbp;
  const annual = Math.round(annualRaw);
  const parts = monthlyPayParts({
    salary,
    incomeTax: result.incomeTaxGbp,
    nationalInsurance,
    pension,
    studentLoan,
    // The selector's own monthly figure (below), so the hero and every other surface agree.
    takeHomeMonthly: Math.round(annualRaw / 12),
  });

  return figureKnown<TakeHome>(
    {
      basis: "worked-out",
      monthly: Math.round(annualRaw / 12),
      annual,
      incomeTax: result.incomeTaxGbp,
      nationalInsurance,
      studentLoan,
      pension,
      taxYear,
      region,
      monthlyParts: parts,
      workings: FIGURE_WORKINGS_BUILT
        ? takeHomeWorkings({
            f,
            salary,
            pensionPercent,
            taxYear,
            region,
            assumptions,
            result,
            parts,
          })
        : OMITTED_TAKE_HOME_WORKINGS,
    },
    assumptions.length > 0 ? "assumption" : "derived",
    assumptions,
  );
}

interface TakeHomeWorkingsInput {
  f: ProfileFacts;
  salary: number;
  pensionPercent: number;
  taxYear: UkTaxYear;
  region: UkTaxRegion;
  assumptions: ReadonlyArray<string>;
  result: ReturnType<typeof calculateUkTax>;
  parts: MonthlyPayParts;
}

/** The four take-home workings, from the figures `selectTakeHome` has already worked out. */
function takeHomeWorkings({
  f,
  salary,
  pensionPercent,
  taxYear,
  region,
  assumptions,
  result,
  parts,
}: TakeHomeWorkingsInput): TakeHomeWorkings {
  const selfEmployed = f.employmentType === "self-employed";
  const nationalInsurance = result.nationalInsuranceGbp;
  const pension = result.employeePensionDeductionGbp;
  const studentLoan = result.studentLoanDeductionGbp;
  const monthlyGross = Math.round(salary / 12);
  const taxAndNi = parts.incomeTax + parts.nationalInsurance;
  const pensionAndLoan = parts.pension + parts.studentLoan;
  const niKind = selfEmployed ? "Class 4 National Insurance" : "National Insurance";
  const regionText = region === "SCOTLAND" ? "Scottish" : "UK";
  const rateNotes = [`At ${taxYear} ${regionText} rates.`, ...assumptions];

  // F1: where monthlyPayParts moved a rounding pound onto a deduction, every sum that contains
  // that deduction says so, in the same words as that deduction's own formula line.
  const movedNotes = (
    entries: ReadonlyArray<[label: string, annualRaw: number, key: PayPartKey]>,
  ): Array<string> => {
    const notes: Array<string> = [];
    for (const [label, annualRaw, key] of entries) {
      if (parts[key] === Math.round(annualRaw / 12)) {
        continue;
      }
      const moved = formatAnnualToMonthly(label, annualRaw, parts[key]);
      if (moved.roundingNote) {
        notes.push(moved.sentence);
      }
    }
    return notes.length > 0
      ? [...notes, "Rounded so the monthly parts add up to pay before tax."]
      : [];
  };
  const taxAndNiMoved = movedNotes([
    ["Income Tax", result.incomeTaxGbp, "incomeTax"],
    [niKind, nationalInsurance, "nationalInsurance"],
  ]);
  const pensionAndLoanMoved = movedNotes([
    ["Pension", pension, "pension"],
    ["Student loan repayment", studentLoan, "studentLoan"],
  ]);
  const takeHomeMoved = movedNotes([
    ["Income Tax", result.incomeTaxGbp, "incomeTax"],
    [niKind, nationalInsurance, "nationalInsurance"],
    ["Pension", pension, "pension"],
    ["Student loan repayment", studentLoan, "studentLoan"],
  ]);

  const takeHomeParts: Array<FigureWorkingPart> = [
    { labelKey: "gross", label: "pay before tax", sign: "+", amount: monthlyGross },
  ];
  if (pensionAndLoan > 0) {
    takeHomeParts.push({
      labelKey: "taxAndNi",
      label: "tax and National Insurance",
      sign: "-",
      amount: taxAndNi,
    });
    const thirdName =
      parts.pension > 0 && parts.studentLoan > 0
        ? "pension and student loan"
        : parts.pension > 0
          ? "pension"
          : "student loan";
    takeHomeParts.push({
      labelKey: "pensionAndLoan",
      label: thirdName,
      sign: "-",
      amount: pensionAndLoan,
    });
  } else {
    takeHomeParts.push(
      {
        labelKey: "incomeTax",
        label: "Income Tax",
        sign: "-",
        amount: parts.incomeTax,
      },
      {
        labelKey: "nationalInsurance",
        label: niKind,
        sign: "-",
        amount: parts.nationalInsurance,
      },
    );
  }

  let secondCard: FigureWorking;
  if (pensionAndLoan > 0) {
    secondCard = {
      kind: "sum",
      figureLabel: "tax and National Insurance",
      resultName: "tax and National Insurance a month",
      parts: [
        { labelKey: "incomeTax", label: "Income Tax", sign: "+", amount: parts.incomeTax },
        {
          labelKey: "nationalInsurance",
          label: niKind,
          sign: "+",
          amount: parts.nationalInsurance,
        },
      ],
      total: taxAndNi,
      resultLabel: "a month",
      notes: [...rateNotes, ...taxAndNiMoved],
    };
  } else {
    const taxFormula = formatAnnualToMonthly("Income Tax", result.incomeTaxGbp, parts.incomeTax);
    secondCard = {
      kind: "formula",
      figureLabel: "Income Tax",
      sentence: taxFormula.sentence,
      lines: taxFormula.lines,
      result: taxFormula.result,
      total: parts.incomeTax,
      notes: taxFormula.roundingNote ? [...rateNotes, taxFormula.roundingNote] : rateNotes,
    };
  }

  let thirdCard: FigureWorking;
  if (parts.pension > 0 && parts.studentLoan > 0) {
    const combinedNotes =
      f.pensionMethod === "relief-at-source"
        ? [...rateNotes, "Pension deduction is after basic-rate tax relief."]
        : rateNotes;
    thirdCard = {
      kind: "sum",
      figureLabel: "pension and student loan",
      resultName: "pension and student loan a month",
      parts: [
        { labelKey: "pension", label: "pension", sign: "+", amount: parts.pension },
        { labelKey: "studentLoan", label: "student loan", sign: "+", amount: parts.studentLoan },
      ],
      total: pensionAndLoan,
      resultLabel: "a month",
      notes: [...combinedNotes, ...pensionAndLoanMoved],
    };
  } else if (parts.pension > 0) {
    const isReliefAtSource = f.pensionMethod === "relief-at-source";
    const pensionLabel = isReliefAtSource
      ? `Your ${pensionPercent}% pension contribution after basic-rate tax relief`
      : `Your ${pensionPercent}% pension contribution before tax`;
    const pensionFormula = formatAnnualToMonthly(pensionLabel, pension, parts.pension, {
      wrapAnnualInParens: true,
      lineLabel: `Your ${pensionPercent}% pension`,
    });
    const pensionNotes = [
      ...(isReliefAtSource ? ["Basic-rate tax relief is added into your pension separately."] : []),
      ...(pensionFormula.roundingNote ? [pensionFormula.roundingNote] : []),
    ];
    thirdCard = {
      kind: "formula",
      figureLabel: "pension",
      sentence: pensionFormula.sentence,
      lines: pensionFormula.lines,
      result: pensionFormula.result,
      total: parts.pension,
      notes: pensionNotes.length > 0 ? pensionNotes : undefined,
      layoutNotes: [
        isReliefAtSource
          ? "Shown after basic-rate tax relief, which is added into your pension separately."
          : "Taken before tax.",
        ...(pensionFormula.roundingNote ? [pensionFormula.roundingNote] : []),
      ],
    };
  } else if (parts.studentLoan > 0) {
    const loanFormula = formatAnnualToMonthly(
      "Student loan repayment",
      studentLoan,
      parts.studentLoan,
    );
    thirdCard = {
      kind: "formula",
      figureLabel: "student loan",
      sentence: loanFormula.sentence,
      lines: loanFormula.lines,
      result: loanFormula.result,
      total: parts.studentLoan,
      notes: loanFormula.roundingNote
        ? [`At ${taxYear} thresholds.`, loanFormula.roundingNote]
        : [`At ${taxYear} thresholds.`],
    };
  } else {
    const niFormula = formatAnnualToMonthly(niKind, nationalInsurance, parts.nationalInsurance);
    thirdCard = {
      kind: "formula",
      figureLabel: "National Insurance",
      sentence: niFormula.sentence,
      lines: niFormula.lines,
      result: niFormula.result,
      total: parts.nationalInsurance,
      notes: niFormula.roundingNote
        ? [`At ${taxYear} ${regionText} rates.`, niFormula.roundingNote]
        : [`At ${taxYear} ${regionText} rates.`],
    };
  }

  const salaryNeedsPence = Math.round(Math.round(salary) / 12) !== monthlyGross;

  return {
    takeHome: {
      kind: "sum",
      figureLabel: "take-home pay",
      resultName: "take-home pay a month",
      parts: takeHomeParts,
      total: parts.takeHome,
      resultLabel: "take-home pay a month",
      notes: [...rateNotes, ...takeHomeMoved],
    },
    payBeforeTax: {
      kind: "formula",
      figureLabel: "monthly pay before tax",
      sentence: `${formatWorkingPounds(salary, { showPence: salaryNeedsPence })} saved salary before tax divided by 12 = ${formatWorkingPounds(monthlyGross)} a month.`,
      lines: [
        {
          label: "Salary before tax a year",
          amount: formatWorkingPounds(salary, { showPence: salaryNeedsPence }),
        },
        { op: "\u00f7", label: "Months", amount: "12" },
      ],
      result: { label: "Pay before tax a month", amount: formatWorkingPounds(monthlyGross) },
      total: monthlyGross,
      showPence: salaryNeedsPence,
    },
    secondCard,
    thirdCard,
  };
}
