import { barAmounts } from "@flump/copy/barHistory";
import { YOUR_YEAR, yearBarNote, yearName } from "@flump/copy/yourYear";
import type { YearSummary } from "@flump/finance-engine";
import type { FC } from "react";
import { ValueBars } from "~/features/charts/components/ValueBars/ValueBars";
import { yearBarsFrame } from "./YearBars.styles";

/** The most years with a name each (UX C7), where their amounts fit. */
const MAX_NAMED_YEARS = 6;
const AMOUNTS = barAmounts();

export interface YearBarsProps {
  /** Oldest first, and drawn in that order. */
  years: ReadonlyArray<YearSummary>;
}

/** Net worth in the last month recorded each year, side by side. */
export const YearBars: FC<YearBarsProps> = ({ years }) => (
  <div className={yearBarsFrame()}>
    <ValueBars
      amounts={AMOUNTS}
      bars={years.map((y) => ({
        id: String(y.year),
        label: String(y.year),
        note: yearBarNote(y),
        name: yearName(y),
        value: y.netWorth,
      }))}
      id="your-year-bars"
      maxNamed={MAX_NAMED_YEARS}
      seriesName={YOUR_YEAR.netWorth}
    />
  </div>
);
