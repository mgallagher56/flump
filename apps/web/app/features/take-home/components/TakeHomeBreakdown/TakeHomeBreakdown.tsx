import {
  type MonthlyPayParts,
  monthlyPayParts,
  type PayFigures,
  type PayPartKey,
} from "@flump/finance-engine";
import { CollapsibleDrawer, Money, Table, TBody, Td, THead, Th, Tr, useTableSort } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { cardBody, drawerBody, takeHomeRow } from "./TakeHomeBreakdown.styles";

export { type MonthlyPayParts, monthlyPayParts, type PayFigures, type PayPartKey };

/** Row names. Each pay part is named once on the page, here. */
export const PAY_PART_LABELS: Record<PayPartKey, string> = {
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  pension: "Pension",
  studentLoan: "Student loan",
  takeHome: "Take-home pay",
};

export interface TakeHomeBreakdownProps extends PayFigures {
  /** Extra content for the quiet "Show details" disclosure, under the table. */
  details?: ReactNode;
}

const TABLE_ORDER: readonly PayPartKey[] = [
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
