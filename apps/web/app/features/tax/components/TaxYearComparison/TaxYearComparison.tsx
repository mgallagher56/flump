import {
  YEAR_BY_YEAR,
  YEAR_BY_YEAR_GROUPS,
  yearByYearCell,
  yearByYearGroups,
  yearByYearNotes,
} from "@flump/copy/taxYearTools";
import type { YearByYearCell } from "@flump/copy/taxYearTools";
import type { TaxCalculationResult } from "@flump/finance-engine";
import {
  Card,
  Money,
  Table,
  TableFilterSelect,
  TableToolbar,
  TBody,
  Td,
  THead,
  Th,
  useTableFilter,
} from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { Fragment, useMemo } from "react";
import type { FC, ReactNode } from "react";
import { NotSet } from "~/features/feedback/components/NotSet/NotSet";
import {
  groupRow,
  indent,
  intro,
  root,
  selectedCol,
  title,
  totalRow,
} from "./TaxYearComparison.styles";

/** A figure, or in words why there is none. The salary prompt links to where it is saved. */
const cellContent = (cell: YearByYearCell): ReactNode => {
  switch (cell.kind) {
    case "amount":
      return <Money fractionDigits={0} size="sm" value={cell.value} />;
    case "salaryNotSet":
      return <NotSet href="/app/profile#settings-age-and-pay" subject="salary" />;
    case "notSet":
      return YEAR_BY_YEAR.notSet;
    case "notAvailable":
      return YEAR_BY_YEAR.notAvailable;
  }
};

export interface TaxYearComparisonProps {
  years: Array<string>;
  selectedYear: string;
  results: Record<string, TaxCalculationResult>;
  /** False when no salary is saved, so the salary line shows the "add your salary" prompt. */
  salaryKnown?: boolean;
  /**
   * Years with no estimate because the year's rates for this person are not published (Scottish
   * 2027/28), each with its notice. Their cells say "Not available", never £0 or "Not set".
   */
  refusedYears?: Record<string, string>;
}

const SECTION_OPTIONS = YEAR_BY_YEAR_GROUPS.map((g) => ({ value: g.heading, label: g.heading }));

/**
 * "Year by year" tab: the main lines of the calculation side by side for every tax year. A filter
 * narrows it to one section. The rows do not sort: each total follows the lines it adds up, and
 * the columns are already the tax years in order.
 */
export const TaxYearComparison: FC<TaxYearComparisonProps> = ({
  years,
  selectedYear,
  results,
  salaryKnown = true,
  refusedYears = {},
}) => {
  // One line for the refused years, under the table (the notices are the same sentence per year).
  const refusalNotes = yearByYearNotes(years, refusedYears);
  const col = (year: string) => (year === selectedYear ? selectedCol() : undefined);
  const {
    filteredRows: groups,
    filterValues,
    setFilter,
  } = useTableFilter({
    rows: useMemo(() => yearByYearGroups(results), [results]),
    filters: { section: (g) => g.heading },
  });
  return (
    <Card grain="standard" padding="lg">
      <div className={root()}>
        <div>
          <h3 className={title()}>{YEAR_BY_YEAR.title}</h3>
          <p className={intro()}>{YEAR_BY_YEAR.description}</p>
        </div>
        <TableToolbar>
          <TableFilterSelect
            allLabel={YEAR_BY_YEAR.allSections}
            label={YEAR_BY_YEAR.section}
            options={SECTION_OPTIONS}
            value={filterValues.section}
            onChange={(v) => setFilter("section", v)}
          />
        </TableToolbar>
        <Table caption={YEAR_BY_YEAR.caption}>
          <THead>
            <tr>
              <Th>{YEAR_BY_YEAR.line}</Th>
              {years.map((year) => (
                <Th key={year} numeric className={col(year)}>
                  {year}
                </Th>
              ))}
            </tr>
          </THead>
          <TBody>
            {groups.map((group) => (
              <Fragment key={group.heading}>
                <tr className={groupRow()}>
                  <Th scope="colgroup" colSpan={years.length + 1}>
                    {group.heading}
                  </Th>
                </tr>
                {group.lines.map((line) => (
                  <tr key={line.label} className={line.total ? totalRow() : undefined}>
                    <Th scope="row" className={indent()}>
                      {line.label}
                    </Th>
                    {years.map((year) => (
                      <Td key={year} numeric className={cx(col(year))}>
                        {cellContent(
                          yearByYearCell(line, {
                            result: results[year],
                            refused: refusedYears[year] !== undefined,
                            salaryKnown,
                          }),
                        )}
                      </Td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </TBody>
        </Table>
        {refusalNotes.map((note) => (
          <p key={note} className={intro()} data-testid="tax-year-comparison-refusal">
            {note}
          </p>
        ))}
      </div>
    </Card>
  );
};
