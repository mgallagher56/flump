import { CollapsibleDrawer, Money, Table, TBody, Td, THead, Th, Tr, useTableSort } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { cardBody, drawerBody, takeHomeRow } from "./TakeHomeBreakdown.styles";

export type PayPartKey = "incomeTax" | "nationalInsurance" | "pension" | "studentLoan" | "takeHome";

/** Row names. Each pay part is named once on the page, here. */
export const PAY_PART_LABELS: Record<PayPartKey, string> = {
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  pension: "Pension",
  studentLoan: "Student loan",
  takeHome: "Take-home pay",
};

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
export const monthlyPayParts = (f: PayFigures): MonthlyPayParts => {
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
};

export interface TakeHomeBreakdownProps extends PayFigures {
  /** Extra content for the quiet "Show details" disclosure, under the table. */
  details?: ReactNode;
}

const TABLE_ORDER: ReadonlyArray<PayPartKey> = [
  "incomeTax",
  "nationalInsurance",
  "pension",
  "studentLoan",
  "takeHome",
];

/**
 * Every part of the pay, a month, behind one quiet "Show details" disclosure under the KPI strip.
 * The strip already splits the monthly pay, so nothing here is shown until it is opened.
 */
export const TakeHomeBreakdown: FC<TakeHomeBreakdownProps> = ({ details, ...figures }) => {
  const parts = monthlyPayParts(figures);
  const rows = TABLE_ORDER.filter((k) => k === "takeHome" || parts[k] > 0);
  // Sorting only: five rows at most, in the order pay is taken, so no filter.
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      part: { value: (k) => PAY_PART_LABELS[k] },
      amount: { value: (k) => parts[k], firstDirection: "desc" },
    },
  });

  return (
    <section
      aria-label="Where your pay goes"
      className={cardBody()}
      data-testid="take-home-breakdown"
      id="take-home-breakdown"
    >
      <CollapsibleDrawer title="Show details" variant="quiet">
        <div className={drawerBody()}>
          <Table caption="Where your pay goes each month">
            <THead>
              <Tr>
                <Th scope="col" text {...getSortProps("part")}>
                  Part
                </Th>
                <Th numeric scope="col" {...getSortProps("amount")}>
                  A month
                </Th>
              </Tr>
            </THead>
            <TBody>
              {sortedRows.map((key) => (
                <Tr key={key} className={key === "takeHome" ? takeHomeRow() : undefined}>
                  <Th scope="row">{PAY_PART_LABELS[key]}</Th>
                  <Td label="A month" numeric>
                    <Money size="sm" value={parts[key]} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          {details}
        </div>
      </CollapsibleDrawer>
    </section>
  );
};

export default TakeHomeBreakdown;
