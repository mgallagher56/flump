import type { PayDayFigures as PayDayFiguresValue } from "@flump/finance-engine";
import type { FC } from "react";
import { PER_PAY_DAY } from "~/features/settings/profileOptions";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { payDayLine } from "./PayDayFigures.styles";

export interface PayDayFiguresProps {
  /** The engine's pay day figures (`selectPayDayFigures`); null for monthly pay shows nothing. */
  figures: PayDayFiguresValue | null;
}

/**
 * One line under the monthly take-home for someone paid every week, 2 weeks or 4 weeks: what one
 * pay day brings, so the page reads in the person's own pay rhythm. Monthly figures stay the
 * page's answer, as the budget counts by the month.
 */
export const PayDayFigures: FC<PayDayFiguresProps> = ({ figures }) => {
  const { formatCurrency } = useFormatCurrency();
  if (!figures) {
    return null;
  }
  const per = PER_PAY_DAY[figures.frequency];
  const beforeTax =
    figures.payBeforeTax === null
      ? ""
      : `, from ${formatCurrency(figures.payBeforeTax)} before tax`;
  return (
    <p className={payDayLine()} data-testid="pay-day-figures" id="pay-day-figures">
      {`Each pay day: about ${formatCurrency(figures.takeHome)} take-home ${per}${beforeTax}.`}
    </p>
  );
};
