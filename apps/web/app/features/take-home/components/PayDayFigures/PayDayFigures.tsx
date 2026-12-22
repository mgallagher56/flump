import { payDayLine as payDayLineText, payDayNote as payDayNoteText } from "@flump/copy/pay";
import type { PayDayFigures as PayDayFiguresValue } from "@flump/finance-engine";
import type { FC } from "react";
import { payDayBlock, payDayLine, payDayNote } from "./PayDayFigures.styles";

export interface PayDayFiguresProps {
  /** The engine's pay day figures (`selectPayDayFigures`); null for monthly pay shows nothing. */
  figures: PayDayFiguresValue | null;
}

/**
 * In the take-home details, for someone not paid monthly: what one pay day brings, so the page
 * reads in the person's own pay rhythm, and that a month is an average one where it is.
 * Monthly figures stay the page's answer, as the budget counts by the month.
 */
export const PayDayFigures: FC<PayDayFiguresProps> = ({ figures }) => {
  if (!figures) {
    return null;
  }
  const note = payDayNoteText(figures);
  return (
    <div className={payDayBlock()} data-testid="pay-day-figures" id="pay-day-figures">
      <p className={payDayLine()}>{payDayLineText(figures)}</p>
      {note ? <p className={payDayNote()}>{note}</p> : null}
    </div>
  );
};
