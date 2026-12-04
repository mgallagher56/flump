import { class4AnnualMaximumNote } from "../../class4-annual-maximum-note.js";
import { formatWorkingPounds, sumWorkingShowsPence } from "../../figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "../../figure-working.js";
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
  working: FigureWorking;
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
  const regionLabel =
    inputs.options.region === "SCOTLAND"
      ? "Scottish rates"
      : "England, Wales and Northern Ireland rates";
  const baseNotes = [`${taxYear} tax year, ${regionLabel}.`];
  if (result.rentalPropertyTaxCredit > 0) {
    baseNotes.push(
      `Includes a ${formatWorkingPounds(Math.round(result.rentalPropertyTaxCredit))} finance cost tax credit.`,
    );
  }
  // Why Class 4 is lower than the profit's own 6% and 2%: the same sentence as the Tax page, at
  // the rounding the working itself shows.
  const withClass4Note = (showPence: boolean): Array<string> => {
    const class4Note = class4AnnualMaximumNote(result, { showPence });
    return class4Note === null ? baseNotes : [...baseNotes, class4Note];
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
      total: 0,
      notes: withClass4Note(false),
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
    working = {
      kind: "sum",
      figureLabel: "tax due this tax year",
      parts,
      total: result.netAdditionalTaxToPay,
      resultLabel: "estimated to pay",
      notes: withClass4Note(sumWorkingShowsPence(parts, result.netAdditionalTaxToPay)),
    };
  }

  // Scottish taxpayers are worked out on Scottish bands (decision 7), so no region assumption.
  return figureKnown<EstimatedTaxDue>(
    {
      amount,
      taxYear,
      untaxedIncome: Math.round(untaxedIncome * 100) / 100,
      working,
    },
    "derived",
    [],
  );
}
