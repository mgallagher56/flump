import { payRiseYearly } from "@flump/finance-engine";
import { Button, Icon, Money } from "@repo/ui";
import { X } from "lucide-react";
import type { FC } from "react";
import { rowRoot, rowText } from "./PayRiseScenario.styles";

export interface PayRiseScenarioProps {
  /** Extra take-home a month from the pay rise modelled on the Take-home page. */
  monthlyIncrease: number;
  onRemove: () => void;
}

/**
 * The pay rise handed over from Take-home pay, shown as a removable scenario input. It feeds the
 * forecaster only; the saved figures above never include it. It renders inside the page's savings
 * ScenarioZone, which supplies the heading and the "Illustration, not saved" badge.
 */
export const PayRiseScenario: FC<PayRiseScenarioProps> = ({ monthlyIncrease, onRemove }) => (
  <div className={rowRoot()}>
    <p className={rowText()}>
      Pay rise from the take-home pay tool:{" "}
      <Money size="md" value={payRiseYearly(monthlyIncrease)} /> a year
    </p>
    <Button size="sm" variant="outline" onClick={onRemove}>
      <Icon icon={X} size="sm" />
      Remove pay rise
    </Button>
  </div>
);

export default PayRiseScenario;
