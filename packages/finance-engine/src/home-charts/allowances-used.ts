import { selectTaxAllowances } from "../tax-allowances.js";
import type { IncomeAllowanceUse, TaxAllowancesInput } from "../tax-allowances.js";
import type { UkTaxYear } from "../types.js";
import { emptyChart } from "./types.js";
import type { HomeChartEmpty, HomeChartResult } from "./types.js";

export type AllowanceKey = "isa" | "savingsInterest" | "dividends";

interface AllowanceUsed {
  key: AllowanceKey;
  used: number;
  allowance: number;
}

export interface AllowancesFigures extends HomeChartResult<"allowances"> {
  taxYear: UkTaxYear;
  /** Only those the saved figures can answer: an unknown one is never shown as £0. */
  allowances: Array<AllowanceUsed>;
}

const known = (key: AllowanceKey, use: IncomeAllowanceUse): Array<AllowanceUsed> =>
  use.status === "known" && use.allowance > 0
    ? [{ key, used: use.used, allowance: use.allowance }]
    : [];

/** The tax allowances used so far this tax year, as the Savings page works them out. */
export function selectAllowancesUsed(
  input: TaxAllowancesInput,
): AllowancesFigures | HomeChartEmpty {
  const { taxYear, isa, savingsInterest, dividends } = selectTaxAllowances(input);
  const allowances = [
    ...(isa.used === null
      ? []
      : [{ key: "isa" as const, used: isa.used, allowance: isa.allowance }]),
    ...known("savingsInterest", savingsInterest),
    ...known("dividends", dividends),
  ];
  return allowances.length > 0
    ? { kind: "allowances", parts: [], taxYear, allowances }
    : emptyChart("allowances");
}
