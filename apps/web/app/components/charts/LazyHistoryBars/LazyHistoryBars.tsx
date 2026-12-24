import { Card, Skeleton } from "@repo/ui";
import { lazy, Suspense } from "react";
import type { FC } from "react";
import type { HistoryBarsProps } from "../HistoryBars/HistoryBars";
import { historyBarsPlaceholder } from "../HistoryBars/HistoryBars.styles";

/* The chart library loads after the page, inside the page's weight budget (W1 G11). If its file
   can't be fetched, the page goes without the chart. */
const Chart = lazy(async () => {
  try {
    const module = await import("../HistoryBars/HistoryBars");
    return { default: module.HistoryBars };
  } catch {
    return { default: () => null };
  }
});

export interface LazyHistoryBarsProps extends HistoryBarsProps {
  /** In a card of its own, on a page where nothing round it is one. */
  card?: boolean;
}

/** `HistoryBars` for a page: nothing while there is no history to draw. */
export const LazyHistoryBars: FC<LazyHistoryBarsProps> = ({ card = false, ...props }) => {
  if (props.bars.length === 0) {
    return null;
  }
  const chart = (
    <Suspense fallback={<Skeleton className={historyBarsPlaceholder()} shape="block" />}>
      <Chart {...props} />
    </Suspense>
  );
  return card ? (
    <Card grain="standard" padding="lg">
      {chart}
    </Card>
  ) : (
    chart
  );
};
