import { PAY_DAY_AVERAGE_NOTE, payDayLine as payDayLineText } from "@flump/copy/pay";
import type { PayDayFigures as PayDayFiguresValue } from "@flump/finance-engine";
import type { FC } from "react";
import { payDayBlock, payDayLine, payDayNote } from "./PayDayFigures.styles";

export interface PayDayFiguresProps {
  /** The engine's pay day figures (`selectPayDayFigures`); null for monthly pay shows nothing. */
  figures: PayDayFiguresValue | null;
}

/**
 * In the take-home details, for someone paid every week, 2 weeks or 4 weeks: what one pay day
 * brings, so the page reads in the person's own pay rhythm, and that a month is an average one.
 * Monthly figures stay the page's answer, as the budget counts by the month.
 */
export const PayDayFigures: FC<PayDayFiguresProps> = ({ figures }) => {
  if (!figures) {
    return null;
  }
  return (
    <div className={payDayBlock()} data-testid="pay-day-figures" id="pay-day-figures">
      <p className={payDayLine()}>{payDayLineText(figures)}</p>
      <p className={payDayNote()}>{PAY_DAY_AVERAGE_NOTE}</p>
    </div>
  );
};
