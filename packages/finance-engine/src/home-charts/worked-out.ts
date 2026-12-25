import type { InvoicingKpiInvoiceInput } from "../invoicing/index.js";
import { profileFactsFromProfile } from "../picture/input.js";
import { yearPlanFactsFromRows } from "../year-plan-facts.js";
import { selectAllowancesUsed } from "./allowances-used.js";
import type { AllowancesFigures } from "./allowances-used.js";
import { selectBillMonths } from "./bill-months.js";
import type { BillMonthsFigures } from "./bill-months.js";
import { readChartRows } from "./data.js";
import type { HomeChartRows } from "./data.js";
import { selectDebtPath } from "./debt-path.js";
import type { DebtPathFigures } from "./debt-path.js";
import { selectHomePath } from "./home-path.js";
import type { HomePathFigures } from "./home-path.js";
import { selectInvoiceMonths } from "./invoice-months.js";
import type { InvoiceMonthsFigures } from "./invoice-months.js";
import { selectPaySplit } from "./pay-split.js";
import type { PaySplitFigures } from "./pay-split.js";
import { savedRetirementPlan, selectPensionPath, selectRetirementIncome } from "./retirement.js";
import type { PensionPathFigures, RetirementIncomeFigures, SavedRetirement } from "./retirement.js";
import { emptyChart } from "./types.js";
import type { HomeChartEmpty, HomeChartSavedData } from "./types.js";

/** The charts worked out where the saved rows are, by the engine's larger calculators. */
export interface WorkedOutCharts {
  paySplit: PaySplitFigures;
  billMonths: BillMonthsFigures;
  debtPath: DebtPathFigures;
  retirementIncome: RetirementIncomeFigures;
  pensionPath: PensionPathFigures;
  homePath: HomePathFigures;
  allowances: AllowancesFigures;
  invoiceMonths: InvoiceMonthsFigures;
}

export interface HomeChartData extends HomeChartSavedData {
  /**
   * Charts whose sums need the retirement, tax or debt calculators, ready to draw. They are worked
   * out with the rows (on the server for web), so a browser never loads those calculators. Null
   * where only the simpler charts were asked for.
   */
  workedOut:
    | {
        [Kind in keyof WorkedOutCharts]: WorkedOutCharts[Kind] | HomeChartEmpty;
      }
    | null;
}

/** Every row a chart on Home can need. A part that could not be read is null. */
export interface EveryHomeChartRow extends HomeChartRows {
  retirement: SavedRetirement | null;
  invoices: ReadonlyArray<InvoicingKpiInvoiceInput> | null;
  /** Charts whose area is closed to the person or turned off by them (`closedHomeCharts`). */
  closed: ReadonlyArray<string>;
}

/** The figures of every chart on Home. */
export function homeChartDataInFull(rows: EveryHomeChartRow): HomeChartData {
  const { data, picture } = readChartRows(rows);
  const thisMonth = data.today.slice(0, 7);
  const accounts = [...(rows.accounts ?? [])];
  const details = [...(rows.accountDetails ?? [])];
  const { retirement, invoices, closed } = rows;
  const ifOpen = <Figures>(
    chart: keyof WorkedOutCharts,
    select: () => Figures | HomeChartEmpty,
  ): Figures | HomeChartEmpty => (closed.includes(chart) ? emptyChart("closed") : select());
  const needsPlan = !closed.includes("retirementIncome") || !closed.includes("pensionPath");
  const plan = retirement && needsPlan ? savedRetirementPlan(rows, retirement) : null;
  return {
    ...data,
    workedOut: {
      paySplit: ifOpen("paySplit", () => selectPaySplit(picture)),
      billMonths: ifOpen("billMonths", () =>
        selectBillMonths(
          yearPlanFactsFromRows({
            accounts,
            details,
            budgetEntries: [...(rows.budgetEntries ?? [])],
            profile: rows.profile,
            today: rows.now,
          }),
        ),
      ),
      debtPath: ifOpen("debtPath", () => selectDebtPath(accounts, details, thisMonth)),
      retirementIncome: ifOpen("retirementIncome", () =>
        retirement ? selectRetirementIncome(plan) : emptyChart("notRead"),
      ),
      pensionPath: ifOpen("pensionPath", () =>
        retirement ? selectPensionPath(plan) : emptyChart("notRead"),
      ),
      homePath: ifOpen("homePath", () =>
        selectHomePath({ accounts, details, profile: rows.profile, today: rows.now }, thisMonth),
      ),
      allowances: ifOpen("allowances", () =>
        selectAllowancesUsed({
          accounts,
          closedAccounts: [...(rows.closedAccounts ?? [])],
          facts: profileFactsFromProfile(rows.profile),
          records: rows.taxRecords ?? null,
          today: rows.now,
        }),
      ),
      invoiceMonths: ifOpen("invoiceMonths", () =>
        invoices ? selectInvoiceMonths(invoices, thisMonth) : emptyChart("notRead"),
      ),
    },
  };
}

/** The figures of the charts drawn straight from the saved rows, for a page that needs only those. */
export const homeChartData = (rows: HomeChartRows): HomeChartData => ({
  ...readChartRows(rows).data,
  workedOut: null,
});
