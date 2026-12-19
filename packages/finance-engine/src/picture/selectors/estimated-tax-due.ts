import {
  class4AnnualMaximumNote,
  class4AnnualMaximumShortNote,
  class4AnnualMaximumWorking,
} from "../../class4-annual-maximum-note.js";
import { formatWorkingPounds, sumWorkingShowsPence } from "../../figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import { incomeOutsidePaye } from "../../tax-calculator.js";
import type { RentalShareAccount, TaxRecord } from "../../tax-calculator.js";
import { calculateEstimatedTax, estimateInputsFor } from "../../tax-estimate-inputs.js";
import type { UkTaxYear } from "../../types.js";
import { resolveUkTaxYear, UnsupportedUkTaxYearError } from "../../uk-tax-year.js";
import { figureKnown, figureRefused, figureUnknown } from "../figure.js";
import type { Figure } from "../figure.js";
import type { ProfileFacts } from "../input.js";

export interface EstimatedTaxDue {
  /**
   * Self assessment estimate in whole pounds: income tax and Class 4 National Insurance on
   * income not taxed at source, on top of the tax PAYE already takes from the salary.
   */
  amount: number;
  taxYear: UkTaxYear;
  /** Income outside PAYE for the year (rental, self-employed, taxable savings, dividends). */
  untaxedIncome: number;
  /**
   * The parts the estimate is made of, in whole pounds: total Income Tax, Class 4 National
   * Insurance, and the tax already taken through PAYE. Set whether or not anything is left to pay.
   * All 0 in a bundle that omits workings (FIGURE_WORKINGS_BUILT), where nothing reads them.
   */
  parts: { incomeTax: number; class4Ni: number; paidThroughPaye: number };
  working: FigureWorking;
}

/** Stands in for the parts in a bundle that omits workings (the marketing site). Never read there. */
const OMITTED_TAX_PARTS: EstimatedTaxDue["parts"] = {
  incomeTax: 0,
  class4Ni: 0,
  paidThroughPaye: 0,
};

type SumWorking = Extract<FigureWorking, { kind: "sum" }>;

/** Working 26's notes, and whether its sum is written in pence to match them. */
interface Class4Notes {
  notes: Array<string>;
  showPence: boolean;
}

export interface SelectEstimatedTaxDueOptions {
  taxYear?: UkTaxYear;
  /** The accounts, for the share of each rental property and buy-to-let mortgage (decision 6). */
  accounts?: ReadonlyArray<RentalShareAccount>;
}

/**
 * Estimated tax due for the current tax year (C-11): what calculateUKTax encodes as
 * `netAdditionalTaxToPay`, the tax on income outside PAYE. Tax on the salary is assumed to be
 * deducted through PAYE, so a PAYE-only user has nothing to estimate (unknown, not £0).
 *
 * - Unknown (`untaxedIncomeRecords`) when no income record outside PAYE is active in the year.
 * - Unknown (`annualSalary`) for an employee with no saved salary and no logged salary record:
 *   the salary decides the band the other income falls in.
 * - Known £0 when there is such income but no tax on it (below the allowance, or a loss).
 * - A self-employed user's profile salary is their trading income, not PAYE pay, so it is not
 *   passed as a salary; their self-employed records carry that income.
 * - Unknown (`selfEmploymentRecords`) for a self-employed user with no self-employed income
 *   record in the year, unless their saved income is 0: the profile figure may be turnover
 *   rather than profit, and the trading income decides the band the other income falls in.
 */
export function selectEstimatedTaxDue(
  facts: ProfileFacts,
  records: ReadonlyArray<TaxRecord> | null | undefined,
  opts: SelectEstimatedTaxDueOptions = {},
): Figure<EstimatedTaxDue> {
  let taxYear: UkTaxYear;
  try {
    taxYear = resolveUkTaxYear(opts.taxYear);
  } catch (error) {
    if (error instanceof UnsupportedUkTaxYearError) {
      return figureUnknown([], "unsupported-year");
    }
    throw error;
  }

  // The one rule every Self Assessment surface uses (estimateInputsFor).
  const inputs = estimateInputsFor({ ...facts, accounts: opts.accounts ?? [] }, records, taxYear);
  if (inputs.status === "refused") {
    return figureRefused(inputs.refusal);
  }
  if (inputs.status !== "known") {
    return figureUnknown(inputs.missing, "not-set");
  }
  const result = calculateEstimatedTax(inputs);
  const untaxedIncome = incomeOutsidePaye(result).income;
  const amount = Math.round(result.netAdditionalTaxToPay);

  // Scottish taxpayers are worked out on Scottish bands (decision 7), so no region assumption.
  return figureKnown<EstimatedTaxDue>(
    {
      amount,
      taxYear,
      untaxedIncome: Math.round(untaxedIncome * 100) / 100,
      // Only the in-app AI questions read the parts (ask/figure-pack.ts), and only where workings
      // are built, so the marketing build leaves them out with the workings.
      parts: FIGURE_WORKINGS_BUILT
        ? {
            incomeTax: Math.round(result.totalIncomeTaxDue),
            class4Ni: Math.round(result.totalNIDue),
            paidThroughPaye: Math.round(result.payeTaxDue),
          }
        : OMITTED_TAX_PARTS,
      working: FIGURE_WORKINGS_BUILT
        ? estimatedTaxDueWorking(result, taxYear, inputs.options.region, untaxedIncome)
        : OMITTED_FIGURE_WORKING,
    },
    "derived",
    [],
  );
}

/** The tax due working, from the estimate `selectEstimatedTaxDue` has worked out. */
function estimatedTaxDueWorking(
  result: ReturnType<typeof calculateEstimatedTax>,
  taxYear: UkTaxYear,
  region: string | undefined,
  untaxedIncome: number,
): FigureWorking {
  const regionLabel =
    region === "SCOTLAND" ? "Scottish rates" : "England, Wales and Northern Ireland rates";
  const baseNotes = [`${taxYear} tax year, ${regionLabel}.`];
  if (result.rentalPropertyTaxCredit > 0) {
    baseNotes.push(
      `Includes a ${formatWorkingPounds(Math.round(result.rentalPropertyTaxCredit))} finance cost tax credit.`,
    );
  }
  // Why Class 4 is lower than the profit's own 6% and 2%: the same sentence as the Tax page, at
  // the rounding the working itself shows. When that sentence is there, how the maximum is
  // reached follows it. That working is in pence, so the sentence and the sum move to pence with
  // it: one value is never shown at two roundings.
  const class4Working = class4AnnualMaximumWorking(result);
  const withClass4Note = (showPence: boolean): Class4Notes => {
    const class4Note = class4AnnualMaximumNote(result, { showPence });
    if (class4Note === null) {
      return { notes: baseNotes, showPence };
    }
    if (class4Working === null) {
      return { notes: [...baseNotes, class4Note], showPence };
    }
    const penceNote = class4AnnualMaximumNote(result, { showPence: true }) ?? class4Note;
    return { notes: [...baseNotes, penceNote, class4Working], showPence: true };
  };

  // The panel's notes: the rates, any finance cost credit, and the Class 4 maximum in one line.
  // How the maximum is reached stays in `notes` (the Tax page's full working), not the panel.
  const shortNotes = (showPence: boolean): Array<string> => {
    const rates = `Estimated at ${taxYear} rates for ${region === "SCOTLAND" ? "Scotland" : "England, Wales and Northern Ireland"}.`;
    const credit =
      result.rentalPropertyTaxCredit > 0
        ? [
            `Includes a ${formatWorkingPounds(Math.round(result.rentalPropertyTaxCredit))} finance cost tax credit.`,
          ]
        : [];
    const class4 = class4AnnualMaximumShortNote(result, { showPence });
    return [rates, ...credit, ...(class4 === null ? [] : [class4])];
  };

  let working: FigureWorking;
  if (result.netAdditionalTaxToPay <= 0) {
    const coveredLabel =
      result.totalNIDue > 0 ? "Total tax and National Insurance" : "Total Income Tax";
    working = {
      kind: "formula",
      figureLabel: "tax due this tax year",
      sentence:
        result.payeTaxDue > 0
          ? `${coveredLabel} of ${formatWorkingPounds(Math.round(result.totalTaxDue))} is covered by ${formatWorkingPounds(Math.round(result.payeTaxDue))} taken through PAYE, leaving £0 extra to pay.`
          : `Income outside PAYE of ${formatWorkingPounds(Math.round(untaxedIncome))} falls within allowances, leaving £0 to pay.`,
      // No subtraction is written: PAYE can be more than the tax, and the figure stops at £0.
      lines:
        result.payeTaxDue > 0
          ? [
              {
                label: result.totalNIDue > 0 ? "Tax and National Insurance" : "Income Tax",
                amount: formatWorkingPounds(Math.round(result.totalTaxDue)),
              },
              {
                label: "Taken through PAYE",
                amount: formatWorkingPounds(Math.round(result.payeTaxDue)),
              },
            ]
          : [
              {
                label: "Income outside PAYE",
                amount: formatWorkingPounds(Math.round(untaxedIncome)),
              },
            ],
      result: { label: "Estimated to pay", amount: "£0" },
      total: 0,
      notes: withClass4Note(false).notes,
      layoutNotes: [
        result.payeTaxDue > 0
          ? "PAYE covers it, so there is nothing extra to pay."
          : "It falls within your allowances.",
        ...shortNotes(false),
      ],
    };
  } else {
    const parts: Array<FigureWorkingPart> = [
      {
        labelKey: "incomeTax",
        label: "total Income Tax",
        sign: "+",
        amount: result.totalIncomeTaxDue,
      },
    ];
    if (result.totalNIDue > 0) {
      parts.push({
        labelKey: "class4Ni",
        label: "Class 4 National Insurance",
        sign: "+",
        amount: result.totalNIDue,
      });
    }
    if (result.payeTaxDue > 0) {
      parts.push({
        labelKey: "paye",
        label: "tax already taken through PAYE",
        sign: "-",
        amount: result.payeTaxDue,
      });
    }
    const class4 = withClass4Note(sumWorkingShowsPence(parts, result.netAdditionalTaxToPay));
    const sum: SumWorking = {
      kind: "sum",
      figureLabel: "tax due this tax year",
      resultName: "estimated to pay",
      parts,
      total: result.netAdditionalTaxToPay,
      resultLabel: "estimated to pay",
      notes: class4.notes,
      layoutNotes: shortNotes(class4.showPence),
    };
    if (class4.showPence) {
      sum.showPence = true;
    }
    working = sum;
  }

  return working;
}
