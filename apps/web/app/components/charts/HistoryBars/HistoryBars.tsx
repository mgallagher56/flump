import {
  barAmounts,
  INCOME_BY_YEAR,
  monthBarLabel,
  monthBarName,
  monthBarsSummary,
  PAID_EACH_MONTH,
  taxYearBarName,
  taxYearBarNote,
  taxYearBarsSummary,
} from "@flump/copy/barHistory";
import type { HistoryBar } from "@flump/finance-engine/bar-history";
import { ChartFigure, Table, TBody, Td, Th, THead, useTableSort } from "@repo/ui";
import type { FC } from "react";
import { ValueBars } from "~/features/charts/components/ValueBars/ValueBars";
import type { ValueBar } from "~/features/charts/components/ValueBars/ValueBars";
import { ChartDataRow } from "../ChartDataRow/ChartDataRow";
import { barsFrame, historyBars } from "./HistoryBars.styles";

export interface HistoryBarsProps {
  /** Oldest first, from `selectMonthBars` or `selectTaxYearBars`. */
  bars: ReadonlyArray<HistoryBar>;
  of: "invoices" | "businessPayments" | "taxYears";
  /** The amounts' currency; the person's own when left out. */
  currency?: string;
  headingLevel?: "h2" | "h3";
  id: string;
}

const TAX_YEAR_LENGTH = "2026/27".length;

interface Kind {
  words: { title: string; dataName: string; amount: string; period: string };
  digits: 0 | 2;
  /** The longest bar name, where it can be longer than an amount. */
  nameLength?: number;
  summary: (bars: ReadonlyArray<HistoryBar>, exact: (value: number) => string) => string;
  /** What the amounts count, under the chart. */
  note?: string;
  bar: (b: HistoryBar) => ValueBar;
}

const MONTHS: Kind = {
  words: { ...PAID_EACH_MONTH, period: PAID_EACH_MONTH.month },
  digits: 2,
  summary: monthBarsSummary,
  bar: (b: HistoryBar): ValueBar => ({
    id: b.id,
    label: monthBarLabel(b),
    note: b.isCurrent ? PAID_EACH_MONTH.soFar : undefined,
    name: monthBarName(b),
    value: b.value,
  }),
};

/** The words and amounts for each kind of record. */
const KINDS: Record<HistoryBarsProps["of"], Kind> = {
  invoices: { ...MONTHS, note: PAID_EACH_MONTH.invoicesNote },
  businessPayments: { ...MONTHS, note: PAID_EACH_MONTH.businessNote },
  taxYears: {
    words: { ...INCOME_BY_YEAR, period: INCOME_BY_YEAR.year },
    digits: 0,
    nameLength: TAX_YEAR_LENGTH,
    summary: taxYearBarsSummary,
    bar: (b: HistoryBar): ValueBar => ({
      id: b.id,
      label: b.id,
      note: taxYearBarNote(b),
      name: taxYearBarName(b),
      value: b.value,
    }),
  },
};

/** At most six names under a chart (UX C7). */
const MAX_NAMED = 6;

interface HistoryTableProps {
  caption: string;
  period: string;
  amount: string;
  rows: ReadonlyArray<ValueBar>;
  exact: (value: number) => string;
}

const HistoryTable: FC<HistoryTableProps> = ({ caption, period, amount, rows, exact }) => {
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      period: { value: (b) => b.id },
      amount: { value: (b) => b.value, firstDirection: "desc" },
    },
  });
  return (
    <Table caption={caption}>
      <THead>
        <tr>
          <Th {...getSortProps("period")}>{period}</Th>
          <Th numeric {...getSortProps("amount")}>
            {amount}
          </Th>
        </tr>
      </THead>
      <TBody>
        {sortedRows.map((b) => (
          <tr key={b.id}>
            <Th scope="row">{b.name}</Th>
            <Td numeric>{b.value === null ? INCOME_BY_YEAR.noFigureInTable : exact(b.value)}</Td>
          </tr>
        ))}
      </TBody>
    </Table>
  );
};

/** A page's own history as bars from zero, with every amount under "Show data". */
export const HistoryBars: FC<HistoryBarsProps> = ({
  bars,
  of,
  currency,
  headingLevel = "h3",
  id,
}) => {
  const { words, digits, nameLength, summary, bar, note } = KINDS[of];
  const amounts = barAmounts({ currency, name: nameLength, fractionDigits: digits });
  const drawn = bars.map(bar);
  return (
    <div className={historyBars()}>
      <ChartFigure
        headingLevel={headingLevel}
        summary={summary(bars, amounts.exact)}
        title={words.title}
      >
        <div className={barsFrame()}>
          <ValueBars
            amounts={amounts}
            bars={drawn}
            exact={amounts.exact}
            id={id}
            maxNamed={MAX_NAMED}
            seriesName={words.amount}
          />
        </div>
      </ChartFigure>
      <ChartDataRow
        table={
          <HistoryTable
            amount={words.amount}
            caption={words.title}
            exact={amounts.exact}
            period={words.period}
            rows={drawn}
          />
        }
        note={note}
        tableName={words.dataName}
      />
    </div>
  );
};
