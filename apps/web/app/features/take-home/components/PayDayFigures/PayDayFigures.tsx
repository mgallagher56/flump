import type { PayDayFigures as PayDayFiguresValue } from "@flump/finance-engine";
import type { FC } from "react";
import { PER_PAY_DAY } from "~/features/settings/profileOptions";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { payDayBlock, payDayLine, payDayNote } from "./PayDayFigures.styles";

/** Weekly or 2-weekly pay lands 4 or 5 times in a month, so a month's figure is an average. */
export const PAY_DAY_AVERAGE_NOTE =
  "Some months have an extra pay day, so the monthly figures are for an average month.";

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
  const { formatCurrency } = useFormatCurrency();
  if (!figures) {
    return null;
  }
  const per = PER_PAY_DAY[figures.frequency];
  return (
    <div className={payDayBlock()} data-testid="pay-day-figures" id="pay-day-figures">
      <p className={payDayLine()}>
        {`Each pay day: about ${formatCurrency(figures.takeHome)} take-home ${per}.`}
      </p>
      <p className={payDayNote()}>{PAY_DAY_AVERAGE_NOTE}</p>
    </div>
  );
};
