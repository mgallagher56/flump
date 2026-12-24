import { barAmounts } from "@flump/copy/barHistory";
import { yearBarNote } from "@flump/copy/yourYear";
import type { YearSummary } from "@flump/finance-engine/net-worth";
import { useMemo } from "react";
import { ValueBars } from "../ValueBars/ValueBars";

const AMOUNTS = barAmounts();

export interface YearBarsProps {
  /** Oldest first, and drawn in that order. */
  years: ReadonlyArray<Pick<YearSummary, "year" | "month" | "netWorth" | "isCurrent">>;
  /** Names the chart for a screen reader ("Net worth by year"). */
  title: string;
  /** The chart's text alternative, read after the title. */
  summary: string;
  testID?: string;
}

/** Net worth in the last month recorded each year, side by side, as web's `YearBars`. */
export function YearBars({ years, title, summary, testID = "year-bars" }: YearBarsProps) {
  const bars = useMemo(
    () =>
      years.map((y) => ({
        id: String(y.year),
        label: String(y.year),
        note: yearBarNote(y),
        value: y.netWorth,
      })),
    [years],
  );
  return (
    <ValueBars amounts={AMOUNTS} bars={bars} summary={summary} testID={testID} title={title} />
  );
}
