import { fixedRateEndSentence } from "@flump/finance-engine";
import type { RefinanceWarning } from "@flump/finance-engine";
import { Button } from "@repo/ui";
import type { FC } from "react";
import { alertLine, alertText } from "./MortgageAlerts.styles";

export interface MortgageAlertsProps {
  /** The stored fix-end fact, shown within six months of the end and once it has ended. */
  refinanceWarning: RefinanceWarning | null;
  /** Opens the rate change tool in "Model a change to your mortgage". */
  onModelRateChange: () => void;
}

/**
 * One quiet, factual line about the stored fixed rate end date (E16 PR 6): no status colour, no
 * warning icon and no alarm wording. Renders nothing when no date is due.
 */
export const MortgageAlerts: FC<MortgageAlertsProps> = ({
  refinanceWarning,
  onModelRateChange,
}) => {
  if (!refinanceWarning) {
    return null;
  }
  return (
    <div
      className={alertLine()}
      data-testid="mortgage-refinance-warning"
      id="mortgage-refinance-warning"
    >
      <p className={alertText()}>
        {fixedRateEndSentence(refinanceWarning)} After a fixed rate ends, the rate your lender
        charges can change.
      </p>
      <Button size="sm" variant="ghost" onClick={onModelRateChange}>
        Model a rate change
      </Button>
    </div>
  );
};
