import { Button, Icon, Money } from "@repo/ui";
import { X } from "lucide-react";
import type { FC } from "react";
import { rowBody, rowNote, rowRoot, rowText } from "./PayChangeScenario.styles";

export interface PayChangeScenarioProps {
  /**
   * The change in take-home pay a month from the pay change tried on the Take-home page: above
   * £0 for a rise, below £0 for less pay. Never £0 (nothing is handed over then).
   */
  monthlyChange: number;
  /** The forecast's typed monthly amount, to say when less pay takes all of it. */
  monthlyAmount: number | null;
  onRemove: () => void;
}

/**
 * The pay change handed over from Take-home pay, shown as a removable scenario input: the change
 * in take-home pay a month, as the forecast adds it to (or takes it off) the monthly saving. It
 * feeds the forecaster only; the saved figures above never include it. Less pay never takes the
 * monthly amount below £0 (`forecastMonthlyIn`), and the row says so when it would. It renders
 * inside the page's savings ScenarioZone, which supplies the heading and the "Illustration, not
 * saved" badge.
 */
export const PayChangeScenario: FC<PayChangeScenarioProps> = ({
  monthlyChange,
  monthlyAmount,
  onRemove,
}) => {
  const fall = monthlyChange < 0;
  const takesItAll = fall && (monthlyAmount ?? 0) + monthlyChange < 0;
  return (
    <div className={rowRoot()}>
      <div className={rowBody()}>
        {fall ? (
          <p className={rowText()}>
            Estimated fall in take-home pay from the lower pay you tried:{" "}
            <Money size="md" value={-monthlyChange} /> a month, taken off what you save
          </p>
        ) : (
          <p className={rowText()}>
            Estimated extra take-home pay from the pay rise you tried:{" "}
            <Money size="md" value={monthlyChange} /> a month, added to what you save
          </p>
        )}
        {takesItAll ? (
          <p className={rowNote()}>
            This is more than your monthly amount, so the estimate pays in £0 a month.
          </p>
        ) : null}
      </div>
      <Button size="sm" variant="outline" onClick={onRemove}>
        <Icon icon={X} size="sm" />
        Remove pay change
      </Button>
    </div>
  );
};
